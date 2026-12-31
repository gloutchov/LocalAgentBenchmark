(function (root, factory) {
  "use strict";
  const api = factory();
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  if (root) root.LocalAgentDashboardCsv = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  function cell(value) {
    if (value === null || value === undefined) return "";
    if (typeof value === "number") return String(value);
    const text = String(value);
    const safe = /^[\t\r\n]|^\s*[=+\-@＝＋－＠]/u.test(text) ? "'" + text : text;
    return '"' + safe.replaceAll('"', '""') + '"';
  }

  function buildCsv(view) {
    const header = [
      "provider", "model", "case_id", "case_title_it", "case_title_en", "thinking_mode",
      "run_id", "finished_at", "profile", "repetition", "state", "score", "max_score",
      "duration_seconds", "output_tokens", "attempts", "scored_attempts",
      "best_percent", "worst_percent", "average_percent",
    ];
    const rows = view.taskResults.map((task) => [
      task.provider, task.model_id, task.case_id, task.case_title, task.case_title_en, task.thinking_mode,
      task.run_id, task.run_date, task.profile, task.repetition, task.state, task.score, task.max_score,
      task.duration_seconds, task.output_tokens, task.attempt_count, task.history_scores?.count,
      task.history_scores?.best, task.history_scores?.worst, task.history_scores?.average,
    ]);
    return "\uFEFF" + [header, ...rows].map((row) => row.map(cell).join(",")).join("\r\n") + "\r\n";
  }

  // A complete, lossless *reduced* export: do not flatten history summaries or
  // deduplicate attempts. Record types keep metadata and outcomes separate.
  const ALL_FIELDS = [
    "record_type", "provider", "model", "run_id", "session_id", "profile", "started_at", "finished_at",
    "benchmark_version", "thinking_mode", "thinking_control", "sandbox_backend", "sandbox_enforced",
    "filesystem_isolation", "process_isolation", "network_isolation", "integrity_status",
    "campaign", "stage", "model_identity", "identity_verified", "order_seed", "run_sha256", "report_sha256",
    "case_id", "case_title", "case_title_en", "category", "repetition", "status", "state", "reason", "score", "max_score",
    "duration_seconds", "output_tokens", "tool_calls", "tool_errors", "cpu_seconds", "energy_joules", "integrity_valid",
    "rank", "overall_score", "quality_score", "completion_rate", "speed_score", "token_efficiency_score",
    "median_duration_seconds", "median_output_tokens", "median_cpu_seconds", "median_energy_joules", "score_stddev", "successful_tasks", "total_tasks",
    "load_seconds", "manual_wait_seconds", "context", "first_answer_seconds", "output_tokens_per_second", "decode_tokens_per_second", "max_chunk_gap_seconds",
    "first_answer_min_seconds", "first_answer_max_seconds", "output_tokens_min_per_second", "output_tokens_max_per_second",
    "samples", "completed", "failed", "truncated", "known_total", "known_correct", "missing_total", "missing_correct", "premise_total", "premise_correct",
    "unsupported_answers", "unnecessary_abstentions", "invalid_answers", "questions", "objective_questions", "answered", "missing", "objective_correct", "objective_incorrect", "manual_pending", "input_tokens",
  ];
  function allRows(dataset, sessions = []) {
    const rows = [];
    for (const run of dataset.runs) {
      const common = {provider:run.provider, run_id:run.id, session_id:run.session_id, profile:run.profile,
        started_at:run.started_at, finished_at:run.finished_at, benchmark_version:run.benchmark_version,
        thinking_mode:run.thinking_control?.requested, thinking_control:run.thinking_control?.status,
        sandbox_backend:run.sandbox.backend, sandbox_enforced:run.sandbox.enforced, filesystem_isolation:run.sandbox.filesystem_isolation,
        process_isolation:run.sandbox.process_isolation, network_isolation:run.sandbox.network_isolation, integrity_status:run.integrity.status,
        campaign:run.comparison?.campaign, stage:run.comparison?.stage, order_seed:run.comparison?.seed,
        run_sha256:run.provenance.run_sha256, report_sha256:run.provenance.report_sha256, load_seconds:run.load_seconds};
      const add = (record_type,data) => {
        const identity = run.comparison?.models.find(m=>m.model===data.model);
        rows.push({...common,...data,record_type, model_identity:identity?.identity,identity_verified:identity?.verified});
      };
      add("run",{});
      const observed = new Set();
      for(const row of run.tasks) {
        observed.add(JSON.stringify([row.model,row.case_id,row.repetition]));
        add("attempt",{...row,state:run.integrity.disqualified_models.includes(row.model)?"integrity_excluded":row.state});
      }
      for(const task of run.planned||[]) if(!observed.has(JSON.stringify([task.model,task.case_id,task.repetition]))) add("planned_missing",{...task,state:"not_run_or_not_recorded"});
      for(const row of run.exclusions||[]) add("exclusion",{...row,state:"integrity_excluded"});
      for(const row of run.leaderboard) {add("leaderboard",row);for(const [case_id,score] of Object.entries(row.case_scores||{})) add("case_summary",{model:row.model,case_id,score});}
      for(const row of run.preliminary||[]) add("preliminary",row);
      for(const row of run.questionnaire||[]) add("questionnaire",row);
      const hasData=new Set([...run.tasks,...(run.planned||[]),...(run.exclusions||[]),...run.leaderboard,...(run.preliminary||[]),...(run.questionnaire||[])].map(r=>r.model));
      for(const model of run.participants) if(!hasData.has(model)) add("participant",{model,state:run.integrity.disqualified_models.includes(model)?"integrity_excluded":"no_recorded_result"});
    }
    for(const session of sessions) for(const phase of session.phases||[]) rows.push({record_type:"session_phase",session_id:session.id,provider:phase.provider,model:phase.model,profile:phase.profile,state:phase.status,reason:phase.reason,manual_wait_seconds:phase.manual_wait_seconds});
    return rows;
  }
  function buildAllCsv(dataset,sessions) {
    return "\uFEFF" + [ALL_FIELDS,...allRows(dataset,sessions).map(row=>ALL_FIELDS.map(f=>row[f]))].map(row=>row.map(cell).join(",")).join("\r\n")+"\r\n";
  }

  return { buildCsv, buildAllCsv, allRows, ALL_FIELDS };
});
