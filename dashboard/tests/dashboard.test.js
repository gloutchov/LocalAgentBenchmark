"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");

const ROOT = path.resolve(__dirname, "../..");
const Core = require(path.join(ROOT, "dashboard/js/core.js"));
const I18n = require(path.join(ROOT, "dashboard/js/i18n.js"));
const fixture = JSON.parse(
  fs.readFileSync(path.join(ROOT, "cases/results_dashboard/fixture/dashboard-data.json"), "utf8")
);

function alternateDataset() {
  const run = JSON.parse(JSON.stringify(fixture.runs[0]));
  run.id = "alternate-run";
  run.profile = "custom";
  run.participants = ["model-unseen"];
  run.leaderboard = [
    {
      ...run.leaderboard[0],
      rank: 1,
      model: "model-unseen",
      overall_score: 77,
      quality_score: 81,
      median_duration_seconds: 55,
    },
  ];
  run.tasks = [
    {
      ...run.tasks[0],
      model: "model-unseen",
      case_id: "new-case",
      case_title: "Caso nuovo",
      case_title_en: "New case",
      category: "alternate",
      score: 81,
      state: "passed",
    },
  ];
  delete run.thinking_control;
  return {
    schema_version: 1,
    profile_order: ["custom"],
    runs: [run],
    funnel: [
      {
        profile: "custom",
        run_ids: [run.id],
        participants: ["model-unseen"],
        new_participants: ["model-unseen"],
        next_profile: null,
        continued_to_next: [],
        not_run_in_next: [],
      },
    ],
  };
}

test("validates the frozen dataset and rejects malformed input", () => {
  assert.equal(Core.validateDashboardData(fixture), true);
  assert.throws(
    () => Core.validateDashboardData({ schema_version: 99, profile_order: [], runs: [], funnel: [] }),
    /schema/i
  );
  const duplicate = JSON.parse(JSON.stringify(fixture));
  duplicate.runs.push(JSON.parse(JSON.stringify(duplicate.runs[0])));
  assert.throws(() => Core.validateDashboardData(duplicate), /duplicate/i);
  const leaked = JSON.parse(JSON.stringify(fixture));
  leaked.runs[0].tasks[0].final_response = "PRIVATE-RESPONSE";
  assert.throws(() => Core.validateDashboardData(leaked), /fields/i);
  const invalidState = JSON.parse(JSON.stringify(fixture));
  invalidState.runs[0].tasks[0].state = "mystery";
  assert.throws(() => Core.validateDashboardData(invalidState), /metadata/i);
});

test("reads questionnaire-only exports with legacy data and rejects raw answers", () => {
  const input = Core.mergeDashboardData([fixture]);
  const run = input.runs[0];
  Object.assign(run, {
    id: "questionnaire-run",
    profile: "preliminary",
    provider: "ollama",
    session_id: null,
    load_seconds: null,
    leaderboard: [],
    tasks: [],
    preliminary: [],
    questionnaire: [{
      model: run.participants[0], status: "truncated", questions: 3, objective_questions: 1,
      answered: 1, missing: 2, objective_correct: 1, objective_incorrect: 0, manual_pending: 0,
      first_answer_seconds: 0.02, duration_seconds: 0.5, input_tokens: 80, output_tokens: null,
    }],
  });
  const dataset = {schema_version: 6, profile_order: ["preliminary"], runs: [run], funnel: []};
  assert.equal(Core.validateDashboardData(dataset), true);
  assert.equal(Core.createDashboardView(dataset, {}).questionnaire[0].status, "truncated");
  const merged = Core.mergeDashboardData([dataset, fixture]);
  assert.equal(merged.schema_version, 6);
  assert.equal(Core.validateDashboardData(merged), true);
  assert.equal(merged.funnel.some((stage) => stage.profile === "preliminary"), false);
  run.questionnaire[0].answer = "PRIVATE RESPONSE";
  assert.throws(() => Core.validateDashboardData(dataset), /fields/i);
  delete run.questionnaire[0].answer;
  run.questionnaire[0].missing = 0;
  assert.throws(() => Core.validateDashboardData(dataset), /counts/i);
});

test("creates filtered and sorted views without mutating the dataset", () => {
  const before = JSON.stringify(fixture);
  const view = Core.createDashboardView(fixture, {
    profile: "smoke",
    model: "qwen3.5:9b-mlx",
    query: "targeted",
    sortBy: "median_duration_seconds",
    sortDirection: "asc",
  });
  assert.deepEqual(view.availableModels.includes("qwen3.5:9b-mlx"), true);
  assert.ok(view.leaderboard.every((row) => row.profile === "smoke" && row.model === "qwen3.5:9b-mlx"));
  assert.ok(view.leaderboard.every((row) => ["off", "medium"].includes(row.thinking_mode)));
  assert.ok(view.tasks.every((row) => row.model === "qwen3.5:9b-mlx"));
  assert.ok(view.tasks.every((row) => ["off", "medium"].includes(row.thinking_mode)));
  assert.ok(view.efficiency.every((cohort) => cohort.duration.points.length === 1));
  assert.ok(view.efficiency.every((cohort) => cohort.tokens.points.length === 1));
  assert.ok(view.efficiency.every((cohort) => cohort.duration.points[0].model === "qwen3.5:9b-mlx"));
  assert.equal(view.funnel[0].profile, "smoke");
  assert.equal(JSON.stringify(fixture), before);
});

