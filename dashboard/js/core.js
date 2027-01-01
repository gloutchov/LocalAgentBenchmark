(function (root, factory) {
  "use strict";
  const api = factory();
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  if (root) {
    root.LocalAgentDashboardCore = api;
    root.LocalAgentDashboard = api;
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  const SCHEMA_VERSION = 7;
  const PROVIDER_LABELS = Object.freeze({
    ollama: "Ollama", lmstudio: "LM Studio", llama_cpp: "llama.cpp", unsloth: "Unsloth", colibri: "Colibrì", strata: "Strata",
  });
  const SESSION_ID = /^guided-multi-[0-9]{8}-[0-9]{6}-[0-9a-f]{6}$/;

  function modelLabel(run, model) {
    return run.provider ? `${PROVIDER_LABELS[run.provider]} · ${model}` : model;
  }
  const SUPPORTED_SCHEMA_VERSIONS = new Set([1, 2, 3, 4, 5, 6, 7]);
  const EXCLUSION_REASONS = new Set([
    "thinking_observed_off", "thinking_unverified", "provider_incompatible", "provider_context_mismatch", "provider_model_bundle_changed", "workspace_boundary",
    "repository_mutation", "snapshot_mutation", "integrity_other",
  ]);
  const PROFILE_ORDER = ["preliminary", "smoke", "standard", "full", "thinking", "showcase"];
  const FUNNEL_PIPELINE = ["smoke", "standard", "full"];
  const SORT_FIELDS = new Set([
    "rank",
    "overall_score",
    "quality_score",
    "completion_rate",
    "speed_score",
    "token_efficiency_score",
    "median_duration_seconds",
    "median_output_tokens",
  ]);

  const PRELIMINARY_METRICS = ["first_answer_seconds", "duration_seconds", "output_tokens_per_second", "decode_tokens_per_second", "max_chunk_gap_seconds", "first_answer_min_seconds", "first_answer_max_seconds", "output_tokens_min_per_second", "output_tokens_max_per_second"];
  const PRELIMINARY_COUNTS = ["samples", "completed", "failed", "truncated", "known_total", "known_correct", "missing_total", "missing_correct", "premise_total", "premise_correct", "unsupported_answers", "unnecessary_abstentions", "invalid_answers"];
  function validatePreliminary(rows) {
    if (!Array.isArray(rows)) fail("Invalid preliminary rows");
    for (const row of rows) {
      exactKeys(row, ["model","context","status",...PRELIMINARY_METRICS,...PRELIMINARY_COUNTS], "preliminary row");
      if (!isText(row.model) || !/^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/.test(row.context) || !["measured","unavailable","excluded"].includes(row.status)) fail("Invalid preliminary metadata");
      if (PRELIMINARY_METRICS.some((key) => !isNullableNumber(row[key])) || PRELIMINARY_COUNTS.some((key) => !Number.isInteger(row[key]) || row[key] < 0)) fail("Invalid preliminary measurements");
      if (row.completed + row.failed !== row.samples || row.truncated > row.completed || ["known","missing","premise"].some((p) => row[p+"_correct"] > row[p+"_total"])) fail("Inconsistent preliminary counts");
      if (row.status === "excluded" && PRELIMINARY_METRICS.some((key) => row[key] !== null)) fail("Excluded preliminary metrics");
    }
  }

  function fail(message) {
    throw new Error(message);
  }

  function isObject(value) {
    return value !== null && typeof value === "object" && !Array.isArray(value);
  }

  const QUESTIONNAIRE_COUNTS = ["answered", "missing", "objective_correct", "objective_incorrect", "manual_pending"];
  const QUESTIONNAIRE_METRICS = ["first_answer_seconds", "duration_seconds", "input_tokens", "output_tokens"];

  function validateQuestionnaire(run) {
    const rows = run.questionnaire;
    if (!Array.isArray(rows) || (rows.length && (run.profile !== "preliminary" || run.preliminary.length ||
        run.leaderboard.length || run.tasks.length))) fail("Invalid questionnaire rows");
    const models = new Set();
    for (const row of rows) {
      exactKeys(row, ["model", "status", "questions", "objective_questions", ...QUESTIONNAIRE_COUNTS, ...QUESTIONNAIRE_METRICS], "questionnaire row");
      if (!isText(row.model) || !run.participants.includes(row.model) || models.has(row.model) ||
          !["complete", "incomplete", "truncated", "invalid", "error", "excluded"].includes(row.status) ||
          !Number.isInteger(row.questions) || row.questions < 1 || row.questions > 100 ||
          !Number.isInteger(row.objective_questions) || row.objective_questions < 0 ||
          row.objective_questions > row.questions) fail("Invalid questionnaire metadata");
      models.add(row.model);
      const counts = QUESTIONNAIRE_COUNTS.map((key) => row[key]);
      const [answered, missing, correct, incorrect, manual] = counts;
      if (["complete", "incomplete"].includes(row.status) ||
          (row.status === "truncated" && counts.some((value) => value !== null))) {
        if (counts.some((value) => !Number.isInteger(value) || value < 0) || answered + missing !== row.questions ||
            correct + incorrect + manual !== answered || correct + incorrect > row.objective_questions ||
            manual > row.questions - row.objective_questions || (row.status === "complete" && missing !== 0) ||
            (row.status === "incomplete" && missing === 0)) fail("Inconsistent questionnaire counts");
      } else if (counts.some((value) => value !== null)) fail("Unexpected questionnaire counts");
      if (QUESTIONNAIRE_METRICS.some((key) => !isNullableNumber(row[key]) ||
          (row[key] !== null && (row[key] < 0 || row.status === "excluded"))) ||
          (run.integrity.disqualified_models.includes(row.model) && row.status !== "excluded")) fail("Invalid questionnaire measurements");
    }
  }

  function isText(value) {
    return typeof value === "string" && value.trim().length > 0;
  }

  function isNullableNumber(value) {
    return value === null || (typeof value === "number" && Number.isFinite(value) && value >= 0);
  }

  function isNullableInteger(value) {
    return value === null || (Number.isInteger(value) && value >= 0);
  }

  function isNullableText(value) {
    return value === null || isText(value);
  }

  function exactKeys(value, keys, label) {
    if (!isObject(value)) fail(`Invalid ${label}`);
    const actual = Object.keys(value).sort();
    const expected = [...keys].sort();
    if (JSON.stringify(actual) !== JSON.stringify(expected)) fail(`Invalid fields in ${label}`);
  }

  function uniqueTextList(value, label) {
    if (!Array.isArray(value) || value.some((item) => !isText(item))) fail(`${label} must be a string list`);
    if (new Set(value).size !== value.length) fail(`${label} contains duplicates`);
  }

  function validateLeaderboard(row, runId) {
    exactKeys(
      row,
      [
        "rank",
        "model",
        "overall_score",
        "quality_score",
        "completion_rate",
        "speed_score",
        "token_efficiency_score",
        "median_duration_seconds",
        "median_output_tokens",
        "median_cpu_seconds",
        "median_energy_joules",
        "score_stddev",
        "successful_tasks",
        "total_tasks",
        "case_scores",
      ],
      `leaderboard row in ${runId}`
    );
    if (!isObject(row) || !isText(row.model)) fail(`Invalid leaderboard row in ${runId}`);
    if (
      !Number.isInteger(row.rank) ||
      row.rank < 1 ||
      !isObject(row.case_scores) ||
      Object.entries(row.case_scores).some(([caseId, score]) => !isText(caseId) || !isNullableNumber(score) || score === null)
    ) {
      fail(`Invalid leaderboard metadata in ${runId}`);
    }
    if (!isNullableInteger(row.successful_tasks) || !isNullableInteger(row.total_tasks)) {
      fail(`Invalid leaderboard task counts in ${runId}`);
    }
    for (const key of [
      "overall_score",
      "quality_score",
      "completion_rate",
      "speed_score",
      "token_efficiency_score",
      "median_duration_seconds",
      "median_output_tokens",
      "median_cpu_seconds",
      "median_energy_joules",
      "score_stddev",
    ]) {
      if (!isNullableNumber(row[key])) fail(`Invalid ${key} in ${runId}`);
    }
  }

  function validateTask(task, runId) {
    exactKeys(
      task,
      [
        "model",
        "case_id",
        "case_title",
        "case_title_en",
        "category",
        "repetition",
        "status",
        "state",
        "score",
        "max_score",
        "duration_seconds",
        "output_tokens",
        "tool_calls",
        "tool_errors",
        "cpu_seconds",
        "energy_joules",
        "integrity_valid",
      ],
      `task in ${runId}`
    );
    if (
      !isObject(task) ||
      !isText(task.model) ||
      !isText(task.case_id) ||
      !isText(task.case_title) ||
      !isText(task.case_title_en) ||
      !isText(task.category) ||
      !isText(task.status)
    ) {
      fail(`Invalid task in ${runId}`);
    }
    if (
      !["passed", "below_threshold", "timeout", "error", "missing_score", "integrity_excluded"].includes(task.state) ||
      !Number.isInteger(task.repetition) ||
      task.repetition < 1 ||
      !isNullableInteger(task.output_tokens) ||
      !isNullableInteger(task.tool_calls) ||
      !isNullableInteger(task.tool_errors) ||
      (task.integrity_valid !== null && typeof task.integrity_valid !== "boolean")
    ) {
      fail(`Invalid task metadata in ${runId}`);
    }
    if (!isText(task.state) || !isText(task.status)) fail(`Invalid task state in ${runId}`);
    for (const key of ["score", "max_score", "duration_seconds", "cpu_seconds", "energy_joules"]) {
      if (!isNullableNumber(task[key])) fail(`Invalid task ${key} in ${runId}`);
    }
  }

  function validateTournament(run) {
    const hex = (x) => typeof x === "string" && /^[a-f0-9]{64}$/.test(x);
    const caseId = (x) => typeof x === "string" && /^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/.test(x);
    const bounded = (x) => Number.isInteger(x) && x >= 1 && x <= 20000;
    if (!Array.isArray(run.planned) || run.planned.length > 20000) fail("Invalid tournament plan");
    const keys = new Set();
    for (const row of run.planned) {
      exactKeys(row, ["model", "case_id", "repetition"], "planned task");
      const key = JSON.stringify([row.model, row.case_id, row.repetition]);
      if (!run.participants.includes(row.model) || !caseId(row.case_id) || !bounded(row.repetition) || keys.has(key)) fail("Invalid planned task");
      keys.add(key);
    }
    const c = run.comparison;
    if (c === null) return;
    exactKeys(c, ["scope", "campaign", "stage", "cases", "repetitions", "seed", "models"], "tournament metadata");
    if (!hex(c.scope) || !hex(c.campaign) || !hex(c.stage) || ![...FUNNEL_PIPELINE, "custom"].includes(run.profile) || !bounded(c.repetitions)
        || typeof c.seed !== "string" || !/^[0-9]{1,20}$/.test(c.seed) || BigInt(c.seed) >= 2n ** 64n
        || !Array.isArray(c.cases) || !c.cases.length || c.cases.length * c.repetitions > 20000 || !Array.isArray(c.models)) fail("Invalid tournament metadata");
    const ids = new Set();
    for (const row of c.cases) {
      exactKeys(row, ["id", "weight"], "tournament case");
      if (!caseId(row.id) || ids.has(row.id) || !Number.isFinite(row.weight) || row.weight <= 0 || row.weight > 100) fail("Invalid tournament case");
      ids.add(row.id);
    }
    const models = new Set();
    for (const row of c.models) {
      exactKeys(row, ["model", "identity", "verified", "weights"], "tournament model");
      if (!run.participants.includes(row.model) || models.has(row.model) || !hex(row.identity) || typeof row.verified !== "boolean" || (row.weights !== null && (!row.verified || !hex(row.weights)))) fail("Invalid tournament model");
      models.add(row.model);
    }
    if (models.size !== run.participants.length) fail("Incomplete tournament model metadata");
  }

  function validateDashboardData(dataset) {
    if (!isObject(dataset) || !SUPPORTED_SCHEMA_VERSIONS.has(dataset.schema_version)) {
      fail("Unsupported dashboard schema");
    }
    exactKeys(dataset, ["schema_version", "profile_order", "runs", "funnel"], "dashboard dataset");
    uniqueTextList(dataset.profile_order, "profile_order");
    if (dataset.profile_order.length === 0) fail("profile_order cannot be empty");
    if (!Array.isArray(dataset.runs) || dataset.runs.length === 0) fail("runs cannot be empty");
    if (!Array.isArray(dataset.funnel)) fail("funnel must be a list");

    const profiles = new Set(dataset.profile_order);
    const runIds = new Set();
    for (const run of dataset.runs) {
      const runFields = [
        "id",
        "profile",
        "benchmark_version",
        "started_at",
        "finished_at",
        "provenance",
        "sandbox",
        "integrity",
        "participants",
        "leaderboard",
        "tasks",
      ];
      if (dataset.schema_version >= 2) runFields.push("thinking_control");
      if (dataset.schema_version >= 3) runFields.push("exclusions");
      if (dataset.schema_version >= 4) {
        runFields.push("preliminary");
        validatePreliminary(run.preliminary);
        if (run.profile !== "preliminary" && run.preliminary.length) fail("Unexpected preliminary rows");
      }
      if (dataset.schema_version >= 5) {
        runFields.push("provider", "session_id", "load_seconds");
        if ((run.provider !== null && !Object.hasOwn(PROVIDER_LABELS, run.provider)) ||
            (run.session_id !== null && (typeof run.session_id !== "string" ||
              !SESSION_ID.test(run.session_id) || run.provider === null)) ||
            (run.load_seconds !== null && (!Number.isFinite(run.load_seconds) || run.load_seconds < 0))) {
          fail("Invalid provider metadata");
        }
      }
      if (dataset.schema_version >= 6) runFields.push("questionnaire");
      if (dataset.schema_version >= 7) runFields.push("comparison", "planned");
      exactKeys(
        run,
        runFields,
        "dashboard run"
      );
      if (!isObject(run) || !isText(run.id) || !profiles.has(run.profile)) fail("Invalid dashboard run");
      if (!isText(run.benchmark_version) || !isNullableText(run.started_at) || !isNullableText(run.finished_at)) {
        fail(`Invalid dashboard run metadata in ${run.id}`);
      }
      if (runIds.has(run.id)) fail(`Duplicate run id: ${run.id}`);
      runIds.add(run.id);
      uniqueTextList(run.participants, `participants in ${run.id}`);
      if (dataset.schema_version >= 7) validateTournament(run);
      if (!Array.isArray(run.leaderboard) || !Array.isArray(run.tasks)) fail(`Invalid lists in ${run.id}`);
      run.leaderboard.forEach((row) => validateLeaderboard(row, run.id));
      run.tasks.forEach((task) => validateTask(task, run.id));
      if (!isObject(run.integrity) || !Array.isArray(run.integrity.disqualified_models)) {
        fail(`Invalid integrity in ${run.id}`);
      }
      exactKeys(run.integrity, ["status", "disqualified_models"], `integrity in ${run.id}`);
      uniqueTextList(run.integrity.disqualified_models, `disqualified_models in ${run.id}`);
      if (dataset.schema_version >= 3) {
        if (!Array.isArray(run.exclusions)) fail(`Invalid exclusions in ${run.id}`);
        run.exclusions.forEach((exclusion) => {
          exactKeys(exclusion, ["model", "reason", "case_id"], `exclusion in ${run.id}`);
          if (!run.integrity.disqualified_models.includes(exclusion.model) ||
              !EXCLUSION_REASONS.has(exclusion.reason) ||
              (exclusion.case_id !== null &&
                (typeof exclusion.case_id !== "string" ||
                 !/^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/.test(exclusion.case_id)))) {
            fail(`Invalid exclusion in ${run.id}`);
          }
        });
      }
      if (dataset.schema_version >= 2) {
        exactKeys(
          run.thinking_control,
          ["version", "status", "requested", "reasoning_effort", "source"],
          `thinking control in ${run.id}`
        );
        if (
          !Number.isInteger(run.thinking_control.version) ||
          run.thinking_control.version < 0 ||
          !isText(run.thinking_control.status) ||
          !isText(run.thinking_control.requested) ||
          !isNullableText(run.thinking_control.reasoning_effort) ||
          !isText(run.thinking_control.source)
        ) {
          fail(`Invalid thinking control in ${run.id}`);
        }
      }
      exactKeys(
        run.provenance,
        ["run_schema_version", "report_schema_version", "run_sha256", "report_sha256", "repository_commit"],
        `provenance in ${run.id}`
      );
      exactKeys(
        run.sandbox,
        ["backend", "enforced", "filesystem_isolation", "process_isolation", "network_isolation"],
        `sandbox in ${run.id}`
      );
      if (
        ![2, 3, 4].includes(run.provenance.run_schema_version) ||
        ![2, 3, 4].includes(run.provenance.report_schema_version) ||
        !/^[a-f0-9]{64}$/.test(run.provenance.run_sha256) ||
        !/^[a-f0-9]{64}$/.test(run.provenance.report_sha256) ||
        !isNullableText(run.provenance.repository_commit) ||
        !isText(run.sandbox.backend) ||
        ["enforced", "filesystem_isolation", "process_isolation", "network_isolation"].some(
          (key) => typeof run.sandbox[key] !== "boolean"
        ) ||
        !isText(run.integrity.status)
      ) {
        fail(`Invalid metadata in ${run.id}`);
      }
      if (!isObject(run.sandbox) || !isObject(run.provenance)) fail(`Invalid metadata in ${run.id}`);
      if (dataset.schema_version >= 6) validateQuestionnaire(run);
    }

    const funnelProfiles = dataset.funnel.map((stage) => (isObject(stage) ? stage.profile : null));
    const funnelProfilesWithRuns = dataset.schema_version >= 5
      ? new Set(dataset.runs.filter((run) => !run.session_id).map((run) => run.profile)) : profiles;
    const expectedFunnelProfiles =
      dataset.schema_version === 1
        ? dataset.profile_order
        : FUNNEL_PIPELINE.filter((profile) => funnelProfilesWithRuns.has(profile));
    if (JSON.stringify(funnelProfiles) !== JSON.stringify(expectedFunnelProfiles)) {
      fail("Funnel does not match profile_order");
    }
    for (const stage of dataset.funnel) {
      exactKeys(
        stage,
        [
          "profile",
          "run_ids",
          "participants",
          "new_participants",
          "next_profile",
          "continued_to_next",
          "not_run_in_next",
        ],
        `funnel stage ${stage.profile}`
      );
      for (const key of [
        "run_ids",
        "participants",
        "new_participants",
        "continued_to_next",
        "not_run_in_next",
      ]) {
        uniqueTextList(stage[key], `${key} in ${stage.profile}`);
      }
      if (stage.next_profile !== null && !profiles.has(stage.next_profile)) fail("Invalid next funnel profile");
    }
    return true;
  }

  function canonical(value) {
    if (Array.isArray(value)) return `[${value.map(canonical).join(",")}]`;
    if (isObject(value)) {
      return `{${Object.keys(value)
        .sort()
        .map((key) => `${JSON.stringify(key)}:${canonical(value[key])}`)
        .join(",")}}`;
    }
    return JSON.stringify(value);
  }

  function clone(value) {
    return JSON.parse(JSON.stringify(value));
  }

  function profileOrder(profiles) {
    const available = new Set(profiles);
    const ordered = PROFILE_ORDER.filter((profile) => available.has(profile));
    const extras = [...available].filter((profile) => !PROFILE_ORDER.includes(profile)).sort();
    return ordered.concat(extras);
  }

  function buildFunnel(runs, order) {
    const funnelOrder = FUNNEL_PIPELINE.filter((profile) => runs.some((run) => run.profile === profile));
    const runIds = new Map();
    const participants = new Map();
    order.forEach((profile) => {
      runIds.set(profile, []);
      participants.set(profile, new Set());
    });
    for (const run of runs) {
      runIds.get(run.profile).push(run.id);
      run.participants.forEach((model) => participants.get(run.profile).add(model));
    }
    return funnelOrder.map((profile, index) => {
      const current = participants.get(profile);
      const previous = index > 0 ? participants.get(funnelOrder[index - 1]) : new Set();
      const nextProfile = index + 1 < funnelOrder.length ? funnelOrder[index + 1] : null;
      const following = nextProfile ? participants.get(nextProfile) : new Set();
      const sorted = (values) => [...values].sort((a, b) => a.localeCompare(b));
      return {
        profile,
        run_ids: [...runIds.get(profile)].sort(),
        participants: sorted(current),
        new_participants: sorted(index === 0 ? current : new Set([...current].filter((item) => !previous.has(item)))),
        next_profile: nextProfile,
        continued_to_next: nextProfile ? sorted(new Set([...current].filter((item) => following.has(item)))) : [],
        not_run_in_next: nextProfile ? sorted(new Set([...current].filter((item) => !following.has(item)))) : [],
      };
    });
  }

  function normalizeRun(run, schemaVersion, targetVersion) {
    const normalized = clone(run);
    if (schemaVersion < 2) {
      normalized.thinking_control = {
        version: 0,
        status: "unverified",
        requested: "unknown",
        reasoning_effort: null,
        source: "legacy_unverified",
      };
    }
    if (schemaVersion < 3) normalized.exclusions = [];
    if (schemaVersion < 4) normalized.preliminary = [];
    if (targetVersion >= 5 && schemaVersion < 5) {
      normalized.provider = null;
      normalized.session_id = null;
      normalized.load_seconds = null;
    }
    if (targetVersion >= 6 && schemaVersion < 6) normalized.questionnaire = [];
    if (targetVersion >= 7 && schemaVersion < 7) { normalized.comparison = null; normalized.planned = []; }
    return normalized;
  }

  function mergeDashboardData(datasets) {
    if (!Array.isArray(datasets) || datasets.length === 0) fail("Select at least one dashboard dataset");
    const targetVersion = Math.max(4, ...datasets.map((dataset) => dataset.schema_version));
    const runsById = new Map();
    const sourceSchema = new Map();
    const profiles = [];
    for (const dataset of datasets) {
      validateDashboardData(dataset);
      dataset.profile_order.forEach((profile) => profiles.push(profile));
      for (const run of dataset.runs) {
        const normalized = normalizeRun(run, dataset.schema_version, targetVersion);
        const existing = runsById.get(run.id);
        if (existing && canonical(existing) !== canonical(normalized)) {
          const priorSchema = sourceSchema.get(run.id);
          const common = (value) => {const {comparison, planned, ...base} = value; return base;};
          // Same underlying run/report plus exact common fields: a legacy export
          // can be enriched with schema-7 metadata. Never accept conflicting v7.
          if (targetVersion < 7 || (priorSchema >= 7) === (dataset.schema_version >= 7)
              || canonical(common(existing)) !== canonical(common(normalized))) fail(`Run id collision: ${run.id}`);
          if (dataset.schema_version >= 7) {runsById.set(run.id, normalized);sourceSchema.set(run.id,dataset.schema_version);}
        } else if (!existing) {runsById.set(run.id, normalized);sourceSchema.set(run.id,dataset.schema_version);}
        else sourceSchema.set(run.id,Math.max(sourceSchema.get(run.id),dataset.schema_version));
      }
    }
    const order = profileOrder(profiles);
    const index = new Map(order.map((profile, position) => [profile, position]));
    const runs = [...runsById.values()].sort(
      (left, right) => index.get(left.profile) - index.get(right.profile) || left.id.localeCompare(right.id)
    );
    const merged = {
      schema_version: targetVersion, profile_order: order, runs,
      funnel: buildFunnel(runs.filter((run) => !run.session_id), order),
    };
    validateDashboardData(merged);
    return merged;
  }

  function collectModels(runs) {
    const models = new Set();
    for (const run of runs) {
      run.participants.forEach((model) => models.add(modelLabel(run, model)));
      run.leaderboard.forEach((row) => models.add(modelLabel(run, row.model)));
      run.tasks.forEach((task) => models.add(modelLabel(run, task.model)));
      run.integrity.disqualified_models.forEach((model) => models.add(modelLabel(run, model)));
      (run.exclusions || []).forEach((exclusion) => models.add(modelLabel(run, exclusion.model)));
    }
    return [...models].sort((a, b) => a.localeCompare(b));
  }

  function compareRows(left, right, field, direction) {
    const a = left[field];
    const b = right[field];
    if (a === null || a === undefined) return b === null || b === undefined ? 0 : 1;
    if (b === null || b === undefined) return -1;
    const comparison = typeof a === "string" ? a.localeCompare(b) : Number(a) - Number(b);
    return direction === "asc" ? comparison : -comparison;
  }

  function buildLogDomain(values) {
    const positive = values.filter((value) => typeof value === "number" && Number.isFinite(value) && value > 0);
    if (!positive.length) return null;
    const minimum = Math.min(...positive);
    const maximum = Math.max(...positive);
    const rawLow = Math.log10(minimum);
    const rawHigh = Math.log10(maximum);
    const span = rawHigh - rawLow;
    const padding = span === 0 ? 0.35 : Math.max(0.06, span * 0.08);
    const low = rawLow - padding;
    const high = rawHigh + padding;
    const ticks = [];
    for (let exponent = Math.floor(low) - 1; exponent <= Math.ceil(high) + 1; exponent += 1) {
      for (const multiplier of [1, 2, 5]) {
        const tick = multiplier * 10 ** exponent;
        if (tick >= 10 ** low && tick <= 10 ** high) ticks.push(tick);
      }
    }
    if (!ticks.length) ticks.push(minimum);
    const uniqueTicks = [...new Set(ticks)].sort((left, right) => left - right);
    const visibleTicks = uniqueTicks.length <= 7
      ? uniqueTicks
      : [...new Set(Array.from({ length: 7 }, (_item, index) => uniqueTicks[Math.round(index * (uniqueTicks.length - 1) / 6)]))];
    return {
      minimum: 10 ** low,
      maximum: 10 ** high,
      ticks: visibleTicks,
    };
  }

  function efficiencyState(row) {
    if (typeof row.completion_rate !== "number" || row.completion_rate <= 0) return "below";
    return row.completion_rate >= 100 ? "complete" : "partial";
  }

  function paretoFront(points, field) {
    const ordered = [...points].sort((a, b) => a[field] - b[field] || b.quality_score - a.quality_score);
    let bestQuality = -Infinity;
    return ordered.filter((point) => {
      if (point.quality_score <= bestQuality) return false;
      bestQuality = point.quality_score;
      return true;
    });
  }

  function groupRows(rows, key = (row) => row.cohort_id || row.run_id) {
    const groups = new Map();
    for (const row of rows) {
      const id = key(row);
      if (!groups.has(id)) groups.set(id, []);
      groups.get(id).push(row);
    }
    return groups;
  }

  function sessionCohorts(sessions) {
    const runs = new Map();
    for (const session of sessions) {
      for (const entry of session.cohorts || []) {
        const scores = new Map(entry.scores.map((row) => [JSON.stringify([row.run_id, row.model]), row]));
        for (const id of entry.run_ids) {
          runs.set(id, { id: entry.run_ids[0], session: session.id, scores });
        }
      }
    }
    return runs;
  }

  function sessionOutcomeGroups(rows) {
    const completed = [];
    const other = [];
    for (const row of rows) {
      (row.status === "completed" && !row.reason ? completed : other).push(row);
    }
    return { completed, other };
  }

  function buildEfficiencyPlot(points, field) {
    const plotted = points.filter((point) => typeof point[field] === "number" && point[field] > 0);
    const domain = buildLogDomain(plotted.map((point) => point[field]));
    return {
      field,
      domain,
      points: plotted,
      pareto: paretoFront(plotted, field),
      omitted_count: points.length - plotted.length,
    };
  }

  function buildEfficiencyCohorts(leaderboard, runOrder) {
    const groups = groupRows(leaderboard.filter((row) => typeof row.quality_score === "number").map((row) => ({
      ...row,
      state: efficiencyState(row),
    })));
    const cohorts = [...groups.entries()].map(([runId, rawPoints]) => {
      const points = rawPoints.sort((left, right) => left.rank - right.rank || left.model.localeCompare(right.model));
      const qualityMaximum = Math.max(100, ...points.map((point) => point.quality_score));
      return {
        run_id: runId,
        session_id: points[0].comparison_session,
        profile: points[0].profile,
        thinking_mode: points[0].thinking_mode,
        quality_maximum: Math.ceil(qualityMaximum / 25) * 25,
        duration: buildEfficiencyPlot(points, "median_duration_seconds"),
        tokens: buildEfficiencyPlot(points, "median_output_tokens"),
      };
    });
    if (Array.isArray(runOrder)) {
      const positions = new Map(runOrder.map((runId, index) => [runId, index]));
      cohorts.sort((left, right) => (positions.get(left.run_id) ?? Number.MAX_SAFE_INTEGER) - (positions.get(right.run_id) ?? Number.MAX_SAFE_INTEGER));
    }
    return cohorts;
  }

  function scoreSummary(rows, getScore) {
    let best = null;
    let worst = null;
    let total = 0;
    let count = 0;
    let bestRow = rows[0];
    for (const row of rows) {
      const score = getScore(row);
      if (!Number.isFinite(score)) continue;
      if (best === null || score > best) {
        best = score;
        bestRow = row;
      }
      worst = worst === null ? score : Math.min(worst, score);
      total += score;
      count += 1;
    }
    return { best, worst, average: count ? total / count : null, count, bestRow };
  }

  function historyTaskScore(task) {
    if (task.state === "integrity_excluded" || task.integrity_valid === false ||
        !Number.isFinite(task.score) || task.max_score === 0) return null;
    return task.score * 100 / (task.max_score ?? 100);
  }

  function historyResults(tasks) {
    return [...groupRows(tasks, (task) => JSON.stringify([
      task.provider, task.model_id, task.case_id, task.thinking_mode,
    ])).values()].map((rows) => {
      const { bestRow, ...scores } = scoreSummary(rows, historyTaskScore);
      return { ...bestRow, history_scores: scores, attempt_count: rows.length };
    });
  }

  function historyLeader(tasks) {
    const models = groupRows(tasks, (task) => JSON.stringify([task.provider, task.model_id]));
    const standings = [...models.values()].map((rows) => {
      const { average, count } = scoreSummary(rows, historyTaskScore);
      return { model: rows[0].model, average, count };
    });
    return standings.filter((row) => row.count).sort((a, b) =>
      b.average - a.average || a.model.localeCompare(b.model)
    )[0] || null;
  }

  function createDashboardView(dataset, filters, sessions = [], history = false) {
    validateDashboardData(dataset);
    const options = filters && isObject(filters) ? filters : {};
    const selectedProfile = dataset.profile_order.includes(options.profile) ? options.profile : "all";
    const selectedModel = isText(options.model) ? options.model : "all";
    const query = isText(options.query) ? options.query.trim().toLocaleLowerCase() : "";
    const sortBy = SORT_FIELDS.has(options.sortBy) ? options.sortBy : "overall_score";
    const sortDirection = options.sortDirection === "asc" ? "asc" : "desc";
    const selectedRuns = Array.isArray(options.runIds) ? new Set(options.runIds) : null;
    const runs = dataset.runs.filter((run) => (!selectedRuns || selectedRuns.has(run.id)) && (selectedProfile === "all" || run.profile === selectedProfile));
    const availableModels = collectModels(runs);
    const cohorts = sessionCohorts(sessions);
    const modelIds = [...new Set(dataset.runs.flatMap((run) => run.participants))].sort();
    const markerByModel = new Map(modelIds.map((id, index) => [id, index]));
    const tagged = (run, row) => ({
      ...clone(row),
      model: modelLabel(run, row.model),
      model_id: row.model,
      marker: markerByModel.get(row.model) ?? 0,
      run_id: run.id,
      run_date: run.finished_at,
      provider: run.provider,
      profile: run.profile,
      thinking_mode: run.thinking_control ? run.thinking_control.requested : "unknown",
    });

    const leaderboard = runs
      .flatMap((run) => run.leaderboard.map((row) => tagged(run, row)))
      .filter((row) => selectedModel === "all" || row.model === selectedModel)
      .sort((left, right) => compareRows(left, right, sortBy, sortDirection) || left.model.localeCompare(right.model));
    const comparisonRows = leaderboard.map((row) => {
      const cohort = cohorts.get(row.run_id);
      const scored = cohort?.scores.get(JSON.stringify([row.run_id, row.model_id]));
      if (!scored) return row;
      const { rank, overall_score, speed_score, token_efficiency_score } = scored;
      return { ...row, rank, overall_score, speed_score, token_efficiency_score,
        cohort_id: cohort.id, comparison_session: cohort.session };
    }).sort((left, right) => compareRows(left, right, sortBy, sortDirection) || left.model.localeCompare(right.model));
    const efficiency = buildEfficiencyCohorts(comparisonRows, runs.map((run) => run.id));

    const profilePositions = new Map(dataset.profile_order.map((profile, index) => [profile, index]));
    const outcomePositions = new Map(["passed", "below_threshold", "timeout", "error", "missing_score", "integrity_excluded"]
      .map((outcome, index) => [outcome, index]));
    const rankedTasks = runs.flatMap((run) => run.tasks.map((task) => ({
      ...tagged(run, task),
      ...(history && run.integrity.disqualified_models.includes(task.model) ? { state: "integrity_excluded" } : {}),
    }))).filter((task) => selectedModel === "all" || task.model === selectedModel);
    const tasks = rankedTasks.filter((task) => {
      if (!query) return true;
      return [task.model, task.case_id, task.case_title, task.case_title_en, task.category]
        .filter((value) => typeof value === "string")
        .some((value) => value.toLocaleLowerCase().includes(query));
    }).sort((left, right) =>
        profilePositions.get(left.profile) - profilePositions.get(right.profile)
        || outcomePositions.get(left.state) - outcomePositions.get(right.state)
        || compareRows(left, right, "score", "desc")
        || left.model.localeCompare(right.model));

    const exclusions = runs
      .flatMap((run) => (run.exclusions || []).map((exclusion) => ({
        ...clone(exclusion), model: modelLabel(run, exclusion.model), run_id: run.id, profile: run.profile,
        thinking_mode: run.thinking_control.requested,
        sandbox_backend: run.sandbox.backend,
        sandbox_enforced: run.sandbox.enforced,
      })))
      .filter((exclusion) => selectedModel === "all" || exclusion.model === selectedModel)
      .filter((exclusion) => !query || [exclusion.model, exclusion.case_id, exclusion.reason]
        .filter((value) => typeof value === "string")
        .some((value) => value.toLocaleLowerCase().includes(query)));

    let funnel = selectedRuns ? buildFunnel(runs.filter(run=>!run.session_id), dataset.profile_order) : dataset.funnel.filter((stage) => selectedProfile === "all" || stage.profile === selectedProfile);
    if (selectedModel !== "all") {
      funnel = funnel.map((stage) => ({
        ...clone(stage),
        participants: stage.participants.filter((model) => model === selectedModel),
        new_participants: stage.new_participants.filter((model) => model === selectedModel),
        continued_to_next: stage.continued_to_next.filter((model) => model === selectedModel),
        not_run_in_next: stage.not_run_in_next.filter((model) => model === selectedModel),
      }));
    } else {
      funnel = clone(funnel);
    }

    const visibleModels = selectedModel === "all" ? collectModels(runs) : availableModels.includes(selectedModel) ? [selectedModel] : [];
    const bestScore = leaderboard.reduce(
      (best, row) => (typeof row.overall_score === "number" && (best === null || row.overall_score > best) ? row.overall_score : best),
      null
    );
    const disqualifiedModels = new Set();
    runs.forEach((run) => {
      run.integrity.disqualified_models
        .map((model) => modelLabel(run, model))
        .filter((model) => selectedModel === "all" || model === selectedModel)
        .forEach((model) => disqualifiedModels.add(model));
    });
    const summary = {
      runCount: runs.length,
      modelCount: visibleModels.length,
      taskCount: tasks.length,
      historyLeader: history ? historyLeader(tasks) : null,
      bestScore: runs.some((run) => run.session_id) && runs.length > 1 ? null : bestScore,
      passedCount: tasks.filter((task) => task.state === "passed").length,
      belowThresholdCount: tasks.filter((task) => task.state === "below_threshold").length,
      anomalousCount: tasks.filter((task) => ["timeout", "error", "missing_score", "integrity_excluded"].includes(task.state)).length,
      disqualifiedCount: disqualifiedModels.size,
      unverifiedThinkingCount: runs.filter(
        (run) => !run.thinking_control || run.thinking_control.status !== "passed"
      ).length,
    };

    return {
      questionnaire: runs.flatMap((run) => (run.questionnaire || [])
        .filter((row) => selectedModel === "all" || row.model === selectedModel || modelLabel(run, row.model) === selectedModel)
        .map((row) => ({...clone(row), model: modelLabel(run, row.model), model_id: row.model, run_id: run.id}))),
      preliminary: runs.flatMap((run) => (run.preliminary || []).map((row) => {
        const cohort = cohorts.get(run.id);
        return { ...tagged(run, row), cohort_id: cohort?.id, comparison_session: cohort?.session };
      })).filter((row) => selectedModel === "all" || row.model === selectedModel),
      profiles: [...dataset.profile_order],
      runs: clone(runs),
      leaderboard,
      history,
      comparisonRows,
      efficiency,
      funnel,
      tasks,
      taskResults: history ? historyResults(tasks) : tasks,
      exclusions,
      availableModels,
      summary,
      filters: { profile: selectedProfile, model: selectedModel, query, sortBy, sortDirection },
    };
  }

  return {
    SCHEMA_VERSION,
    PROVIDER_LABELS,
    buildEfficiencyCohorts,
    buildFunnel,
    scoreSummary,
    buildLogDomain,
    groupRows,
    sessionOutcomeGroups,
    createDashboardView,
    mergeDashboardData,
    validateDashboardData,
  };
});
