(function(root){
  "use strict";
  const T=root.LocalAgentTournament, Core=root.LocalAgentDashboardCore, I18n=root.LocalAgentDashboardI18n;
  const t=(k,v)=>I18n.translate(k,v);
  const el=(tag,cls,text)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(text!==undefined&&text!==null)n.textContent=String(text);return n;};
  const fmt=(n,d=1)=>Number.isFinite(n)?new Intl.NumberFormat(I18n.getLanguage()==="it"?"it-IT":"en-US",{maximumFractionDigits:d}).format(n):"—";
  const provider=(id)=>Core.PROVIDER_LABELS[id]||t("unknown");
  const modeName=(m)=>m==="off"?t("overall_instant"):m==="unknown"?t("overall_unknown"):`Thinking (${m})`;
  const date=(v)=>{if(!v)return"—";const d=new Date(v);return Number.isNaN(d.getTime())?"—":new Intl.DateTimeFormat(I18n.getLanguage(),{dateStyle:"short",timeStyle:"short"}).format(d);};
  const stateLabel=(v)=>t({measured:"vt_measured",excluded:"status_excluded",not_measured:"vt_missing",timeout:"status_timeout",error:"status_error",incomplete:"vt_incomplete",unverified:"vt_unverified",advance:"vt_advance",not_promoted:"vt_not_promoted"}[v]||"unknown");
  let historyGroup="all", virtualGroup="all", historyOrder="name";
  const collapsed=new Set();
  function score(n,tone){return el("span",`result-score ${Number.isFinite(n)?tone||"result-neutral":"result-blank"}`,fmt(n));}
  function relative(n,values){const valid=values.filter(Number.isFinite);if(!Number.isFinite(n)||valid.length<2)return "result-neutral";const lo=Math.min(...valid),hi=Math.max(...valid);return lo===hi?"result-neutral":n===hi?"result-high":n===lo?"result-low":"result-mid";}
  function title(container,heading,detail){container.append(el("h2","view-heading",t(heading)));if(detail)container.append(el("p","view-explainer",t(detail)));}
  function table(headers){const wrap=el("div","table-scroll matrix-scroll");wrap.tabIndex=0;wrap.setAttribute("role","region");wrap.setAttribute("aria-label",t("matrix_title"));const tbl=el("table","data-table matrix");const tr=el("tr");for(const h of headers){const th=el("th","",h);th.scope="col";tr.append(th);}const head=el("thead");head.append(tr);const body=el("tbody");tbl.append(head,body);wrap.append(tbl);return {wrap,body};}
  function field(row,value){const td=el("td");if(value instanceof Node)td.append(value);else td.textContent=value??"—";row.append(td);return td;}
  function choose(container,label,items,current,onChange){const l=el("label","cohort-selector");l.append(el("span","",t(label)));const s=el("select");items.forEach(item=>{const o=el("option","",item.label);o.value=item.id;s.append(o);});s.value=current;s.addEventListener("change",()=>onChange(s.value));l.append(s);container.append(l);}
  function modelLabel(o){const name=el("div","configuration-name");name.append(el("strong","",o.model),el("small","",provider(o.provider)));return name;}
  function modeCells(modes, get){const stack=el("div","mode-stack");for(const m of [...modes].sort((a,b)=>a.mode==="off"?-1:b.mode==="off"?1:a.mode.localeCompare(b.mode))){const pair=el("span","mode-line");pair.append(el("span","mode-label",m.mode==="off"?"I":m.mode==="unknown"?"?":`T:${m.mode}`));pair.title=modeName(m.mode);const v=get(m);if(v instanceof Node)pair.append(v);else pair.append(el("span","",v));stack.append(pair);}if(!modes.some(m=>m.mode==="off"))stack.prepend(el("span","mode-line muted","I —"));if(!modes.some(m=>m.mode!=="off"&&m.mode!=="unknown"))stack.append(el("span","mode-line muted","T —"));return stack;}
  function sessionView(container,runs,sessions,view){
    title(container,"view_session","session_explainer");
    if(!runs.length){container.append(el("p","empty-state",t("no_results_view")));return;}
    const ids=new Set(runs.map(r=>r.id));
    const rows=view.comparisonRows.filter(r=>ids.has(r.run_id));
    const columns=el("div","tournament-columns");
    for(const stage of ["smoke","standard","full"]){
      const box=el("section","stage-panel");box.append(el("h3","", stage[0].toUpperCase()+stage.slice(1)));
      const stageRuns=runs.filter(r=>r.profile===stage);
      const stageRows=stageRuns.flatMap(run=>(run.selectedModels||T.participants(run)).map(model=>{
        const ob=T.observation(run,model); const ranked=rows.find(r=>r.run_id===run.id&&r.model_id===model);
        return {...ob,ranked};
      }));
      box.append(el("p","muted",t("stage_config_count",{count:stageRows.length})));
      const entries=new Set(stageRows.map(o=>T.key(o.provider,o.model)));
      if(!stageRows.length)box.append(el("p","empty-state",t("stage_not_available")));
      const display=new Map();
      for(const row of stageRows){const k=T.key(row.provider,row.model,row.identity||row.run.id,row.run.comparison?.scope||row.run.id,row.run.comparison?.stage||row.run.id);if(!display.has(k))display.set(k,[]);display.get(k).push(row);}
      const ordered=[...display.values()].sort((a,b)=>String(a[0].ranked?.cohort_id||a[0].run.id).localeCompare(String(b[0].ranked?.cohort_id||b[0].run.id))||((a[0].ranked?.rank??Infinity)-(b[0].ranked?.rank??Infinity)));
      for(const group of ordered){
        const entry=el("div","stage-row");entry.append(modelLabel(group[0]));
        const cells=el("div","mode-stack");for(const row of group){const a=el("div","mode-line");a.append(el("span","mode-label",modeName(row.mode)),score(row.excluded?null:row.ranked?.overall_score));cells.append(a);if(row.state!=="measured")cells.append(el("small","result-status",stateLabel(row.state)));}
        entry.append(cells);const next=["standard","full"][ ["smoke","standard","full"].indexOf(stage) ];
        if(next){const nextObserved=runs.some(r=>r.profile===next&&r.provider===group[0].provider&&T.participants(r).includes(group[0].model));entry.append(el("small",nextObserved?"result-status status-positive":"muted",t(nextObserved?"stage_observed_next":"stage_not_run_next")));}
        if(group.length>1)entry.append(el("small","muted",t("stage_individual_scores")));
        box.append(entry);
      }
      for(const session of sessions) for(const phase of session.phases||[]) if(phase.profile===stage&&!entries.has(T.key(phase.provider,phase.model))){
        const entry=el("div","stage-row");entry.append(modelLabel(phase),el("span","result-status",t(`session_${phase.status}`)),el("small","muted",phase.reason||t("stage_no_run")));box.append(entry);
      }
      columns.append(box);
    }
    container.append(columns);
    const finalRows=rows.filter(r=>r.profile==="full");
    if(finalRows.length){
      container.append(el("h3","view-heading",t("finalists_title")),el("p","view-explainer",t("finalists_note")));
      // Do not rank incompatible cohorts by a score calibrated against different peers.
      const groups=new Map();for(const r of finalRows){const k=r.cohort_id||r.run_id;if(!groups.has(k))groups.set(k,[]);groups.get(k).push(r);}
      for(const group of groups.values()){
        const {wrap,body}=table([t("model"),t("overall_thinking"),t("sort_overall"),t("sort_quality"),t("sort_duration"),t("passed")]);
        for(const row of group){const tr=el("tr");field(tr,`${row.model} · ${row.run_id}`);field(tr,modeName(row.thinking_mode));field(tr,score(row.overall_score));field(tr,score(row.quality_score));field(tr,`${fmt(row.median_duration_seconds)} s`);field(tr,`${fmt(row.successful_tasks,0)}/${fmt(row.total_tasks,0)}`);body.append(tr);}container.append(wrap);
      }
    }
    const other=runs.filter(r=>!["smoke","standard","full"].includes(r.profile));if(other.length)container.append(el("p","view-explainer",t("independent_profiles",{count:other.length})));
  }
  function profileName(profile){return profile==="custom"?t("session_custom_heading"):profile;}
  function cohortPanel(container,label,open){const panel=el("details","cohort-panel");panel.open=open;panel.append(el("summary","cohort-summary",label));const content=el("div","cohort-body");panel.append(content);container.append(panel);return content;}
  function historyView(container,runs){
    title(container,"view_history","history_matrix_note");const groups=T.matrix(runs).sort((a,b)=>Number(b.known)-Number(a.known)||b.runCount-a.runCount||String(b.to).localeCompare(String(a.to)));
    if(!groups.length){container.append(el("p","empty-state",t("no_results_view")));return;}
    if(historyGroup!=="all"&&!groups.some(g=>g.id===historyGroup))historyGroup="all";
    const groupLabel=g=>`${profileName(g.profile)} · ${date(g.from)} – ${date(g.to)} · ${g.runCount} ${t("runs")} · ${g.known?t("cohort_recorded"):t("cohort_legacy")}`;
    const items=[{id:"all",label:t("all_cohorts",{count:groups.length})},...groups.map(g=>({id:g.id,label:groupLabel(g)}))];
    choose(container,"choose_cohort",items,historyGroup,v=>{historyGroup=v;container.replaceChildren();historyView(container,runs);});
    const shown=historyGroup==="all"?groups:groups.filter(g=>g.id===historyGroup);
    container.append(el("p","view-explainer",t("history_scope_note",{count:runs.length,groups:groups.length})));
    container.append(el("p","matrix-legend",t("matrix_legend")));
    const modes=[...new Set(shown.flatMap(g=>g.families.flatMap(f=>f.providers.flatMap(p=>p.modes.map(m=>m.mode)))))].sort();
    const orders=[{id:"name",label:t("order_name")},...modes.filter(m=>m!=="unknown").flatMap(m=>[
      {id:`quality:${m}`,label:`${t("matrix_mean")} · ${modeName(m)}`}, {id:`time:${m}`,label:`${t("matrix_time")} · ${modeName(m)}`}])];
    if(!orders.some(o=>o.id===historyOrder))historyOrder="name";
    choose(container,"history_order",orders,historyOrder,v=>{historyOrder=v;container.replaceChildren();historyView(container,runs);});
    for(const [index,group] of shown.entries()){
      const target=shown.length>1?cohortPanel(container,groupLabel(group),group.known||index===0):container;
      if(!group.known)target.append(el("p","result-status",t("unknown_cohort_note")));
      renderHistoryGroup(target,group);
    }
  }
  function renderHistoryGroup(container,group){
    const groupModes=group.families.flatMap(f=>f.providers.flatMap(p=>p.modes));
    const [metric,selectedMode]=historyOrder.split(":");
    const providerValue=p=>p.modes.find(m=>m.mode===selectedMode)?.[metric==="time"?"time":"mean"];
    const familyValue=f=>{const values=f.providers.map(providerValue).filter(Number.isFinite);return values.length?(metric==="time"?Math.min(...values):Math.max(...values)):null;};
    const orderValue=(a,b)=>a===null||a===undefined?b===null||b===undefined?0:1:b===null||b===undefined?-1:metric==="time"?a-b:b-a;
    const families=[...group.families].sort((a,b)=>(historyOrder==="name"?0:orderValue(familyValue(a),familyValue(b)))||a.model.localeCompare(b.model));
    const comparisonValues=(mode,mapper)=>groupModes.filter(m=>m.mode===mode).map(mapper);
    const titles=new Map();for(const family of group.families)for(const p of family.providers)for(const o of p.entries)for(const row of o.tasks)titles.set(row.case_id,I18n.getLanguage()==="it"?row.case_title:row.case_title_en);
    const {wrap,body}=table([t("matrix_model"),...group.caseIds.map(c=>titles.get(c)||c),t("matrix_mean"),t("matrix_range"),t("matrix_time"),t("matrix_attempts")]);
    for(const family of families){
      const familyId=T.key(group.id,family.model);const tr=el("tr","family-heading");const button=el("button","family-toggle",family.model);button.type="button";const open=!collapsed.has(familyId);button.setAttribute("aria-expanded",String(open));let td=field(tr,button);td.colSpan=group.caseIds.length+5;
      const suffix=el("span","muted",` · ${family.providers.length} ${t("matrix_configurations")}`);td.append(suffix);body.append(tr);
      const child=[];
      for(const p of [...family.providers].sort((a,b)=>(historyOrder==="name"?0:orderValue(providerValue(a),providerValue(b)))||String(a.provider).localeCompare(String(b.provider)))){
        const line=el("tr","provider-row");line.hidden=!open;child.push(line);
        const name=el("div","configuration-name");name.append(el("strong","",provider(p.provider)));
        if(family.model!==p.model)name.append(el("small","",p.model));
        if(!p.verified)name.append(el("small","result-status",t("identity_unverified")));
        if(family.providers.filter(q=>q.provider===p.provider&&q.model===p.model).length>1&&p.identity)name.append(el("small","muted",p.identity.slice(0,8)));
        const details=el("details","trend-disclosure");details.append(el("summary","",t("trend_title")),el("small","muted",p.identity?`${p.verified?t("identity_recorded"):t("identity_unverified")} · ${p.identity.slice(0,8)}`:t("identity_unverified")));
        for(const m of p.modes){
          const series=p.entries.filter(o=>o.mode===m.mode&&o.scores.length).sort((a,b)=>String(a.run.finished_at).localeCompare(String(b.run.finished_at)));
          details.append(el("p","",modeName(m.mode)));
          if(series.length<2)details.append(el("p","muted",t("trend_not_enough")));
          else if(group.known&&p.verified){const chart=makeTrend(series);details.append(chart);}
          const ul=el("ul","trend-list");series.forEach(o=>ul.append(el("li","",`${date(o.run.finished_at)} · ${fmt(T.summarize([o]).mean)} · ${o.run.id}`)));details.append(ul);
        }name.append(details);field(line,name);
        for(const caseId of group.caseIds)field(line,modeCells(p.modes,m=>score(m.byCase.get(caseId),group.known?relative(m.byCase.get(caseId),comparisonValues(m.mode,x=>x.byCase.get(caseId))):"result-neutral")));
        field(line,modeCells(p.modes,m=>score(m.mean,group.known?relative(m.mean,comparisonValues(m.mode,x=>x.mean)):"result-neutral")));
        field(line,modeCells(p.modes,m=>m.count?`${fmt(m.min)} – ${fmt(m.max)}`:"—"));
        field(line,modeCells(p.modes,m=>Number.isFinite(m.time)?`${fmt(m.time)} s`:"—"));
        field(line,modeCells(p.modes,m=>`${m.passed}/${m.attempts} · ${m.runCount} ${t("runs")}${m.excluded?` · ${m.excluded} ${t("status_excluded")}`:""}${m.timeouts?` · ${m.timeouts} ${t("outcome_timeout")}`:""}${m.errors?` · ${m.errors} ${t("outcome_error")}`:""}${m.missing?` · ${m.missing} ${t("outcome_missing")}`:""}`));body.append(line);
      }
      button.addEventListener("click",()=>{const was=button.getAttribute("aria-expanded")==="true";button.setAttribute("aria-expanded",String(!was));if(was)collapsed.add(familyId);else collapsed.delete(familyId);child.forEach(r=>r.hidden=was);});
    }container.append(wrap);
  }
  function makeTrend(series){
    const ns="http://www.w3.org/2000/svg";const svg=document.createElementNS(ns,"svg");svg.setAttribute("viewBox","0 0 220 70");svg.setAttribute("class","mini-trend");svg.setAttribute("aria-label",t("trend_scale"));svg.setAttribute("role","img");
    const line=document.createElementNS(ns,"polyline");line.setAttribute("points",series.map((o,i)=>`${8+i*204/(series.length-1)},${64-T.summarize([o]).mean*.56}`).join(" "));line.setAttribute("fill","none");line.setAttribute("stroke","currentColor");line.setAttribute("stroke-width","2");svg.append(line);return svg;
  }
  function virtualView(container,runs){
    title(container,"view_virtual","virtual_note");const groups=T.virtualTournaments(runs).sort((a,b)=>b.runs-a.runs||String(b.to).localeCompare(String(a.to)));
    const unverified=runs.filter(r=>["smoke","standard","full"].includes(r.profile)&&!r.comparison).length;
    const independent=runs.filter(r=>!["smoke","standard","full"].includes(r.profile)).length;
    if(unverified)container.append(el("p","result-status",t("virtual_legacy",{count:unverified})));
    if(independent)container.append(el("p","view-explainer",t("virtual_independent",{count:independent})));
    if(!groups.length){container.append(el("p","empty-state",t("virtual_no_cohort")));return;}
    if(virtualGroup!=="all"&&!groups.some(g=>g.id===virtualGroup))virtualGroup="all";
    const label=g=>`${modeName(g.mode)} · ${date(g.from)} – ${date(g.to)} · ${g.runs} ${t("runs")} · ${g.campaign.slice(0,8)}`;
    choose(container,"choose_cohort",[{id:"all",label:t("all_cohorts",{count:groups.length})},...groups.map(g=>({id:g.id,label:label(g)}))],virtualGroup,v=>{virtualGroup=v;container.replaceChildren();virtualView(container,runs);});
    const shown=virtualGroup==="all"?groups:groups.filter(g=>g.id===virtualGroup);
    container.append(el("p","view-explainer",t("virtual_scope_note",{count:runs.length,groups:groups.length})));
    for(const [index,group] of shown.entries())renderVirtualGroup(shown.length>1?cohortPanel(container,label(group),index===0):container,group);
  }
  function renderVirtualGroup(container,selected){
    container.append(el("p","view-explainer",t("virtual_short",{seeds:selected.seedCount})));const method=el("details","virtual-method");method.append(el("summary","",t("virtual_method")),el("p","view-explainer",t("virtual_criteria",{seeds:selected.seedCount})));container.append(method);
    const pending=selected.stages.flatMap(stage=>(stage.missing||[]).map(row=>({...row, profile:stage.profile})));if(pending.length){const box=el("section","next-tests");box.append(el("strong","",t("next_tests_title")));const list=el("ul");for(const row of pending)list.append(el("li","",`${row.model} · ${provider(row.provider)} · ${row.profile}`));box.append(list);container.append(box);}
    const grid=el("div","tournament-columns");for(const stage of selected.stages){const box=el("section","stage-panel");box.append(el("h3","",stage.profile[0].toUpperCase()+stage.profile.slice(1)));
      if(stage.provisional)box.append(el("small","result-status",t("stage_provisional")));
      if(stage.ambiguous){box.append(el("p","result-status",t("virtual_ambiguous",{count:stage.variantCount})));grid.append(box);continue;}
      for(const row of stage.rows){const e=el("div","stage-row");e.append(modelLabel(row),score(row.overall,relative(row.overall,stage.rows.map(r=>r.overall))),el("small",`result-status ${row.advance==="advance"||row.state==="measured"&&!row.advance?"status-positive":""}`,row.advance==="advance"&&stage.provisional?t("advance_provisional"):row.advance==="not_promoted"&&stage.provisional?t("not_advance_provisional"):stateLabel(row.advance||row.state)));
        if(row.overall!==null)e.append(el("small","muted",`${t("sort_quality")}: ${fmt(row.quality)} · ${t("sort_completion")}: ${fmt(row.completion)}% · ${fmt(row.time)} s · ${row.attempts} ${t("tasks")}`));
        if(!row.verified)e.append(el("small","result-status",t("identity_unverified")));box.append(e);}
      for(const miss of stage.missing){const e=el("div","stage-row pending-stage");e.append(modelLabel(miss),el("small","result-status",t("virtual_next_test",{profile:stage.profile})));box.append(e);}
      if(!stage.rows.length&&!stage.missing.length)box.append(el("p","empty-state",t("stage_not_available")));grid.append(box);}
    container.append(grid,el("p","view-explainer",t(selected.provisional?"virtual_provisional":"virtual_observed_only")));
  }
  function render(viewType,runs,sessions,view){const container=document.getElementById("primary-view");container.replaceChildren();if(viewType==="session")sessionView(container,runs,sessions,view);else if(viewType==="history")historyView(container,runs);else virtualView(container,runs);}
  root.LocalAgentTournamentUI={render};
})(typeof globalThis!=="undefined"?globalThis:this);