test("builds separate efficiency cohorts with logarithmic domains and completion states", () => {
  const view = Core.createDashboardView(fixture, { profile: "all", model: "all" });
  const rankedRuns = fixture.runs.filter((run) => run.leaderboard.length > 0);
  assert.equal(view.efficiency.length, rankedRuns.length);
  assert.deepEqual(view.efficiency.map((cohort) => cohort.run_id), rankedRuns.map((run) => run.id));
  assert.ok(view.efficiency.every((cohort) => cohort.duration.domain.minimum > 0));
  assert.ok(view.efficiency.every((cohort) => cohort.duration.domain.maximum > cohort.duration.domain.minimum));
  assert.ok(view.efficiency.every((cohort) => cohort.tokens.domain.ticks.length <= 7));
  const smoke = view.efficiency.find((cohort) => cohort.profile === "smoke" && cohort.thinking_mode === "off");
  assert.equal(smoke.duration.points.find((point) => point.model === "qwen3.5:9b-mlx").state, "complete");
  assert.equal(smoke.duration.points.find((point) => point.model === "qwen3:14b").state, "below");
});

test("handles degenerate and missing efficiency metrics without inventing points", () => {
  const domain = Core.buildLogDomain([42, 42, 42]);
  assert.ok(domain.minimum < 42 && domain.maximum > 42);
  assert.ok(domain.ticks.length >= 1 && domain.ticks.length <= 7);
  const huge = Core.buildLogDomain([0.001, 1_000_000_000]);
  assert.ok(huge.ticks.length <= 7);
  const cohorts = Core.buildEfficiencyCohorts([
    {
      run_id: "run-a",
      profile: "smoke",
      thinking_mode: "off",
      rank: 1,
      model: "model-a",
      quality_score: 80,
      completion_rate: 50,
      median_duration_seconds: 42,
      median_output_tokens: null,
    },
  ]);
  assert.equal(cohorts[0].duration.points.length, 1);
  assert.equal(cohorts[0].duration.points[0].state, "partial");
  assert.equal(cohorts[0].tokens.points.length, 0);
  assert.equal(cohorts[0].tokens.omitted_count, 1);
  assert.equal(cohorts[0].tokens.domain, null);
});

test("merges alternate datasets, deduplicates identical runs, and rejects collisions", () => {
  const alternate = alternateDataset();
  const merged = Core.mergeDashboardData([fixture, fixture, alternate]);
  assert.equal(merged.schema_version, 4);
  assert.equal(merged.runs.length, fixture.runs.length + 1);
  assert.deepEqual(merged.profile_order, ["smoke", "standard", "full", "custom"]);
  assert.deepEqual(merged.funnel.map((stage) => stage.profile), ["smoke", "standard", "full"]);
  const legacyRun = merged.runs.find((run) => run.id === "alternate-run");
  assert.equal(legacyRun.thinking_control.status, "unverified");
  assert.equal(legacyRun.thinking_control.source, "legacy_unverified");
  assert.deepEqual(legacyRun.exclusions, []);
  assert.ok(merged.runs.filter((run) => run.id !== "alternate-run").every((run) => run.thinking_control.source === "explicit_sampling_parameter"));

  const collision = alternateDataset();
  collision.runs[0].id = fixture.runs[0].id;
  collision.funnel[0].run_ids = [fixture.runs[0].id];
  assert.throws(() => Core.mergeDashboardData([fixture, collision]), /collision/i);
});

test("shows preflight and workspace exclusions without counting them as tasks", () => {
  const dataset = Core.mergeDashboardData([fixture]);
  const run = dataset.runs[0];
  run.participants.push("excluded-thinking", "excluded-boundary");
  run.integrity.disqualified_models.push("excluded-thinking", "excluded-boundary");
  run.exclusions = [
    { model: "excluded-thinking", reason: "thinking_observed_off", case_id: null },
    { model: "excluded-boundary", reason: "workspace_boundary", case_id: "targeted_patch" },
  ];
  assert.equal(Core.validateDashboardData(dataset), true);
  const view = Core.createDashboardView(dataset, { model: "excluded-thinking" });
  assert.equal(view.tasks.length, 0);
  assert.equal(view.summary.taskCount, 0);
  assert.equal(view.exclusions.length, 1);
  assert.equal(view.exclusions[0].reason, "thinking_observed_off");
  assert.equal(Core.createDashboardView(dataset, { query: "workspace_boundary" }).exclusions.length, 1);
  const leaked = JSON.parse(JSON.stringify(dataset));
  leaked.runs[0].exclusions[0].evidence = "PRIVATE-EVIDENCE";
  assert.throws(() => Core.validateDashboardData(leaked), /fields/i);
  const invalidPath = JSON.parse(JSON.stringify(dataset));
  invalidPath.runs[0].exclusions[0].case_id = "/Users/private/file";
  assert.throws(() => Core.validateDashboardData(invalidPath), /exclusion/i);
});

