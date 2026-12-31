"""Synthetic historical metadata and CSV eligibility, no provider or real runs."""
from __future__ import annotations

import copy
import hashlib
import json
from pathlib import Path
import tempfile
import unittest
from test_dashboard_data import write_run, result_row, leaderboard_row
from localagent_bench.dashboard_data import build_dashboard_data, validate_dashboard_data, DashboardDataError


def digest(value: str) -> str:
    return hashlib.sha256(value.encode()).hexdigest()


def make_run(root: Path, name: str, profile: str, models: dict[str, float], *, provider: str = "ollama", mode: str = "off", seed: int = 1,
             sandbox: bool = True, date: str = "2026-12-30", session: str | None = None, excluded: tuple[str, ...] = (),
             runtime: str = "1.0", case_suffix: str = "", missing: bool = False, variant: str = "") -> Path:
    run = write_run(root, name, profile, list(models))
    mpath, rpath = run / "run.json", run / "report.json"
    m, r = json.loads(mpath.read_text()), json.loads(rpath.read_text())
    cases = {"smoke": ["targeted_patch"], "standard":["targeted_patch","config_i18n"], "full":["targeted_patch","config_i18n","secure_workspace"], "custom":["targeted_patch","config_i18n","secure_workspace"]}[profile]
    m.update(schema_version=4, benchmark_version="0.22.0", started_at=date+"T10:00:00Z", finished_at=date+"T10:05:00Z", cases=cases, repetitions=1, order_seed=seed)
    m["sandbox"] = {"backend":"macos-seatbelt" if sandbox else "audit-only", "requested_mode":"required" if sandbox else "audit", "enforced":sandbox, "filesystem_isolation":sandbox,"process_isolation":sandbox,"network_isolation":sandbox}
    m["execution_policy"] = {"sha256":digest("policy"),"audit_version":4}
    m["configuration"] = {"provider_kind":provider, "provider_url":"http://127.0.0.1:1234", "timeout_seconds":300,"repetitions":1,"thinking":mode, "reasoning_effort":"none" if mode=="off" else mode, "context_window":32768,"max_tokens":4096,"temperature":0.0,"warmup":True,"agent_max_retries":0,"provider_max_retries":0,"http_idle_timeout_ms":300000,"keep_alive":"15m"}
    m["environment"] = {"pi":"1.6.0", "platform":"Darwin-synthetic", "hardware":{"machine":"arm64","processor":"synthetic", "logical_cpu_count":12, "memory_total_bytes":24*1024**3},"provider_version":runtime,"provider_backend_version":"backend-1"}
    m["thinking_control"] = {"version":1,"status":"partial" if excluded else "passed","requested":mode,"reasoning_effort":m["configuration"]["reasoning_effort"],"source":"configuration", "retry_policy":{"agent_max_retries":0,"provider_max_retries":0},"http_idle_timeout_ms":300000}
    m["pi_compatibility"] = {"status":"passed","contract_version":1}
    m["inputs"] = {"cases":{case:{"effective_input_sha256":digest(case+case_suffix),"prompt_path":"/PRIVATE/PROMPT"} for case in cases}}
    m["model_metadata"] = {model:{"digest":digest(model+variant),"details":{"quantization_level":"Q4","private_path":"/PRIVATE/MODEL"},"capabilities":["tools"],"thinking_capable":True} for model in models}
    m["task_order"] = [{"model":model,"case_id":case,"repetition":1} for model in models for case in cases]
    if session:m["session"]={"id":session,"input_sha256":digest("session")}
    r.update(schema_version=4, formula={"overall":"0.80*quality + 0.10*completion + 0.05*speed + 0.05*token_efficiency","completion_threshold":60},
             integrity={"status":"violations_detected" if excluded else "passed","disqualified_models":list(excluded)},run={"profile":profile,"sandbox":m["sandbox"],"thinking_control":m["thinking_control"]})
    rows=[]
    for i,(model,score) in enumerate(models.items()):
        if model in excluded:continue
        for j,case in enumerate(cases):
            if missing and j==len(cases)-1:continue
            row=result_row(model);row.update(case_id=case,case_title=case,case_title_en=case,case_weight=1,input_fingerprint=m["inputs"]["cases"][case]["effective_input_sha256"],duration_seconds=10+i*3+j)
            row["grade"]["score"]=max(0,score-j); rows.append(row)
    r["results"]=rows
    r["leaderboard"]=[{**leaderboard_row(model,score),"total_tasks":len(cases),"successful_tasks":len(cases)} for model,score in models.items() if model not in excluded]
    mpath.write_text(json.dumps(m),encoding="utf-8");rpath.write_text(json.dumps(r),encoding="utf-8");return run


