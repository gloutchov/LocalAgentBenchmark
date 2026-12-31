"""Reduced, privacy-bounded metadata for a *descriptive* historical tournament.

Never changes runner reports or promotions. Unknown metadata stays unavailable.
Opaque fingerprints bind comparable workload/configuration and provider identity.
"""
from __future__ import annotations

import hashlib
import json
import math
import re
from typing import Any

PROFILES = ("smoke", "standard", "full", "custom")
HEX = re.compile(r"[a-f0-9]{64}")
ID = re.compile(r"[A-Za-z0-9][A-Za-z0-9_-]{0,63}")
MAX_PLAN = 20000
CONFIG_KEYS = ("timeout_seconds", "repetitions", "thinking", "reasoning_effort",
               "context_window", "max_tokens", "temperature", "warmup",
               "agent_max_retries", "provider_max_retries", "http_idle_timeout_ms", "keep_alive")


def _hash(value: Any) -> str:
    return hashlib.sha256(json.dumps(value, sort_keys=True, separators=(",", ":"),
                                     ensure_ascii=True, allow_nan=False).encode()).hexdigest()


def _object(value: Any) -> dict:
    return value if isinstance(value, dict) else {}


def _finite(value: Any) -> bool:
    return type(value) in (int, float) and math.isfinite(value)


def _hex(value: Any) -> bool:
    return isinstance(value, str) and HEX.fullmatch(value) is not None


def _valid_key(value: Any) -> bool:
    return isinstance(value, str) and ID.fullmatch(value) is not None


def planned_tasks(manifest: dict, participants: set[str]) -> list[dict]:
    """Export only actual planned identities; never infer absent task records."""
    rows = manifest.get("task_order")
    if not isinstance(rows, list) or len(rows) > MAX_PLAN:
        return []
    clean = []
    seen = set()
    for row in rows:
        item = _object(row)
        model, case, repetition = (item.get(k) for k in ("model", "case_id", "repetition"))
        if (not isinstance(model, str) or model not in participants or not _valid_key(case)
                or type(repetition) is not int or not 1 <= repetition <= MAX_PLAN):
            return []
        key = (model, case, repetition)
        if key in seen:
            return []
        seen.add(key)
        clean.append({"model": model, "case_id": case, "repetition": repetition})
    return clean