test("keeps thinking and showcase as independent profiles outside the funnel", () => {
  const thinking = alternateDataset();
  thinking.runs[0].id = "thinking-run";
  thinking.runs[0].profile = "thinking";
  thinking.profile_order = ["thinking"];
  thinking.funnel[0].profile = "thinking";
  thinking.funnel[0].run_ids = ["thinking-run"];

  const showcase = alternateDataset();
  showcase.runs[0].id = "showcase-run";
  showcase.runs[0].profile = "showcase";
  showcase.profile_order = ["showcase"];
  showcase.funnel[0].profile = "showcase";
  showcase.funnel[0].run_ids = ["showcase-run"];

  const merged = Core.mergeDashboardData([fixture, thinking, showcase]);
  assert.deepEqual(merged.profile_order, ["smoke", "standard", "full", "thinking", "showcase"]);
  assert.deepEqual(merged.funnel.map((stage) => stage.profile), ["smoke", "standard", "full"]);
  assert.equal(Core.createDashboardView(merged, { profile: "thinking" }).funnel.length, 0);
});

test("rebuilds neutral funnel semantics", () => {
  const merged = Core.mergeDashboardData([fixture]);
  const smoke = merged.funnel.find((stage) => stage.profile === "smoke");
  assert.ok(smoke.continued_to_next.includes("qwen3.5:9b-mlx"));
  assert.ok(smoke.not_run_in_next.includes("cogito:14b"));
  assert.equal(smoke.not_run_in_next.includes("qwen3.5:9b-mlx"), false);
  const view = Core.createDashboardView(merged, {});
  const uniqueDisqualified = new Set(
    merged.runs.flatMap((run) => run.integrity.disqualified_models)
  );
  assert.equal(view.summary.disqualifiedCount, uniqueDisqualified.size);
  assert.equal(
    view.summary.unverifiedThinkingCount,
    fixture.runs.filter((run) => run.thinking_control.status !== "passed").length
  );
});

test("keeps Italian and English dictionaries synchronized", () => {
  assert.equal(I18n.validateDictionaries(), true);
  I18n.setLanguage("it");
  assert.match(I18n.translate("not_run_next"), /eseguit/i);
  I18n.setLanguage("en");
  assert.match(I18n.translate("not_run_next"), /not run/i);
});

test("local snapshot output is loaded by the UI and ignored by Git", () => {
  const html = fs.readFileSync(path.join(ROOT, "dashboard/index.html"), "utf8");
  const gitignore = fs.readFileSync(path.join(ROOT, ".gitignore"), "utf8");
  assert.match(html, /<script src="data\/snapshot\.js" defer><\/script>/);
  assert.match(gitignore, /^dashboard\/data\/snapshot\.js$/m);
});

