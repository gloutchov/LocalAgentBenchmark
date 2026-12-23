"""Comparable provider runs within a verified guided session."""

from __future__ import annotations

import json
import re
from collections import defaultdict
from pathlib import Path
from typing import Any

from .dashboard_data import DashboardDataError, _integer, _load_object
from .report import rank_results


def _comparison_key(run: dict, manifest: dict, report: dict) -> str | None:
    session = manifest.get("session")
    thinking = manifest.get("thinking_control")
    config = manifest.get("configuration")
    environment = manifest.get("environment")
    seed = manifest.get("order_seed")
    if (
        not isinstance(session, dict) or not isinstance(session.get("input_sha256"), str)
        or not re.fullmatch(r"[a-f0-9]{64}", session["input_sha256"]) or session.get("id") != run["session_id"]
        or not run["provider"] or not run["finished_at"] or type(seed) is not int
        or run["integrity"]["status"] not in {"passed", "violations_detected"}
        or not isinstance(thinking, dict) or thinking.get("status") not in {"passed", "partial"}
        or not isinstance(config, dict) or not isinstance(environment, dict)
        or not isinstance(environment.get("pi"), str)
    ):
        return None

    # Provider/runtime versions may differ by design. This is a descriptive
    # comparison on one host and shared workload, not statistical `compare`.
    key = [
        session["input_sha256"], run["profile"], seed, run["benchmark_version"],
        run["provenance"]["repository_commit"], run["sandbox"], manifest.get("cases"),
        manifest.get("questionnaire"), manifest.get("execution_policy"), report.get("formula"),
        {name: config.get(name) for name in (
            "repetitions", "timeout_seconds", "thinking", "reasoning_effort",
            "context_window", "max_tokens", "temperature", "warmup",
        )},
        {name: thinking.get(name) for name in (
            "version", "requested", "reasoning_effort", "retry_policy", "http_idle_timeout_ms",
        )},
        {name: environment.get(name) for name in ("pi", "platform", "hardware")},
    ]
    try:
        return json.dumps(key, sort_keys=True, allow_nan=False)
    except (TypeError, ValueError, RecursionError):
        return None


def _scoring_tasks(run: dict, manifest: dict, report: dict) -> list[dict] | None:
    cases = manifest.get("cases")
    repeat = _integer(manifest.get("repetitions"), minimum=1)
    if not isinstance(cases, list) or not cases or not all(isinstance(case, str) for case in cases) or not repeat:
        return None
    archived = report.get("results")
    if not isinstance(archived, list):
        return None
    expected = {(case, attempt) for case in cases for attempt in range(1, repeat + 1)}
    model_ids = {row["model"] for row in run["leaderboard"]} - set(run["integrity"]["disqualified_models"])
    if not model_ids:
        return []
    if len(cases) * repeat * len(model_ids) > len(run["tasks"]):
        return None
    expected = {(case, attempt) for case in cases for attempt in range(1, repeat + 1)}
    weights = {}
    for entry in archived:
        if isinstance(entry, dict) and isinstance(entry.get("model"), str) and entry["model"] in model_ids:
            case = entry.get("case_id")
            attempt = _integer(entry.get("repetition"), minimum=1)
            weight = entry.get("case_weight", 1)
            if not isinstance(case, str) or type(weight) not in (int, float) or not 0 < weight <= 100:
                return None
            weights[entry["model"], case, attempt] = weight

    tasks = []
    observed: dict[str, set] = defaultdict(set)
    for row in run["tasks"]:
        model = row["model"]
        if model not in model_ids:
            continue
        key = (row["case_id"], row["repetition"])
        if key in observed[model] or row["integrity_valid"] is not True or (row["score"] or 0) > 100:
            return None
        observed[model].add(key)
        tasks.append({
            "model": model,
            "case_id": key[0],
            "repetition": key[1],
            "case_weight": weights.get((model, *key), 1),
            "status": row["status"],
            "duration_seconds": row["duration_seconds"] or 0,
            "metrics": {"usage": {"output": row["output_tokens"] or 0}},
            "grade": {"score": row["score"] or 0},
        })
    return tasks if all(observed[model] == expected for model in model_ids) else None


def build_session_cohorts(runs: dict[str, Path], dataset: dict) -> list[dict[str, Any]]:
    """Publish only shared scores and run IDs from compatible session reports."""
    groups = defaultdict(list)
    for run in dataset["runs"]:
        path = runs[run["id"]]
        try:
            manifest, manifest_hash = _load_object(path / "run.json")
            report, report_hash = _load_object(path / "report.json")
        except DashboardDataError:
            continue
        provenance = run["provenance"]
        if (manifest_hash, report_hash) != (provenance["run_sha256"], provenance["report_sha256"]):
            continue
        key = _comparison_key(run, manifest, report)
        if key is not None:
            tasks = [] if run["profile"] == "preliminary" else _scoring_tasks(run, manifest, report)
            if tasks is not None:
                groups[key].append((run, tasks))

    result = []
    for group in groups.values():
        if len({run["provider"] for run, _ in group}) < 2:
            continue
        identities = {}
        tasks = []
        for run, run_tasks in group:
            for task in run_tasks:
                identity = json.dumps([run["id"], task["model"]])
                identities[identity] = (run["id"], task["model"])
                tasks.append({**task, "model": identity})
        scores = []
        for rank, row in enumerate(rank_results(tasks), 1):
            run_id, model = identities[row["model"]]
            scores.append({
                "run_id": run_id, "model": model, "rank": rank,
                **{field: row[field] for field in ("overall_score", "speed_score", "token_efficiency_score")},
            })
        result.append({"run_ids": [run["id"] for run, _ in group], "scores": scores})
    return result