def comparison_metadata(manifest: dict, report: dict, run: dict) -> dict | None:
    """Conservative grouping by recorded inputs and controls, not by model labels.

    Order seeds may differ: this is descriptive, not the CLI statistical compare.
    Stage fingerprints bind cases & weights; a campaign never asserts missing
    stage results. Provider/runtime differences are the variable under study.
    """
    try:
        if run["profile"] not in PROFILES or manifest.get("schema_version") != 4 or report.get("schema_version") != 4:
            return None
        if not run.get("provider") or not run.get("finished_at"):
            return None
        config = _object(manifest.get("configuration"))
        env = _object(manifest.get("environment"))
        hardware = _object(env.get("hardware"))
        policy = _object(manifest.get("execution_policy"))
        thinking = _object(manifest.get("thinking_control"))
        contract = _object(manifest.get("pi_compatibility"))
        sandbox = run["sandbox"]
        raw_sandbox = _object(manifest.get("sandbox"))
        formula = _object(report.get("formula"))
        if (run["integrity"]["status"] not in ("passed", "violations_detected")
                or thinking.get("status") not in ("passed", "partial")
                or thinking.get("requested") not in ("off", "minimal", "low", "medium", "high", "xhigh")
                or contract.get("status") != "passed" or type(contract.get("contract_version")) is not int
                or not _hex(policy.get("sha256")) or type(policy.get("audit_version")) is not int
                or not all(name in config and config[name] is not None for name in CONFIG_KEYS)
                or not isinstance(env.get("pi"), str) or not env["pi"]
                or not isinstance(env.get("platform"), str) or not env["platform"]
                or not isinstance(hardware.get("machine"), str) or not hardware["machine"]
                or type(hardware.get("logical_cpu_count")) is not int or not hardware["logical_cpu_count"]
                or type(hardware.get("memory_total_bytes")) is not int or not hardware["memory_total_bytes"]
                or not re.fullmatch(r"[a-f0-9]{40,64}", run["provenance"].get("repository_commit") or "")
                or formula.get("overall") != "0.80*quality + 0.10*completion + 0.05*speed + 0.05*token_efficiency"
                or formula.get("completion_threshold") != 60
                or raw_sandbox.get("requested_mode") not in ("required", "audit", "auto")
                or any(raw_sandbox.get(k) != sandbox[k] for k in ("backend", "enforced", "filesystem_isolation", "process_isolation", "network_isolation"))
                or config.get("thinking") != thinking.get("requested")
                or config.get("reasoning_effort") != thinking.get("reasoning_effort")
                or run["thinking_control"].get("requested") != thinking.get("requested")
                or run["thinking_control"].get("status") != thinking.get("status")
                or sandbox["backend"] == "unknown"):
            return None
        repeat = manifest.get("repetitions")
        seed = manifest.get("order_seed")
        ids = manifest.get("cases")
        if (type(repeat) is not int or not 1 <= repeat <= MAX_PLAN or type(seed) is not int or seed < 0
                or seed >= 2**64 or not isinstance(ids, list) or not ids or len(ids) != len(set(ids))
                or len(ids) * repeat > MAX_PLAN or not all(_valid_key(i) for i in ids)):
            return None
        inputs = _object(_object(manifest.get("inputs")).get("cases"))
        fingerprints = {case: _object(inputs.get(case)).get("effective_input_sha256") for case in ids}
        if not all(_hex(v) for v in fingerprints.values()):
            return None
        weights: dict[str, set] = {case: set() for case in ids}
        for row in report.get("results", []):
            row = _object(row)
            case = row.get("case_id")
            weight = row.get("case_weight")
            if case not in weights or not _finite(weight) or not 0 < weight <= 100:
                return None
            if row.get("input_fingerprint") != fingerprints[case]:
                return None
            weights[case].add(weight)
        if any(len(w) != 1 for w in weights.values()):
            return None
        cases = [{"id": case, "weight": next(iter(weights[case]))} for case in sorted(ids)]
        scope_data = {"benchmark": run["benchmark_version"], "commit": run["provenance"]["repository_commit"],
                          "policy": policy["sha256"], "audit": policy["audit_version"], "sandbox": sandbox,
                          "sandbox_mode": raw_sandbox["requested_mode"], "pi": env["pi"], "pi_contract": contract["contract_version"],
                          "hardware": [env["platform"], hardware["machine"], hardware.get("processor"),
                                       hardware["logical_cpu_count"], hardware["memory_total_bytes"]],
                          "config": {k: config[k] for k in CONFIG_KEYS if k not in ("thinking", "reasoning_effort")},
                          "thinking_controls": {k: thinking.get(k) for k in ("version", "retry_policy", "http_idle_timeout_ms")}}
        scope = _hash(scope_data)
        campaign = _hash([scope, thinking.get("requested"), thinking.get("reasoning_effort")])
        stage = _hash({"profile": run["profile"], "cases": cases, "inputs": fingerprints})
        metadata = _object(manifest.get("model_metadata"))
        models = []
        for model in run["participants"]:
            entry = _object(metadata.get(model))
            digest = entry.get("digest")
            runtime = env.get("provider_version")
            known_runtime = isinstance(runtime, str) and bool(runtime.strip()) and runtime.lower() not in ("unknown", "unverified", "unavailable")
            # Missing digest/version makes identity provisional, not verified.
            verified = known_runtime and isinstance(digest, str) and bool(re.fullmatch(r"(?:sha256:)?[a-f0-9]{64}", digest)) and run["provider"] != "strata"
            if run["provider"] in ("colibri", "unsloth"):
                verified = verified and bool(env.get("provider_backend_version"))
            if run["provider"] == "colibri":
                c = _object(env.get("colibri"))
                verified = verified and all(c.get(key) for key in ("revision", "engine", "quantization", "kv_slots")) and c.get("kv_persistence") in ("enabled", "disabled")
            details = _object(entry.get("details"))
            signature = [run["provider"], model, digest if isinstance(digest, str) else None,
                         runtime, env.get("provider_backend_version"), env.get("colibri"),
                         {k: details.get(k) for k in ("format", "family", "parameter_size", "quantization_level", "context_length")},
                         entry.get("capabilities"), entry.get("thinking_capable"), config.get("provider_transport"),
                         manifest.get("provider_controls")]
            # If version itself is unknown, isolate observations instead of conflating installations.
            if not known_runtime:
                signature.append(run["provenance"]["run_sha256"])
            # Cross-provider grouping by exact declared GGUF content hash only when
            # digest semantics match; labels remain separate and never establish weights.
            weights_key = (_hash(["gguf", digest.removeprefix("sha256:")])
                           if verified and run["provider"] in ("lmstudio", "llama_cpp", "unsloth") else None)
            models.append({"model": model, "identity": _hash(signature), "verified": bool(verified), "weights": weights_key})
        return {"scope": scope, "campaign": campaign, "stage": stage, "cases": cases, "repetitions": repeat,
                "seed": str(seed), "models": models}
    except (TypeError, ValueError, KeyError, RecursionError, OverflowError):
        return None


def valid_metadata(run: dict) -> bool:
    comparison, planned = run.get("comparison"), run.get("planned")
    if not isinstance(planned, list) or planned != planned_tasks({"task_order": planned}, set(run["participants"])):
        return False
    if comparison is None:
        return True
    if not isinstance(comparison, dict) or set(comparison) != {"scope", "campaign", "stage", "cases", "repetitions", "seed", "models"}:
        return False
    if not _hex(comparison["scope"]) or not _hex(comparison["campaign"]) or not _hex(comparison["stage"]) or run["profile"] not in PROFILES:
        return False
    cases, repetition, seed, models = (comparison[k] for k in ("cases", "repetitions", "seed", "models"))
    if (not isinstance(cases, list) or not cases or len(cases)>MAX_PLAN or type(repetition) is not int
            or not 1<=repetition<=MAX_PLAN or len(cases)*repetition>MAX_PLAN
            or not isinstance(seed,str) or not re.fullmatch(r"[0-9]{1,20}", seed) or int(seed)>=2**64
            or not isinstance(models,list)):
        return False
    case_ids = set()
    for row in cases:
        if (not isinstance(row,dict) or set(row)!={"id","weight"} or not _valid_key(row["id"])
                or row["id"] in case_ids or not _finite(row["weight"]) or not 0<row["weight"]<=100):
            return False
        case_ids.add(row["id"])
    observed=set()
    for row in models:
        if (not isinstance(row,dict) or set(row)!={"model","identity","verified","weights"} or not isinstance(row["model"],str)
                or row["model"] not in run["participants"] or row["model"] in observed or not _hex(row["identity"])
                or type(row["verified"]) is not bool or (row["weights"] is not None and (not row["verified"] or not _hex(row["weights"])) )):
            return False
        observed.add(row["model"])
    return observed==set(run["participants"])
