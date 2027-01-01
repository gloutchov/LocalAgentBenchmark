(function () {
  "use strict";

  const Core = window.LocalAgentDashboardCore;
  const I18n = window.LocalAgentDashboardI18n;
  const UI = window.LocalAgentDashboardUI;
  const Csv = window.LocalAgentDashboardCsv;
  const Tournament = window.LocalAgentTournament;
  const TournamentUI = window.LocalAgentTournamentUI;
  const Preliminary = window.LocalAgentDashboardPreliminary;
  const MAX_FILE_BYTES = 32 * 1024 * 1024;
  const LANGUAGE_KEY = "localagent-dashboard-language";
  const THEME_KEY = "localagent-dashboard-theme";

  const state = {
    dataset: null,
    meta: window.LOCALAGENT_DASHBOARD_META || { source: "snapshot", run_count: 0, skipped_runs: 0 },
    filters: {
      profile: "all",
      model: "all",
      query: "",
      sortBy: "overall_score",
      sortDirection: "desc",
    },
    languagePreference: "auto",
    themePreference: "auto",
    status: { key: "", values: {} },
    view: null,
    viewType: null,
    sandbox: null,
    selectedSession: null,
    scopeKind: "all",
    scopeSelected: null,
  };

  function storageGet(key, fallback) {
    try {
      return window.localStorage.getItem(key) || fallback;
    } catch (_error) {
      return fallback;
    }
  }

  function storageSet(key, value) {
    try {
      window.localStorage.setItem(key, value);
    } catch (_error) {
      return;
    }
  }

  function systemLanguage() {
    return String(window.navigator.language || "en").toLocaleLowerCase().startsWith("it") ? "it" : "en";
  }

  function resolvedLanguage() {
    return state.languagePreference === "auto" ? systemLanguage() : state.languagePreference;
  }

  function resolvedTheme() {
    if (state.themePreference !== "auto") return state.themePreference;
    return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
  }

  function applyPreferences() {
    I18n.setLanguage(resolvedLanguage());
    document.documentElement.dataset.theme = resolvedTheme();
    document.documentElement.dataset.themePreference = state.themePreference;
    document.getElementById("language").value = state.languagePreference;
    document.getElementById("theme").value = state.themePreference;
  }

  function option(value, label) {
    const node = document.createElement("option");
    node.value = value;
    node.textContent = label;
    return node;
  }

  function populateFilters() {
    const profile = document.getElementById("profile-filter");
    profile.replaceChildren(
      option("all", I18n.translate("all_profiles")),
      ...state.dataset.profile_order.map((name) => option(name, name))
    );
    profile.value = state.filters.profile;

    const profileView = Core.createDashboardView(state.dataset, {
      runIds: selectedRuns().map(r=>r.id),
      profile: state.filters.profile,
      model: "all",
    });
    if (state.filters.model !== "all" && !profileView.availableModels.includes(state.filters.model)) {
      state.filters.model = "all";
    }
    const model = document.getElementById("model-filter");
    model.replaceChildren(
      option("all", I18n.translate("all_models")),
      ...profileView.availableModels.map((name) => option(name, name))
    );
    model.value = state.filters.model;
  }

  function renderStatus() {
    const node = document.getElementById("status");
    node.classList.toggle("status-error", state.status.key === "import_error" || state.status.key === "startup_error");
    const main = state.status.key ? I18n.translate(state.status.key, state.status.values) : "";
    const suffix = state.status.suffixKey
      ? I18n.translate(state.status.suffixKey, state.status.suffixValues)
      : "";
    node.textContent = main + suffix;
  }

  function sessionOptions() {
    const choices = new Map();
    const sorted = [...state.dataset.runs].sort((a,b)=>String(b.finished_at).localeCompare(String(a.finished_at)));
    for (const run of sorted) {
      const value=Tournament.scopeKey(run,"session");
      if(!choices.has(value))choices.set(value,value.slice(value.indexOf(":")+1));
    }
    return choices;
  }
  function selectedRuns() {
    const runs=Tournament.filteredRuns(state.dataset,state.sandbox||"all","all","all","",state.viewType==="session"?state.selectedSession||"all":"all");
    return state.viewType==="session"?runs:Tournament.selectScope(runs,state.scopeKind,state.scopeSelected);
  }
  function scopeItems() {
    const items=new Map();
    for (const run of [...state.dataset.runs].sort((a,b)=>String(b.finished_at).localeCompare(String(a.finished_at)))) {
      const key=Tournament.scopeKey(run,state.scopeKind);
      if(!items.has(key))items.set(key,[]);
      items.get(key).push(run);
    }
    return items;
  }
  function profileName(profile) {return profile==="custom"?I18n.translate("session_custom_heading"):profile;}
  function setupScope() {
    const panel=document.getElementById("history-scope-panel");panel.hidden=state.viewType==="session";
    if(panel.hidden)return;
    const scope=document.getElementById("history-scope-kind");
    scope.replaceChildren(...[["all","scope_all"],["day","scope_days"],["session","scope_sessions"]].map(([value,label])=>option(value,I18n.translate(label))));scope.value=state.scopeKind;
    const count=Tournament.selectScope(state.dataset.runs,state.scopeKind,state.scopeSelected).length;
    document.getElementById("history-scope-summary").textContent=I18n.translate("scope_summary",{scope:I18n.translate({all:"scope_all",day:"scope_days",session:"scope_sessions"}[state.scopeKind]),count,total:state.dataset.runs.length});
    const choices=document.getElementById("history-scope-choices");choices.hidden=state.scopeKind==="all";
    const list=document.getElementById("history-scope-list");const active=document.activeElement?.dataset.scopeKey;
    list.replaceChildren();if(choices.hidden)return;
    for(const [key,runs] of scopeItems()){
      const l=document.createElement("label"), b=document.createElement("input");b.type="checkbox";b.dataset.scopeKey=key;b.checked=state.scopeSelected===null||state.scopeSelected.has(key);
      const providers=[...new Set(runs.map(r=>Core.PROVIDER_LABELS[r.provider]||I18n.translate("unknown")))].join(", ");
      const days=[...new Set(runs.map(r=>Tournament.scopeKey(r,"day")))].sort();
      const name=state.scopeKind==="day"?(key==="unknown-day"?I18n.translate("unknown"):key):`${key.slice(key.indexOf(":")+1)} · ${days.join(", ")}`;
      const text=document.createElement("span");text.textContent=`${name} · ${providers} · ${runs.length} ${I18n.translate("runs")}`;
      l.append(b,text);list.append(l);
      b.addEventListener("change",()=>{if(state.scopeSelected===null)state.scopeSelected=new Set(scopeItems().keys());if(b.checked)state.scopeSelected.add(key);else state.scopeSelected.delete(key);state.filters.model="all";render();});
      if(active===key)b.focus({preventScroll:true});
    }
  }
  function setupViews() {
    const choices=sessionOptions();
    if(!state.selectedSession||!choices.has(state.selectedSession))state.selectedSession=choices.keys().next().value||null;
    if(!state.viewType)state.viewType=state.dataset.runs.length && state.dataset.runs.every(r=>r.profile==="preliminary") ? "preliminary" : state.meta.source==="history"||(!state.meta.session&&choices.size>1)?"history":"session";
    if(!state.sandbox){const types=new Set(state.dataset.runs.map(Tournament.sandboxKind));state.sandbox=types.size===1?[...types][0]:"all";}
    document.querySelectorAll("[data-view]").forEach(b=>b.setAttribute("aria-pressed",String(b.dataset.view===state.viewType)));
    document.querySelectorAll("[data-sandbox]").forEach(b=>b.setAttribute("aria-pressed",String(b.dataset.sandbox===state.sandbox)));
    const select=document.getElementById("session-selector");select.replaceChildren(...[...choices].map(([value,label])=>option(value,label)));select.value=state.selectedSession;
    document.getElementById("session-selector-panel").hidden=state.viewType!=="session";
    const historyProfile=document.getElementById("history-profile");historyProfile.replaceChildren(option("all",I18n.translate("all_profiles")),...state.dataset.profile_order.map(p=>option(p,profileName(p))));historyProfile.value=state.filters.profile;
    document.getElementById("history-selector-panel").hidden=state.viewType!=="history";
    setupScope();
  }

  function render() {
    if (!state.dataset) return;
    applyPreferences();
    UI.applyStaticTranslations();
    setupViews();
    populateFilters();
    document.getElementById("task-search").value = state.filters.query;
    document.getElementById("sort-field").value = state.filters.sortBy;
    const direction = state.filters.sortDirection === "desc" ? "descending" : "ascending";
    const directionButton = document.getElementById("sort-direction");
    directionButton.textContent = `${state.filters.sortDirection === "desc" ? "↓" : "↑"} ${I18n.translate(direction)}`;
    directionButton.setAttribute("aria-label", I18n.translate("sort_direction", { direction: I18n.translate(direction) }));

    const sessions = state.meta.sessions || (state.meta.session ? [state.meta.session] : []);
    const history = state.viewType !== "session";
    const chosen=selectedRuns();
    const runIds=chosen.map(r=>r.id);
    const viewSessions=state.viewType==="session"?sessions.filter(s=>`session:${s.id}`===state.selectedSession&&chosen.length):sessions.filter(s=>chosen.some(r=>r.session_id===s.id));
    const isPreliminary = state.viewType === "preliminary";
    const view = Core.createDashboardView(state.dataset, isPreliminary ? {profile:"preliminary",runIds} : {...state.filters,runIds}, viewSessions, history);
    state.view = view;
    document.getElementById("export-csv").disabled = !view.taskResults.length;
    document.getElementById("export-all-csv").disabled = !state.dataset.runs.length;
    document.getElementById("export-json").disabled = !state.dataset.runs.length;
    document.getElementById("export-site").hidden = state.meta.site_export !== true;
    const siteNote=document.getElementById("export-site-note");
    siteNote.hidden = state.meta.site_export !== true && state.meta.imported_after_start !== true;
    if(state.meta.imported_after_start)siteNote.textContent=I18n.translate("site_import_note");
    document.getElementById("history-chart-note").hidden = !history;
    document.getElementById("history-task-note").hidden = !history;
    UI.renderSource(state.meta, view);
    UI.renderKpis(view);
    UI.renderIntegrity(view);
    UI.renderOverall(view);
    const primary = document.getElementById("primary-view");
    primary.hidden = isPreliminary;
    document.getElementById("advanced-dashboard").hidden = isPreliminary;
    document.getElementById("preliminary-panel").hidden = !isPreliminary;
    if (isPreliminary) Preliminary.renderDedicated(view, Tournament.sandboxKind);
    UI.renderLeaderboard(view);
    UI.renderComparison(view);
    UI.renderEfficiency(view);
    UI.renderFunnel(view);
    UI.renderSession(viewSessions, view, history);
    const primaryRuns=state.viewType==="virtual"?chosen:chosen.filter(r=>state.viewType==="session"||state.filters.profile==="all"||r.profile===state.filters.profile);
    const primaryView=state.viewType==="session"?Core.createDashboardView(state.dataset,{runIds},viewSessions,false):view;
    if (!isPreliminary) TournamentUI.render(state.viewType,primaryRuns,viewSessions,primaryView);
    UI.renderTasks(view, UI.showTaskDialog);
    UI.renderRuns(view);
    renderStatus();
  }

  function setInitialStatus() {
    const source = state.meta.source || "snapshot";
    const skipped = Number(state.meta.skipped_runs) || 0;
    const values = { runs: state.dataset.runs.length };
    const key = ["local", "import", "history"].includes(source) ? `loaded_${source}` : "loaded_snapshot";
    if (skipped) {
      state.status = {
        key,
        values,
        suffixKey: source === "history" ? "skipped_sources" : "skipped_runs",
        suffixValues: { count: skipped },
      };
      return;
    }
    state.status = { key, values };
  }

  async function readDataset(file) {
    if (file.size > MAX_FILE_BYTES) throw new Error(I18n.translate("file_too_large"));
    let payload;
    try {payload=JSON.parse(await file.text());}catch(_error){throw new Error(I18n.translate("invalid_file"));}
    // Recognize a manifest by structure only. Never follow raw paths or display its contents.
    if (payload && typeof payload === "object" && !Array.isArray(payload.runs) && Array.isArray(payload.phases) && payload.settings && payload.dashboard) {
      throw new Error(I18n.translate("guided_manifest_error"));
    }
    try {Core.validateDashboardData(payload);}catch(_error){throw new Error(I18n.translate("invalid_file"));}
    return payload;
  }

  async function importDatasets(files) {
    if (!files.length) return;
    try {
      const imported = await Promise.all([...files].map(readDataset));
      state.dataset = Core.mergeDashboardData([state.dataset, ...imported]);
      const existingSessions = state.meta.sessions || (state.meta.session ? [state.meta.session] : []);
      state.meta = { source: "import", run_count: state.dataset.runs.length, skipped_runs: 0, sessions: existingSessions, imported_after_start: true };
      state.filters.profile = "all";
      state.filters.model = "all";
      state.viewType = "history";
      state.sandbox = null;
      state.scopeKind = "all";state.scopeSelected = null;
      state.status = {
        key: "import_success",
        values: { files: imported.length, runs: state.dataset.runs.length },
      };
    } catch (error) {
      const message = error && typeof error.message === "string" ? error.message.slice(0, 180) : I18n.translate("invalid_file");
      state.status = { key: "import_error", values: { message } };
    }
    document.getElementById("dataset-files").value = "";
    render();
  }

  function downloadCsv(all = false) {
    const sessions = state.meta.sessions || (state.meta.session ? [state.meta.session] : []);
    const csv = all ? Csv.buildAllCsv(state.dataset, sessions) : Csv.buildCsv(state.view);
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = all ? "localagent-all-results.csv" : (state.view.history ? "localagent-history.csv" : "localagent-results.csv");
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function downloadDashboardJson() {
    // Whole validated reduced dataset, independent of filters. No raw session manifest.
    const blob=new Blob([JSON.stringify(state.dataset)],{type:"application/json;charset=utf-8"});
    if(blob.size>MAX_FILE_BYTES){state.status={key:"json_export_too_large",values:{}};renderStatus();return;}
    const url=URL.createObjectURL(blob),link=document.createElement("a");link.href=url;link.download="dashboard-data.json";link.click();window.setTimeout(()=>URL.revokeObjectURL(url),1000);
  }
  function bindEvents() {
    document.getElementById("export-json").addEventListener("click",downloadDashboardJson);
    document.getElementById("export-csv").addEventListener("click", () => downloadCsv(false));
    document.getElementById("export-all-csv").addEventListener("click", () => downloadCsv(true));
    document.querySelectorAll("[data-view]").forEach(b=>b.addEventListener("click",()=>{state.viewType=b.dataset.view;state.filters.profile="all";state.filters.model="all";render();}));
    document.querySelectorAll("[data-sandbox]").forEach(b=>b.addEventListener("click",()=>{state.sandbox=b.dataset.sandbox;state.filters.model="all";render();}));
    document.getElementById("session-selector").addEventListener("change",e=>{state.selectedSession=e.target.value;state.filters.model="all";render();});
    document.getElementById("history-scope-kind").addEventListener("change",e=>{state.scopeKind=e.target.value;state.scopeSelected=null;state.filters.model="all";render();});
    document.getElementById("scope-select-all").addEventListener("click",()=>{state.scopeSelected=null;state.filters.model="all";render();});
    document.getElementById("scope-clear").addEventListener("click",()=>{state.scopeSelected=new Set();state.filters.model="all";render();});
    document.getElementById("history-profile").addEventListener("change",e=>{state.filters.profile=e.target.value;state.filters.model="all";render();});
    document.getElementById("language").addEventListener("change", (event) => {
      state.languagePreference = event.target.value;
      storageSet(LANGUAGE_KEY, state.languagePreference);
      render();
    });
    document.getElementById("theme").addEventListener("change", (event) => {
      state.themePreference = event.target.value;
      storageSet(THEME_KEY, state.themePreference);
      render();
    });
    document.getElementById("profile-filter").addEventListener("change", (event) => {
      state.filters.profile = event.target.value;
      render();
    });
    document.getElementById("model-filter").addEventListener("change", (event) => {
      state.filters.model = event.target.value;
      render();
    });
    document.getElementById("task-search").addEventListener("input", (event) => {
      state.filters.query = event.target.value;
      render();
      document.getElementById("task-search").focus();
    });
    document.getElementById("sort-field").addEventListener("change", (event) => {
      state.filters.sortBy = event.target.value;
      render();
    });
    document.getElementById("sort-direction").addEventListener("click", () => {
      state.filters.sortDirection = state.filters.sortDirection === "desc" ? "asc" : "desc";
      render();
    });
    document.getElementById("reset-filters").addEventListener("click", () => {
      state.filters = {
        profile: "all",
        model: "all",
        query: "",
        sortBy: "overall_score",
        sortDirection: "desc",
      };
      render();
    });
    document.getElementById("dataset-files").addEventListener("change", (event) => importDatasets(event.target.files));
    document.getElementById("dialog-close").addEventListener("click", () => document.getElementById("task-dialog").close());
    document.getElementById("task-dialog").addEventListener("click", (event) => {
      if (event.target === event.currentTarget) event.currentTarget.close();
    });
    window.matchMedia("(prefers-color-scheme: dark)").addEventListener("change", () => {
      if (state.themePreference === "auto") render();
    });
  }

  function start() {
    try {
      I18n.validateDictionaries();
      state.languagePreference = ["auto", "it", "en"].includes(storageGet(LANGUAGE_KEY, "auto"))
        ? storageGet(LANGUAGE_KEY, "auto")
        : "auto";
      state.themePreference = ["auto", "light", "dark"].includes(storageGet(THEME_KEY, "auto"))
        ? storageGet(THEME_KEY, "auto")
        : "auto";
      Core.validateDashboardData(window.LOCALAGENT_DASHBOARD_DATA);
      state.dataset = window.LOCALAGENT_DASHBOARD_DATA;
      bindEvents();
      applyPreferences();
      setInitialStatus();
      render();
    } catch (error) {
      state.languagePreference = "auto";
      applyPreferences();
      UI.applyStaticTranslations();
      const message = error && typeof error.message === "string" ? error.message.slice(0, 180) : "Unknown error";
      state.status = { key: "startup_error", values: { message } };
      renderStatus();
    }
  }

  document.addEventListener("DOMContentLoaded", start);
})();
