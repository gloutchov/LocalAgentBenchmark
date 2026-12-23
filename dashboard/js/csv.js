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

  return { buildCsv };
});