class HistoricalTournamentTests(unittest.TestCase):
    def test_schema7_metadata_groups_only_compatible_conditions_and_preserves_privacy(self):
        with tempfile.TemporaryDirectory() as tmp:
            root=Path(tmp)
            a=make_run(root,"smoke-a","smoke",{"alpha":91},seed=1)
            b=make_run(root,"smoke-b","smoke",{"alpha":89},provider="lmstudio",seed=22)
            c=make_run(root,"standard-a","standard",{"alpha":90})
            d=make_run(root,"thinking-a","smoke",{"alpha":95},mode="medium")
            e=make_run(root,"audit-a","smoke",{"alpha":91},sandbox=False)
            f=make_run(root,"changed-a","smoke",{"alpha":92},case_suffix="changed")
            g=make_run(root,"new-weights","smoke",{"alpha":94},variant="different")
            ds=build_dashboard_data([a,b,c,d,e,f,g]);validate_dashboard_data(ds)
            self.assertEqual(ds["schema_version"],7)
            runs={r["id"]:r for r in ds["runs"]};meta=lambda name:runs[name]["comparison"]
            self.assertIsNotNone(meta("smoke-a"))
            self.assertEqual(meta("smoke-a")["campaign"],meta("smoke-b")["campaign"])
            self.assertEqual(meta("smoke-a")["stage"],meta("smoke-b")["stage"])
            self.assertEqual(meta("smoke-a")["campaign"],meta("standard-a")["campaign"])
            self.assertNotEqual(meta("smoke-a")["stage"],meta("standard-a")["stage"])
            self.assertEqual(meta("smoke-a")["scope"],meta("thinking-a")["scope"])
            self.assertNotEqual(meta("smoke-a")["campaign"],meta("thinking-a")["campaign"])
            self.assertNotEqual(meta("smoke-a")["scope"],meta("audit-a")["scope"])
            self.assertNotEqual(meta("smoke-a")["stage"],meta("changed-a")["stage"])
            self.assertNotEqual(meta("smoke-a")["models"][0]["identity"],meta("smoke-b")["models"][0]["identity"])
            self.assertNotEqual(meta("smoke-a")["models"][0]["identity"],meta("new-weights")["models"][0]["identity"])
            self.assertNotIn("/PRIVATE",json.dumps(ds));self.assertNotIn("127.0.0.1",json.dumps(ds))
            self.assertEqual(runs["smoke-a"]["planned"],[{"model":"alpha","case_id":"targeted_patch","repetition":1}])
            broken=copy.deepcopy(ds);broken["runs"][0]["comparison"]["scope"]="leak"
            with self.assertRaises(DashboardDataError):validate_dashboard_data(broken)
    def test_custom_comparison_metadata_across_days_and_providers(self):
        with tempfile.TemporaryDirectory() as tmp:
            root=Path(tmp)
            a=make_run(root,"custom-day1","custom",{"alpha":90},date="2026-12-29",provider="ollama")
            b=make_run(root,"custom-day2","custom",{"alpha":91},date="2026-12-30",provider="lmstudio")
            c=make_run(root,"custom-changed","custom",{"alpha":92},case_suffix="changed")
            full=make_run(root,"full","full",{"alpha":93})
            ds=build_dashboard_data([a,b,c,full]);validate_dashboard_data(ds)
            rows={r["id"]:r["comparison"] for r in ds["runs"]}
            self.assertIsNotNone(rows["custom-day1"])
            self.assertEqual(rows["custom-day1"]["scope"],rows["custom-day2"]["scope"])
            self.assertEqual(rows["custom-day1"]["stage"],rows["custom-day2"]["stage"])
            self.assertNotEqual(rows["custom-day1"]["stage"],rows["custom-changed"]["stage"])
            self.assertNotEqual(rows["custom-day1"]["stage"],rows["full"]["stage"])

    def test_single_guided_sessions_have_stable_independent_export_ids(self):
        with tempfile.TemporaryDirectory() as tmp:
            root=Path(tmp)
            a=make_run(root/"guided-20261229-100000-abcdef","smoke","smoke",{"alpha":90})
            b=make_run(root/"guided-20261230-100000-abcdef","smoke","smoke",{"alpha":91})
            ds=build_dashboard_data([a,b]);validate_dashboard_data(ds)
            self.assertEqual({r["id"] for r in ds["runs"]},{"guided-20261229-100000-abcdef--smoke","guided-20261230-100000-abcdef--smoke"})
            self.assertEqual(build_dashboard_data([a])["runs"][0]["id"],ds["runs"][0]["id"])

    def test_missing_and_excluded_plans_are_retained_without_invented_scores(self):
        with tempfile.TemporaryDirectory() as tmp:
            run=make_run(Path(tmp),"partial","standard",{"alpha":89,"beta":99},excluded=("beta",),missing=True)
            ds=build_dashboard_data([run]); row=ds["runs"][0]
            self.assertEqual(len(row["planned"]),4)
            self.assertEqual(len(row["tasks"]),1)
            self.assertEqual(row["integrity"]["disqualified_models"],["beta"])
            self.assertIsNone(row["comparison"]) # missing whole case: no compatible fingerprint from score evidence
            validate_dashboard_data(ds)
    def test_absent_hardware_and_provider_provenance(self):
        with tempfile.TemporaryDirectory() as tmp:
            root=Path(tmp);run=make_run(root,"strata","smoke",{"local":90},provider="strata")
            ds=build_dashboard_data([run]);self.assertFalse(ds["runs"][0]["comparison"]["models"][0]["verified"])
            manifest=run/"run.json"; m=json.loads(manifest.read_text());m["environment"].pop("hardware");manifest.write_text(json.dumps(m))
            ds=build_dashboard_data([run]);self.assertIsNone(ds["runs"][0]["comparison"])

    def test_selected_site_archive_contains_only_selected_reduced_runs(self):
        import io
        from zipfile import ZipFile
        from localagent_bench.dashboard_app import ROOT, _site_archive, render_dataset_script
        with tempfile.TemporaryDirectory() as tmp:
            root=Path(tmp)
            keep=make_run(root,"selected","smoke",{"SELECTED_PRESENTATION_391":91})
            remove=make_run(root,"unselected","smoke",{"UNSELECTED_PRESENTATION_391":99})
            # Both raw reports are readable; the publication snapshot intentionally selects one.
            self.assertEqual(len(build_dashboard_data([keep,remove])["runs"]),2)
            selected=build_dashboard_data([keep]); payload=render_dataset_script(selected,source="local")
            with ZipFile(io.BytesIO(_site_archive(ROOT/"dashboard",payload))) as archive:
                for name in archive.namelist():
                    data=archive.read(name)
                    self.assertNotIn(b"UNSELECTED_PRESENTATION_391",data)
                    self.assertNotIn(b"PRIVATE-PROMPT",data)
                    self.assertNotIn(b"PRIVATE-RESPONSE",data)
                script=archive.read("data/snapshot.js").decode()
                self.assertIn("SELECTED_PRESENTATION_391",script)
                parsed=json.loads(script.split("window.LOCALAGENT_DASHBOARD_DATA=",1)[1].split(";\nwindow.LOCALAGENT_DASHBOARD_META=",1)[0])
                self.assertEqual(parsed,selected)
                self.assertEqual(len(parsed["runs"]),1)


if __name__ == "__main__":
    unittest.main()
