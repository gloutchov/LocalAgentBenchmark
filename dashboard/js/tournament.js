(function (root, factory) {
  "use strict";
  const api = factory();
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  if (root) root.LocalAgentTournament = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";
  const PROFILES = ["smoke", "standard", "full"];
  const key = (...parts) => JSON.stringify(parts);
  const mean = (a) => a.length ? a.reduce((x, y) => x + y, 0) / a.length : null;
  const median = (a) => {
    const sorted = a.filter(Number.isFinite).sort((x, y) => x - y);
    if (!sorted.length) return null;
    const i = Math.floor(sorted.length / 2);
    return sorted.length % 2 ? sorted[i] : (sorted[i-1] + sorted[i]) / 2;
  };
  const round = (x) => Math.round(x*100)/100;
  function bucket(rows, get) {
    const out = new Map();
    for (const row of rows) {
      const k = get(row);
      if (!out.has(k)) out.set(k, []);
      out.get(k).push(row);
    }
    return out;
  }
  function sandboxKind(run) {
    const s = run.sandbox || {};
    const isolated = s.filesystem_isolation === true && s.process_isolation === true && s.network_isolation === true;
    if (s.enforced === true && isolated) return "active";
    if (s.enforced === false && s.filesystem_isolation === false && s.process_isolation === false && s.network_isolation === false && s.backend === "audit-only") return "inactive";
    return "unknown";
  }
  function mode(run) {
    const t = run.thinking_control;
    return t && ["passed", "partial"].includes(t.status) && t.requested && t.requested !== "unknown" ? t.requested : "unknown";
  }
  function modelInfo(run, model) {
    const m = run.comparison?.models.find((e) => e.model === model);
    return {model, provider: run.provider || null, identity: m?.identity || null, verified: m?.verified === true, weights:m?.weights||null};
  }
  function participants(run) {
    return [...new Set([...run.participants, ...run.tasks.map(t=>t.model), ...run.integrity.disqualified_models])];
  }
  function filteredRuns(dataset, sandbox, profile, model, query, session = "all") {
    return dataset.runs.filter(run => (sandbox === "all" || sandboxKind(run) === sandbox)
      && (profile === "all" || run.profile === profile)
      && (session === "all" || scopeKey(run,"session")===session)
      && (!query || participants(run).some(m=>m.toLocaleLowerCase().includes(query)) || run.tasks.some(t=>[t.case_id,t.case_title,t.case_title_en,t.category].some(x=>String(x).toLocaleLowerCase().includes(query)))))
      .map(run => ({...run, selectedModels: participants(run).filter(m=>model === "all" || key(run.provider || null,m)===model)}));
  }
  function scopeKey(run, by) {
    if (by === "session") {
      if(run.session_id)return `session:${run.session_id}`;
      const legacy=/^(guided-[0-9]{8}(?:-[0-9]{6}-[0-9a-f]{6})?)--/.exec(run.id);
      return legacy?`session:${legacy[1]}`:`run:${run.id}`;
    }
    if (by === "day") {
      const value = run.finished_at || run.started_at;
      const d = value ? new Date(value) : null;
      if (!d || Number.isNaN(d.getTime())) return "unknown-day";
      return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`;
    }
    return "all";
  }
  function selectScope(runs, by, selected) {
    if (by === "all" || selected === null) return runs;
    return runs.filter(r=>selected.has(scopeKey(r,by)));
  }
  function observation(run, model) {
    const tasks = run.tasks.filter(t => t.model === model);
    const excluded = run.integrity.disqualified_models.includes(model) || tasks.some(t=>t.integrity_valid === false || t.state === "integrity_excluded");
    const rows = excluded ? [] : tasks.filter(t => Number.isFinite(t.score) && Number.isFinite(t.max_score) && t.max_score > 0);
    const scores = rows.map(t=>100*t.score/t.max_score);
    const durations = tasks.filter(t=>t.state === "passed" && !excluded).map(t=>t.duration_seconds).filter(Number.isFinite);
    return {...modelInfo(run,model), run, mode: mode(run), tasks, rows, excluded, scores, durations,
      state: excluded ? "excluded" : !tasks.length ? "not_measured" : tasks.some(t=>t.state === "timeout") ? "timeout" : tasks.some(t=>t.state === "error") ? "error" : tasks.some(t=>t.state === "missing_score") ? "incomplete" : "measured"};
  }
  function summarize(observations) {
    const scores=observations.flatMap(o=>o.scores);
    const measured=observations.flatMap(o=>o.rows);
    const attempts=observations.flatMap(o=>o.tasks);
    const passed=observations.filter(o=>!o.excluded).flatMap(o=>o.tasks).filter(t=>t.state==="passed").length;
    return {mean:mean(scores), min:scores.length?scores.reduce((a,b)=>Math.min(a,b),Infinity):null, max:scores.length?scores.reduce((a,b)=>Math.max(a,b),-Infinity):null,
      count:scores.length, attempts:attempts.length, passed, time:median(observations.flatMap(o=>o.durations)),
      excluded:observations.filter(o=>o.excluded).length, timeouts:attempts.filter(t=>t.state==="timeout").length, errors:attempts.filter(t=>t.state==="error").length, missing:observations.filter(o=>o.state==="not_measured"||o.state==="incomplete").length, runCount:observations.length,
      byCase: new Map([...bucket(measured,t=>t.case_id)].map(([id,tasks])=>[id,mean(tasks.map(t=>100*t.score/t.max_score))]))};
  }
  // The family label is the exact ID. Provider identities never merge by name alone.
  function familyGroups(items) {
    // Presentation-only join by exact ID or identical declared GGUF content.
    // Never combine provider configurations or their measurements.
    const parent=items.map((_,i)=>i), names=new Map(), weights=new Map();
    const find=(i)=>{while(parent[i]!==i){parent[i]=parent[parent[i]];i=parent[i];}return i;};
    const link=(a,b)=>{parent[find(a)]=find(b);};
    items.forEach((o,i)=>{if(names.has(o.model))link(i,names.get(o.model));else names.set(o.model,i);if(o.weights){if(weights.has(o.weights))link(i,weights.get(o.weights));else weights.set(o.weights,i);}});
    const result=new Map();items.forEach((o,i)=>{const j=find(i);if(!result.has(j))result.set(j,[]);result.get(j).push(o);});return [...result.values()];
  }
  function matrix(runs) {
    const all=runs.flatMap(r=>(r.selectedModels||participants(r)).map(m=>observation(r,m)));
    const groups=bucket(all,o=>o.run.comparison ? key(o.run.comparison.scope,o.run.benchmark_version,sandboxKind(o.run),o.run.profile,o.run.comparison.stage,o.run.comparison.cases,o.run.comparison.repetitions) : key("unverified",o.run.id));
    return [...groups].map(([group,obs])=>({id:group, known:!!obs[0].run.comparison, profile:obs[0].run.profile, from:obs.map(o=>o.run.finished_at).filter(Boolean).sort()[0]||null,
      to:obs.map(o=>o.run.finished_at).filter(Boolean).sort().at(-1)||null, runCount:new Set(obs.map(o=>o.run.id)).size,
      caseIds:[...new Set(obs.flatMap(o=>o.tasks.map(t=>t.case_id)))].sort(),
      families:familyGroups(obs).map(items=>({model:[...new Set(items.map(o=>o.model))].sort().join(" / "), providers:[...bucket(items,o=>key(o.provider,o.identity||o.run.id,o.model))].map(([,entries])=>({
        ...modelInfo(entries[0].run, entries[0].model), entries,
        modes:[...bucket(entries,o=>o.mode)].map(([mode,rows])=>({mode,...summarize(rows)}))
      }))}))}));
  }
  function validRunObservation(run, model) {
    const c=run.comparison;
    const o=observation(run,model);
    if (o.excluded) return {...o, eligible:false, state:"excluded"};
    if (!c || mode(run)==="unknown" || sandboxKind(run)==="unknown" || !["passed","violations_detected"].includes(run.integrity.status)) return {...o, eligible:false, state:"unverified"};
    const expected=new Map();
    for(const entry of c.cases) for(let rep=1;rep<=c.repetitions;rep++) expected.set(key(entry.id,rep),entry.weight);
    const actual=new Set();
    if (o.tasks.some(t=>t.status!=="ok")) return {...o, eligible:false,state:o.state==="timeout"?"timeout":"error"};
    for (const task of o.tasks) {
      const k=key(task.case_id,task.repetition);
      if (!expected.has(k)||actual.has(k)||task.integrity_valid!==true||!Number.isFinite(task.score)||task.score<0||task.score>100||task.max_score!==100||
          !Number.isFinite(task.duration_seconds)||task.duration_seconds<0||!Number.isInteger(task.output_tokens)||task.output_tokens<0) return {...o,eligible:false,state:"incomplete"};
      actual.add(k);
    }
    if (actual.size!==expected.size || !run.leaderboard.some(r=>r.model===model)) return {...o,eligible:false,state:"incomplete"};
    return {...o, eligible:true, state:"measured", weighted:o.tasks.map(t=>({...t,weight:expected.get(key(t.case_id,t.repetition))}))};
  }
  function rankStage(observations, wanted) {
    // Never cherry-pick among repeated runs. A failed/incomplete attempt must be visible;
    // entire candidate remains ineligible for promotion until its evidence is resolved.
    const grouped=bucket(observations,o=>key(o.provider,o.model,o.identity));
    const candidates=[...grouped].filter(([id])=>!wanted||wanted.has(id)).map(([id,rows])=>({id,...modelInfo(rows[0].run,rows[0].model),
      rows, eligible:rows.every(r=>r.eligible), state:rows.every(r=>r.eligible)?"measured":rows.find(r=>!r.eligible).state}));
    const fastest=new Map(), tokens=new Map();
    for(const c of candidates.filter(c=>c.eligible)) for(const row of c.rows.flatMap(o=>o.weighted)) if(row.score>=60){
      const k=key(row.case_id,row.repetition);
      if(row.duration_seconds>0)fastest.set(k,Math.min(fastest.get(k)??Infinity,row.duration_seconds));
      if(row.output_tokens>0)tokens.set(k,Math.min(tokens.get(k)??Infinity,row.output_tokens));
    }
    for(const c of candidates){
      const summary=summarize(c.rows);Object.assign(c,summary);
      if(!c.eligible){c.overall=null;c.quality=null;c.completion=null;continue;}
      const rows=c.rows.flatMap(o=>o.weighted), successes=rows.filter(t=>t.score>=60);
      const quality=rows.reduce((s,t)=>s+t.score*t.weight,0)/rows.reduce((s,t)=>s+t.weight,0);
      const completion=100*successes.length/rows.length;
      const speed=mean(successes.filter(t=>t.duration_seconds>0&&fastest.has(key(t.case_id,t.repetition))).map(t=>100*Math.min(1,fastest.get(key(t.case_id,t.repetition))/t.duration_seconds)))??0;
      const efficiency=mean(successes.filter(t=>t.output_tokens>0&&tokens.has(key(t.case_id,t.repetition))).map(t=>100*Math.min(1,tokens.get(key(t.case_id,t.repetition))/t.output_tokens)))??0;
      Object.assign(c,{quality:round(quality),completion:round(completion),overall:round(.8*quality+.1*completion+.05*speed+.05*efficiency),time:median(rows.map(t=>t.duration_seconds))});
    }
    return candidates.sort((a,b)=>(b.overall??-1)-(a.overall??-1)||(b.quality??-1)-(a.quality??-1)||(a.time??Infinity)-(b.time??Infinity)||a.id.localeCompare(b.id));
  }
  function virtualTournaments(runs, limits=[4,2]) {
    const verified=runs.filter(r=>r.comparison&&PROFILES.includes(r.profile));
    return [...bucket(verified,r=>key(r.comparison.campaign,r.comparison.scope,r.benchmark_version,sandboxKind(r),mode(r)))].map(([id,group])=>{
      const all=group.flatMap(r=>(r.selectedModels||participants(r)).map(m=>validRunObservation(r,m)));
      const identities=new Map(all.map(o=>[key(o.provider,o.model,o.identity),modelInfo(o.run,o.model)]));
      let wanted=new Set(identities.keys()), uncertain=false;
      const stages=[];
      for(const [index,profile] of PROFILES.entries()){
        const stageRuns=group.filter(r=>r.profile===profile);
        const variants=bucket(stageRuns,r=>key(r.comparison.stage,r.comparison.cases,r.comparison.repetitions));
        if(variants.size>1){stages.push({profile,ambiguous:true,variantCount:variants.size,rows:[],missing:[],provisional:true});uncertain=true;break;}
        const rows=rankStage(all.filter(o=>o.run.profile===profile),wanted);
        const present=new Set(rows.map(r=>r.id));
        const missing=[...wanted].filter(k=>!present.has(k)).map(k=>({id:k,...identities.get(k),state:"not_measured",overall:null}));
        uncertain = uncertain || missing.length>0 || rows.some(r=>!r.verified||["incomplete","unverified"].includes(r.state));
        const eligible=rows.filter(r=>r.eligible);
        const count=index<2?limits[index]:eligible.length;
        let promoted=eligible.slice(0,count);
        // If a tie straddles the boundary, advance neither tied configuration yet.
        const a=promoted.at(-1), b=eligible[count];
        if (a&&b&&a.overall===b.overall&&a.quality===b.quality&&a.time===b.time){promoted=promoted.filter(x=>x.overall!==a.overall||x.quality!==a.quality||x.time!==a.time);uncertain=true;}
        const next=new Set(promoted.map(r=>r.id));
        stages.push({profile,rows:rows.map(r=>({...r,advance:index===2?null:r.eligible?(next.has(r.id)?"advance":"not_promoted"):null})),missing,provisional:uncertain});
        if(index<2&&missing.length){
          // Proposed next steps still include eligible current leaders but are labelled provisional.
          uncertain=true;
        }
        wanted=next;
      }
      return {id,campaign:group[0].comparison.campaign,scope:group[0].comparison.scope,mode:mode(group[0]),runs:group.length,seedCount:new Set(group.map(r=>r.comparison.seed)).size,
        stages,provisional:uncertain,from:group.map(r=>r.finished_at).filter(Boolean).sort()[0]||null,to:group.map(r=>r.finished_at).filter(Boolean).sort().at(-1)||null};
    });
  }
  return {sandboxKind,mode,participants,modelInfo,observation,summarize,filteredRuns,matrix,rankStage,validRunObservation,virtualTournaments,scopeKey,selectScope,key};
});