test("official assets are semantic and contain no remote runtime hooks", () => {
  const files = ["dashboard/index.html", "dashboard/styles.css", "dashboard/js/app.js", "dashboard/js/ui.js", "dashboard/js/preliminary.js"];
  const source = files.map((file) => fs.readFileSync(path.join(ROOT, file), "utf8")).join("\n");
  const html = fs.readFileSync(path.join(ROOT, "dashboard/index.html"), "utf8").toLowerCase();
  for (const token of ["<main", "<section", "<h1", "<label", 'type="file"', "aria-live", "skip-link", "<dialog"]) {
    assert.ok(html.includes(token), `missing ${token}`);
  }
  assert.doesNotMatch(source, /https?:\/\/|websocket|sendbeacon|xmlhttprequest|\bfetch\s*\(/i);
  assert.match(source, /@media/);
  assert.match(source, /:focus-visible/);
  assert.match(source, /prefers-color-scheme/);
  assert.match(source, /localStorage/);
  assert.match(source, /cohort-grid/);
  assert.match(source, /renderEfficiency/);
  assert.match(source, /createElementNS/);
  assert.match(html, /id="efficiency"/);
});

test("preliminary schema 4 stays descriptive and rejects raw content", () => {
  const data = Core.mergeDashboardData([fixture]);
  const run = structuredClone(data.runs[0]);
  run.id = "synthetic-preliminary";
  run.profile = "preliminary";
  run.leaderboard = [];
  run.tasks = [];
  run.exclusions = [];
  const row = {model: run.participants[0], context: "short", status: "measured"};
  const metrics = ["first_answer_seconds","duration_seconds","output_tokens_per_second","decode_tokens_per_second","max_chunk_gap_seconds","first_answer_min_seconds","first_answer_max_seconds","output_tokens_min_per_second","output_tokens_max_per_second"];
  const counts = ["samples","completed","failed","truncated","known_total","known_correct","missing_total","missing_correct","premise_total","premise_correct","unsupported_answers","unnecessary_abstentions","invalid_answers"];
  metrics.forEach((key) => {row[key] = null;});
  counts.forEach((key) => {row[key] = 0;});
  row.samples = row.completed = 3;
  run.preliminary = [row];
  data.runs.push(run);
  data.profile_order.unshift("preliminary");
  const merged = Core.mergeDashboardData([data]);
  const view = Core.createDashboardView(merged, {profile: "preliminary"});
  assert.equal(view.preliminary.length, 1);
  assert.deepEqual(view.leaderboard, []);
  assert.deepEqual(view.efficiency, []);
  assert.deepEqual(view.funnel, []);
  assert.equal(view.preliminary[0].decode_tokens_per_second, null);
  const leaked = structuredClone(merged);
  leaked.runs.find((r) => r.profile === "preliminary").preliminary[0].answer = "private text";
  assert.throws(() => Core.validateDashboardData(leaked));
});

test("preliminary ranges preserve missing data and chart series preserve source order", () => {
  const Preliminary = require(path.join(ROOT, "dashboard/js/preliminary.js"));
  const format = (n) => String(n);
  assert.equal(Preliminary.formatRange(null, null, null, format, "Non disponibile"), "Non disponibile");
  assert.equal(Preliminary.formatRange(NaN, 1, 2, format, "N/A"), "N/A");
  assert.equal(Preliminary.formatRange(2, null, null, format, "N/A"), "2");
  assert.equal(Preliminary.formatRange(2, 1, 3, format, "N/A"), "2 [1–3]");
  const rows = [
    {model:"slow",context:"short",status:"measured",duration_seconds:20,known_correct:0,known_total:8},
    {model:"missing",context:"long",status:"unavailable",duration_seconds:null,known_correct:0,known_total:0},
    {model:"excluded",context:"short",status:"excluded",duration_seconds:3,known_correct:8,known_total:8},
  ];
  const original = JSON.stringify(rows);
  const series = Preliminary.metricSeries(rows, "duration_seconds");
  assert.deepEqual(series.map((r) => r.model), ["slow","missing","excluded"]);
  assert.deepEqual(series.map((r) => r.value), [20,null,null]);
  assert.deepEqual(Preliminary.groundingSeries(rows,"known").map((r) => r.value), [0,null,null]);
  assert.equal(JSON.stringify(rows), original);
  const source = fs.readFileSync(path.join(ROOT, "dashboard/js/preliminary.js"), "utf8");
  assert.doesNotMatch(source, /innerHTML|\bfetch\s*\(|XMLHttpRequest|WebSocket/);
});

test("preliminary sample charts distinguish failures, zero success and missing evidence", () => {
  const P = require(path.join(ROOT, "dashboard/js/preliminary.js"));
  const rows = [
    {model:"failed",context:"short",status:"unavailable",samples:3,completed:0,failed:3,truncated:0},
    {model:"absent",context:"long",status:"unavailable",samples:0,completed:0,failed:0,truncated:0},
    {model:"excluded",context:"long",status:"excluded",samples:3,completed:3,failed:0,truncated:2},
  ];
  const series = P.sampleSeries(rows);
  assert.deepEqual(series.slice(0,3).map((r) => r.value), [0,100,0]);
  assert.deepEqual(series.slice(3).map((r) => r.value), [null,null,null,null,null,null]);
  assert.equal(series[1].count, 3);
  assert.equal(series[1].total, 3);
});

test("session runs distinguish shared model IDs across providers without a merged funnel", () => {
  const dataset = structuredClone(fixture);
  dataset.schema_version = 5;
  dataset.funnel = [];
  dataset.runs = dataset.runs.map((run, index) => ({
    ...run,
    exclusions: [],
    preliminary: [],
    provider: index === 0 ? "ollama" : "lmstudio",
    session_id: "guided-multi-20261128-101000-18a018",
    load_seconds: index === 0 ? null : 1.25,
  }));
  Core.validateDashboardData(dataset);
  const view = Core.createDashboardView(dataset);
  const first = dataset.runs[0].participants[0];
  assert.ok(view.availableModels.includes(`Ollama · ${first}`));
  assert.ok(view.availableModels.some((model) => model.startsWith("LM Studio · ")));
  const filtered = Core.createDashboardView(dataset, { model: `Ollama · ${first}` });
  assert.ok(filtered.leaderboard.every((row) => row.run_id === dataset.runs[0].id));
  assert.equal(view.summary.bestScore, null);
  assert.deepEqual(Core.mergeDashboardData([dataset]).funnel, []);
  assert.throws(() => Core.validateDashboardData({
    ...dataset, runs: [{ ...dataset.runs[0], provider: "http://private.invalid" }, ...dataset.runs.slice(1)],
  }), /provider metadata/);
});

test("uses a shared scoreboard and model symbol in one verified cohort", () => {
  const dataset = structuredClone(fixture);
  const first = dataset.runs[0];
  const model = first.leaderboard[0].model;
  const sessionId = "guided-multi-20261222-123000-123abc";
  dataset.schema_version = 5;
  dataset.funnel = [];
  dataset.profile_order = [first.profile];
  dataset.runs = ["ollama", "lmstudio", "strata"].map((provider) => ({
    ...structuredClone(first), id: provider, provider, session_id: sessionId, load_seconds: null,
    exclusions: [], preliminary: [],
  }));
  const sessions = [{
    id: sessionId,
    cohorts: [{ run_ids: ["ollama", "lmstudio"], scores: [
      { run_id: "lmstudio", model, rank: 1, overall_score: 92, speed_score: 97, token_efficiency_score: 80 },
      { run_id: "ollama", model, rank: 2, overall_score: 81, speed_score: 60, token_efficiency_score: 100 },
    ] }],
  }];
  const view = Core.createDashboardView(dataset, {}, sessions);
  const mixed = Core.groupRows(view.comparisonRows).get("ollama").filter((row) => row.cohort_id);
  assert.deepEqual(mixed.map((row) => row.provider), ["lmstudio", "ollama"]);
  assert.deepEqual(mixed.map((row) => row.rank), [1, 2]);
  assert.equal(mixed[0].marker, mixed[1].marker);
  assert.ok(Core.groupRows(view.comparisonRows).has("strata"));
  assert.equal(view.leaderboard.find((row) => row.run_id === "ollama").cohort_id, undefined);
});

test("Pareto keeps only increasing quality at increasing cost", () => {
  const points = [
    ["best-cheap", 3, 70], ["worse-cheap", 3, 65], ["slower-tie", 6, 70], ["slower-better", 10, 90],
    ["slower-worse", 11, 80], ["missing", null, 100],
  ].map(([model, median_duration_seconds, quality_score], rank) => ({
    model, rank, median_duration_seconds, quality_score, run_id: "test-run",
  }));
  const plot = Core.buildEfficiencyCohorts(points)[0].duration;
  assert.deepEqual(plot.pareto.map((row) => row.model), ["best-cheap", "slower-better"]);
  assert.equal(plot.omitted_count, 1);
});

test("preliminary prefers completion in tables and measured results in charts", () => {
  const Preliminary = require(path.join(ROOT, "dashboard/js/preliminary.js"));
  const rows = [
    { model: "slow", context: "short", samples: 8, completed: 8, first_answer_seconds: 4 },
    { model: "fast", context: "short", samples: 4, completed: 4, first_answer_seconds: 1 },
    { model: "partial", context: "short", samples: 8, completed: 7, first_answer_seconds: 0.5 },
  ];
  assert.deepEqual(Preliminary.sortTable(rows).map((row) => row.model), ["fast", "slow", "partial"]);
  const items = rows.map((row) => ({ model: row.model, value: row.first_answer_seconds }));
  items.push({ model: "unknown", value: null });
  assert.deepEqual(Preliminary.sortSeries(items, true).map((row) => row.model), ["partial", "fast", "slow", "unknown"]);
});

test("session outcomes and task order preserve explicit failures", () => {
  const completed = { status: "completed", reason: null };
  const failed = { status: "completed", reason: "task_failed" };
  const integrity = { status: "excluded", reason: "integrity" };
  assert.deepEqual(Core.sessionOutcomeGroups([completed, failed, integrity]), { completed: [completed], other: [failed, integrity] });

  const dataset = structuredClone(fixture);
  dataset.runs.forEach((run) => run.tasks.reverse());
  const tasks = Core.createDashboardView(dataset).tasks;
  const states = ["passed", "below_threshold", "timeout", "error", "missing_score", "integrity_excluded"];
  for (let index = 1; index < tasks.length; index += 1) {
    const current = tasks[index], previous = tasks[index - 1];
    if (current.profile !== previous.profile) {
      assert.ok(dataset.profile_order.indexOf(previous.profile) < dataset.profile_order.indexOf(current.profile));
    } else {
      assert.ok(states.indexOf(previous.state) <= states.indexOf(current.state));
    }
  }
});

test("history groups repeated cases and averages every eligible result across profiles", () => {
  const base = Core.mergeDashboardData([fixture]).runs[0];
  const model = base.tasks[0].model;
  const sessionId = "guided-multi-20261222-123000-123abc";
  function run(id, profile, provider, mode, session, attempts, disqualified = false) {
    return {
      ...base, id, profile, provider, session_id: session, load_seconds: null,
      participants: [model], leaderboard: [], exclusions: [],
      integrity: {status: base.integrity.status, disqualified_models: disqualified ? [model] : []},
      thinking_control: {...base.thinking_control, requested: mode},
      tasks: attempts.map(([caseId, score, max, state], index) => ({
        ...base.tasks[0], case_id: caseId, case_title: caseId, case_title_en: caseId,
        score, max_score: max, repetition: index + 1,
        state, status: state === "timeout" ? "timeout" : "ok", integrity_valid: true,
      })),
    };
  }
  const input = {
    schema_version: 5, profile_order: ["smoke", "full", "custom"], funnel: [],
    runs: [
      run("smoke-a", "smoke", "ollama", "off", sessionId, [["patch", 100, 100, "passed"]]),
      run("full-a", "full", "ollama", "off", sessionId, [
        ["patch", 10, 50, "below_threshold"], ["sort", 0, 100, "below_threshold"],
      ]),
      run("single-a", "custom", "ollama", "off", null, [
        ["patch", 80, 100, "passed"], ["patch", null, 100, "missing_score"],
      ]),
      run("thinking-a", "custom", "ollama", "medium", null, [["patch", 60, 100, "passed"]]),
      run("excluded-b", "smoke", "lmstudio", "off", sessionId, [["patch", 100, 100, "passed"]], true),
      run("single-b", "custom", "lmstudio", "off", null, [["patch", 55, 100, "below_threshold"]]),
    ],
  };
  const dataset = Core.mergeDashboardData([input]);
  const original = JSON.stringify(dataset);
  const history = Core.createDashboardView(dataset, {}, [], true);
  const patchA = history.taskResults.find((row) => row.provider === "ollama" &&
    row.case_id === "patch" && row.thinking_mode === "off");
  assert.equal(patchA.run_id, "smoke-a");
  assert.equal(patchA.attempt_count, 4);
  assert.deepEqual(patchA.history_scores, {best: 100, worst: 20, average: 200 / 3, count: 3});
  assert.equal(history.taskResults.length, 4);
  assert.equal(history.tasks.length, 8);
  assert.deepEqual(history.summary.historyLeader, {model: `LM Studio · ${model}`, average: 55, count: 1});

  const filtered = Core.createDashboardView(dataset, {model: `Ollama · ${model}`, query: "patch"}, [], true);
  assert.equal(filtered.taskResults.length, 2);
  assert.deepEqual(filtered.summary.historyLeader, {model: `Ollama · ${model}`, average: 65, count: 4});
  const normal = Core.createDashboardView(dataset, {});
  assert.equal(normal.taskResults.length, 8);
  assert.equal(normal.summary.historyLeader, null);
  assert.equal(JSON.stringify(dataset), original);
});

test("CSV exports filtered task summaries and quotes spreadsheet formula prefixes", () => {
  const Csv = require(path.join(ROOT, "dashboard/js/csv.js"));
  const view = Core.createDashboardView(fixture, {query: "targeted"}, [], true);
  assert.ok(view.taskResults.length < Core.createDashboardView(fixture, {}, [], true).taskResults.length);
  const task = {...view.taskResults[0], model_id: "  =1+1", case_title_en: 'Title "with", punctuation'};
  const csv = Csv.buildCsv({...view, taskResults: [task]});
  assert.match(csv, /^\uFEFF"provider","model"/);
  assert.match(csv, /"  '=1\+1"|"'  =1\+1"/);
  assert.match(csv, /"Title ""with"", punctuation"/);
  assert.match(csv, /"best_percent","worst_percent","average_percent"\r\n/);
  assert.equal(csv.trimEnd().split("\r\n").length, 2);
});

const Tournament = require("../js/tournament.js");
const CompleteCsv = require("../js/csv.js");
function tournamentRun({id,model,provider="ollama",profile="smoke",score=90,seconds=10,output=100,mode="off",sandbox=true,scope="a",campaign="b",stage="c",identity="d",verified=true,seed="1",excluded=false,missing=false}) {
  const base=Core.mergeDashboardData([fixture]).runs[0];
  const hash=v=>v.repeat(64);
  const run={...base,id,profile,provider,session_id:null,load_seconds:0,questionnaire:[],preliminary:[],participants:[model],
    sandbox:{backend:sandbox?"macos-seatbelt":"audit-only",enforced:sandbox,filesystem_isolation:sandbox,process_isolation:sandbox,network_isolation:sandbox},
    thinking_control:{...base.thinking_control,status:"passed",requested:mode},integrity:{status:excluded?"violations_detected":"passed",disqualified_models:excluded?[model]:[]},
    planned:[{model,case_id:"case-one",repetition:1}],comparison:{scope:hash(scope),campaign:hash(campaign),stage:hash(stage),cases:[{id:"case-one",weight:1}],repetitions:1,seed,models:[{model,identity:hash(identity),verified,weights:null}]},
    exclusions:excluded?[{model,case_id:null,reason:"integrity_other"}]:[],leaderboard:excluded||missing?[]:[{...base.leaderboard[0],model,rank:1}],
    tasks:excluded||missing?[]:[{...base.tasks[0],model,case_id:"case-one",case_title:"Case",case_title_en:"Case",repetition:1,score,max_score:100,status:"ok",state:score>=60?"passed":"below_threshold",duration_seconds:seconds,output_tokens:output,integrity_valid:true}]};return run;
}
function synthetic7(runs){const input={schema_version:7,profile_order:[...new Set(runs.map(r=>r.profile))],runs,funnel:[]};input.funnel=Core.buildFunnel(runs.filter(r=>!r.session_id),input.profile_order);return input;}

test("virtual tournament combines compatible days with shared relative metrics, missing and excluded participants stay separate",()=>{
  const a=tournamentRun({id:"a-1",model:"alpha",provider:"ollama",score:90,seconds:10,output:100,identity:"d"});
  const repeat=tournamentRun({id:"a-2",model:"alpha",provider:"ollama",score:70,seconds:10,output:100,identity:"d",seed:"2"});
  const b=tournamentRun({id:"b-1",model:"alpha",provider:"lmstudio",score:90,seconds:20,output:200,identity:"e",seed:"3"});
  const no=tournamentRun({id:"missing",model:"missing",missing:true,identity:"f"});
  const ex=tournamentRun({id:"excluded",model:"excluded",excluded:true,identity:"0"});
  const standard=tournamentRun({id:"standard",model:"alpha",provider:"lmstudio",profile:"standard",stage:"1",identity:"e"});
  const runs=[a,repeat,b,no,ex,standard];const ds=synthetic7(runs);assert.equal(Core.validateDashboardData(ds),true);
  const before=JSON.stringify(ds);const group=Tournament.virtualTournaments(ds.runs)[0];assert.equal(group.seedCount,3);
  const smoke=group.stages[0];const ollama=smoke.rows.find(r=>r.provider==="ollama"&&r.model==="alpha");const lm=smoke.rows.find(r=>r.provider==="lmstudio"&&r.model==="alpha");
  assert.equal(ollama.quality,80);assert.equal(ollama.overall,84);assert.equal(ollama.attempts,2);
  assert.equal(lm.overall,87);assert.equal(smoke.rows[0].provider,"lmstudio");
  assert.equal(smoke.rows.find(r=>r.model==="excluded").overall,null);assert.equal(smoke.rows.find(r=>r.model==="missing").overall,null);
  assert.equal(group.stages[1].missing[0].provider,"ollama");assert.equal(group.provisional,true);assert.equal(JSON.stringify(ds),before);
});

test("virtual cohort separates modes, hardware, stage variants and unknown legacy",()=>{
  const a=tournamentRun({id:"a",model:"alpha"});const b=tournamentRun({id:"b",model:"alpha",mode:"medium",campaign:"e"});
  const variant=tournamentRun({id:"variant",model:"beta",stage:"f"});const hardware=tournamentRun({id:"other",model:"alpha",scope:"2",campaign:"3"});
  const legacy={...a,id:"legacy",comparison:null,planned:[]};const groups=Tournament.virtualTournaments([a,b,variant,hardware,legacy]);
  assert.equal(groups.length,3); assert.ok(groups.find(g=>g.campaign===a.comparison.campaign).stages[0].ambiguous);assert.equal(Tournament.matrix([a,b]).length,1);
  assert.equal(Tournament.sandboxKind(a),"active");assert.equal(Tournament.sandboxKind({...a,sandbox:{...a.sandbox,network_isolation:false}}),"unknown");
  assert.equal(Tournament.sandboxKind(tournamentRun({id:"audit",model:"alpha",sandbox:false})),"inactive");
});

test("full CSV contains raw reduced attempts, planned missing, exclusions and phases, independent of filters",()=>{
  const a=tournamentRun({id:"a",model:"alpha",score:0});const repeat=tournamentRun({id:"repeat",model:"alpha",score:87});
  const absent=tournamentRun({id:"absent",model:"=SUM(1)",missing:true});const excluded=tournamentRun({id:"excluded",model:"excluded",excluded:true});
  const dataset=synthetic7([a,repeat,absent,excluded]);const session={id:"synthetic-session",phases:[{provider:"strata",model:"not-resident",profile:"smoke",status:"failed",reason:"model_unavailable",manual_wait_seconds:3}]};
  const rows=CompleteCsv.allRows(dataset,[session]);const measured=rows.filter(r=>r.record_type==="attempt");assert.equal(measured.length,2);assert.equal(measured[0].score,0);
  assert.equal(rows.filter(r=>r.record_type==="planned_missing").length,2);assert.equal(rows.filter(r=>r.record_type==="exclusion").length,1);assert.equal(rows.filter(r=>r.record_type==="session_phase").length,1);
  assert.ok(rows.find(r=>r.model==="=SUM(1)"&&r.record_type==="planned_missing").score===undefined);
  const csv=CompleteCsv.buildAllCsv(dataset,[session]);assert.match(csv,/"'=SUM\(1\)"/);assert.match(csv,/"session_phase"/);assert.match(csv,/"sandbox_enforced"/);
  assert.equal(csv.trimEnd().split("\r\n").length,rows.length+1);
});

test("historical schema7 validates metadata and rejects duplicate or unsafe records",()=>{
  const a=tournamentRun({id:"a",model:"alpha"});const data=synthetic7([a]);assert.equal(Core.validateDashboardData(data),true);
  const invalid=JSON.parse(JSON.stringify(data));invalid.runs[0].planned.push({...invalid.runs[0].planned[0]});assert.throws(()=>Core.validateDashboardData(invalid),/planned/i);
  const bad=JSON.parse(JSON.stringify(data));bad.runs[0].comparison.models[0].path="/PRIVATE";assert.throws(()=>Core.validateDashboardData(bad),/fields/i);
  assert.equal(Core.mergeDashboardData([data,fixture]).schema_version,7);
});


test("same declared GGUF content groups differing labels without merging providers",()=>{
  const a=tournamentRun({id:"alias-a",model:"provider-A-name",provider:"lmstudio"});const b=tournamentRun({id:"alias-b",model:"different-label",provider:"unsloth",identity:"e"});
  a.comparison.models[0].weights="1".repeat(64);b.comparison.models[0].weights="1".repeat(64);
  const group=Tournament.matrix([a,b])[0];assert.equal(group.families.length,1);assert.equal(group.families[0].providers.length,2);
  assert.notEqual(group.families[0].providers[0].model,group.families[0].providers[1].model);
});

test("same exact legacy run can be enriched by v7 without accepting conflicting payloads",()=>{
  const a=tournamentRun({id:"enrich",model:"alpha"});const modern=synthetic7([a]);const legacy=JSON.parse(JSON.stringify(modern));legacy.schema_version=6;delete legacy.runs[0].comparison;delete legacy.runs[0].planned;
  for(const order of [[legacy,modern],[modern,legacy]]){const result=Core.mergeDashboardData(order);assert.equal(result.runs.length,1);assert.equal(result.runs[0].comparison.campaign,a.comparison.campaign);}
  const conflicting=JSON.parse(JSON.stringify(modern));conflicting.runs[0].comparison.scope="0".repeat(64);assert.throws(()=>Core.mergeDashboardData([modern,conflicting]),/collision/i);
  legacy.runs[0].tasks[0].score=12;assert.throws(()=>Core.mergeDashboardData([legacy,modern]),/collision/i);
});


test("cumulative date/session selection aggregates compatible custom runs but excludes them from virtual phases",()=>{
  const a=tournamentRun({id:"free-a",model:"alpha",profile:"custom",provider:"ollama",score:0,stage:"8"});
  const b=tournamentRun({id:"free-b",model:"alpha",profile:"custom",provider:"lmstudio",score:83,stage:"8",identity:"e"});
  const c=tournamentRun({id:"smoke-c",model:"alpha",provider:"lmstudio",score:95,identity:"e"});
  const different=tournamentRun({id:"free-diff",model:"alpha",profile:"custom",provider:"ollama",stage:"1"});
  for(const [run,date,session] of [[a,"2026-12-29","guided-multi-20261229-100000-abcdef"],[b,"2026-12-30","guided-multi-20261230-100000-abcdef"],[c,"2026-12-30","guided-multi-20261230-100000-abcdef"],[different,"2026-12-31","guided-multi-20261231-100000-abcdef"]]){run.finished_at=date+"T12:00:00";run.session_id=session;}
  const runs=[a,b,c,different],data=synthetic7(runs);assert.equal(Core.validateDashboardData(data),true);
  assert.equal(Tournament.selectScope(runs,"day",null).length,4);
  assert.deepEqual(Tournament.selectScope(runs,"day",new Set(["2026-12-29","2026-12-30"])).map(r=>r.id),[a.id,b.id,c.id]);
  assert.deepEqual(Tournament.selectScope(runs,"session",new Set(["session:guided-multi-20261230-100000-abcdef"])).map(r=>r.id),[b.id,c.id]);
  assert.equal(Tournament.selectScope(runs,"session",new Set()).length,0);
  const matrix=Tournament.matrix(runs);assert.equal(matrix.length,3);const group=matrix.find(g=>g.profile==="custom"&&g.runCount===2);
  assert.equal(group.families[0].providers.length,2);assert.equal(group.families[0].providers.find(p=>p.provider==="ollama").modes[0].mean,0);
  const virtual=Tournament.virtualTournaments(runs);assert.equal(virtual.length,1);assert.equal(virtual[0].runs,1);
  assert.deepEqual(virtual[0].stages[0].rows.map(r=>r.provider),["lmstudio"]);
});

test("CSV distinguishes a measured zero, decimal score, blank error and planned missing",()=>{
  const a=tournamentRun({id:"zero",model:"alpha",score:0});
  const b=tournamentRun({id:"fraction",model:"alpha",score:12.5});
  const c=tournamentRun({id:"error",model:"alpha"});c.tasks[0].score=null;c.tasks[0].status="error";c.tasks[0].state="error";
  const d=tournamentRun({id:"planned",model:"alpha",missing:true});
  const data=synthetic7([a,b,c,d]),rows=CompleteCsv.allRows(data,[]);const attempts=rows.filter(r=>r.record_type==="attempt");
  assert.equal(attempts.length,3);const scores=attempts.map(r=>r.score).filter(Number.isFinite);assert.deepEqual(scores,[0,12.5]);assert.equal(scores.reduce((x,y)=>x+y,0)/scores.length,6.25);
  assert.equal(rows.filter(r=>r.record_type==="planned_missing").length,1);assert.equal(attempts.find(r=>r.run_id==="error").score,null);
  const csv=CompleteCsv.buildAllCsv(data,[]);assert.ok(csv.startsWith("\uFEFF"));
});


test("single-provider legacy guided phases are selectable as one session",()=>{
  const a=tournamentRun({id:"guided-20261229-100000-abcdef--smoke",model:"alpha"});
  const b=tournamentRun({id:"guided-20261229-100000-abcdef--standard",model:"alpha",profile:"standard"});
  const c=tournamentRun({id:"guided-20261230-100000-abcdef--smoke",model:"alpha"});
  const all=[a,b,c];assert.equal(Tournament.scopeKey(a,"session"),Tournament.scopeKey(b,"session"));
  assert.deepEqual(Tournament.selectScope(all,"session",new Set([Tournament.scopeKey(a,"session")])).map(r=>r.id),[a.id,b.id]);
  assert.equal(Tournament.filteredRuns(synthetic7(all),"all","all","all","",Tournament.scopeKey(a,"session")).length,2);
});

test("dedicated Preliminary comparison retains per-run evidence and separates sandbox states", () => {
  const P = require("../js/preliminary.js");
  const runs = [
    {id:"a",provider:"ollama",benchmark_version:"0.23.0",finished_at:"2026-12-29T10:00:00Z",thinking_control:{requested:"off",status:"passed"},sandbox:{backend:"macos-seatbelt",enforced:true,filesystem_isolation:true,process_isolation:true,network_isolation:true}},
    {id:"b",provider:"lmstudio",benchmark_version:"0.23.0",finished_at:"2026-12-30T10:00:00Z",thinking_control:{requested:"medium",status:"partial"},sandbox:{backend:"audit-only",enforced:false,filesystem_isolation:false,process_isolation:false,network_isolation:false}},
    {id:"c",provider:"ollama",sandbox:{}},
  ];
  const view={runs,preliminary:[
    {run_id:"a",model:"alpha",context:"short",status:"measured",first_answer_seconds:0},
    {run_id:"a",model:"alpha",context:"long",status:"measured",first_answer_seconds:2},
    {run_id:"b",model:"alpha",context:"short",status:"unavailable",first_answer_seconds:null},
    {run_id:"c",model:"alpha",context:"grounding",status:"unavailable"},
  ],questionnaire:[{run_id:"b",model:"alpha",status:"truncated",answered:1}]};
  const before=JSON.stringify(view);
  const groups=P.comparisonGroups(view,Tournament.sandboxKind);
  assert.deepEqual(groups.map(g=>g.sandbox),["active","inactive","unknown"]);
  assert.equal(groups[0].preliminary.length,2);
  assert.equal(groups[0].preliminary.find(x=>x.row.context==="short").row.first_answer_seconds,0);
  assert.equal(groups[1].preliminary[0].row.first_answer_seconds,null);
  assert.equal(groups[1].questionnaire[0].provider,"lmstudio");
  assert.equal(groups[1].questionnaire[0].mode,"medium");
  assert.equal(groups[2].preliminary[0].mode,"unknown");
  assert.equal(JSON.stringify(view),before);
  assert.deepEqual(P.comparisonGroups({runs:[],preliminary:[],questionnaire:[]},Tournament.sandboxKind),[]);
});
