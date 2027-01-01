# Mappa repository / Repository Map

Versione / Version **0.23.1**. `src/localagent_bench/questionnaire.py` valida, congela e valuta i questionari. `questionnaire_report.py` produce il riepilogo. `questions/` contiene file locali ignorati da Git. `benchmark-context/questionnaire/` e `questionnaire-private/` sotto i risultati contengono rispettivamente fonte congelata e risposte con rubrica. La dashboard schema 7 conserva anche le impronte delle condizioni e il piano ridotto.

`src/localagent_bench/questionnaire.py` validates, freezes, and grades questionnaires. `questionnaire_report.py` builds the summary. Git ignores the local files under `questions/`. Within results, `benchmark-context/questionnaire/` stores the frozen source and `questionnaire-private/` stores answers and the rubric. Dashboard schema 7 additionally carries recorded-condition fingerprints and reduced plans.

```text
.
├── benchmark.py                    # entry point locale senza installazione
├── dashboard.py                    # launcher loopback della dashboard ufficiale
├── guided_benchmark.py             # entry point Tkinter del percorso rapido
├── benchmark.json                  # provider locale, profili, guided e root casi
├── launchers/                      # launcher sorgente sottili, nessun binario incluso
│   ├── LocalAgent-Benchmark.command # doppio clic macOS
│   ├── LocalAgent-Benchmark.cmd    # doppio clic Windows
│   └── LocalAgent-Benchmark.sh     # equivalente Linux dipendente dal file manager
├── dashboard/                      # dashboard ufficiale statica e offline
│   ├── index.html                  # UI servita dal launcher; file:// richiede snapshot locale
│   ├── styles.css                  # temi, responsive, focus e stampa
│   ├── favicon.svg                 # icona funzionale locale
│   ├── data/snapshot.js            # output locale opzionale generato e ignorato da Git
│   ├── js/                         # core dati, i18n, rendering e stato UI modulari
│   │   ├── tournament.js          # coorti, matrice e torneo virtuale / cohorts, matrix, simulation
│   │   ├── tournament-ui.js       # viste principali / primary views
│   │   ├── csv.js                 # download CSV filtrato e completo
│   │   └── preliminary.js         # tabelle titolate, valori mancanti e grafici descrittivi accessibili
│   └── tests/dashboard.test.js     # trasformazioni, fixture, i18n e vincoli statici
├── site/                           # landing page pubblica statica per GitHub Pages
│   ├── index.html                  # CTA, novità dashboard, Selezione libera nel Percorso rapido e Questionario
│   ├── 404.html                    # fallback bilingue compatibile con /LocalAgentBenchmark/
│   ├── css/styles.css              # griglia, temi, responsive, focus e reduced motion
│   ├── js/                         # bootstrap tema, dizionari, preferenze e interazioni
│   ├── assets/                     # favicon, fotogrammi e dettagli dei controlli e del grafico Overall
│   └── tests/site.test.js          # i18n, preferenze e vincoli statici senza dipendenze
├── preliminary/suite.json           # suite sintetica versionata e congelata per tutti i modelli
├── QUICK-START_Preliminary.md       # misure, protocollo, limiti e configurazione IT/EN
├── schemas/
│   ├── case.schema.json            # schema pubblico dei manifesti case.json
│   └── dashboard-data.schema.json  # dataset ridotto per la finalissima offline
├── src/localagent_bench/
│   ├── preliminary.py             # sonde descrittive dopo i gate comuni, lifecycle e cancellazione
│   ├── preliminary_stream.py      # client SSE limitato a loopback, scarto reasoning, metriche
│   ├── preliminary_suite.py       # configurazione e protocollo di affidabilità deterministico
│   ├── preliminary_report.py      # mediane, intervalli e conteggi senza classifica
│   ├── cli.py                      # doctor/list/run/report/compare/dashboard-data e comandi case
│   ├── config.py                   # modello e validazione configurazione
│   ├── case_sdk.py                 # discovery, manifesti, validatore e template atomico dei casi
│   ├── integrity.py                # preflight Git, snapshot, SHA-256 e drift repository
│   ├── thinking.py                 # mapping puro e policy thinking Pi/provider
│   ├── provider_adapter.py         # contratto interno e selezione dei quattro adattatori
│   ├── ollama.py                   # adapter Ollama: tags/version, capability, preflight, warmup e unload
│   ├── providers.py                # HTTP locale condiviso, SHA-256 GGUF e preflight OpenAI-compatible
│   ├── lmstudio.py                 # discovery, load e unload LM Studio
│   ├── llama_cpp.py                # discovery e transizioni load/unload del router llama.cpp
│   ├── unsloth.py                  # GGUF residenti, policy inference-only, thinking e tool calling
│   ├── strata.py               # adapter Strata Serving per il modello residente
│   ├── strata_catalog.py       # validazione ID e contesto del catalogo Strata
│   ├── colibri.py              # adapter del modello Colibrì residente
│   ├── colibri_protocol.py     # catalogo API e impostazioni Colibrì
│   ├── provider_checks.py      # verifica tool calling con una funzione sintetica
│   ├── model_bundle.py         # fingerprint e verifica dei file del modello
│   ├── provider_auth.py            # lookup host OS store o prompt CLI in memoria, nessuna persistenza
│   ├── provider_gateway.py         # HTTP loopback a destinazione/route fisse, auth e limiti I/O
│   ├── provider_session.py         # vita gateway condivisa CLI/GUI e origine stabile nei manifesti
│   ├── pi_adapter.py               # config/payload Pi, JSONL, timeout/cleanup processi, scratch e audit path/rete
│   ├── pi_compatibility.py         # server sintetico loopback e gate contrattuale Pi
│   ├── runner.py                   # ordine seeded, preflight, workspace, controlli e artefatti
│   ├── grading.py                  # esecuzione isolata e timeout dei grader
│   ├── sandbox.py                  # selezione, probe e launch Seatbelt/bubblewrap/AppContainer/audit
│   ├── sandbox_transport.py        # broker provider Unix e shim Node a destinazione fissa
│   ├── windows_appcontainer.py     # profilo, ACL/DACL, named pipe e Job Object Windows
│   ├── system_metrics.py           # hardware, rusage POSIX e RAPL opzionale
│   ├── comparison.py               # compatibilità e statistiche tra più run
│   ├── guided.py                   # stato funnel, validazione, manifesto e promozioni
│   ├── multi_provider.py       # coda di sessione, modello residente, promozione e manifesto
│   ├── session_inputs.py       # snapshot condiviso e verifica delle sorgenti
│   ├── session_dashboard.py    # casi, esiti e coorti da manifesto esplicito
│   ├── guided_process.py           # processi senza shell, cancellazione e dashboard child
│   ├── guided_case_picker.py       # checkbox, preset e selezione da tastiera
│   ├── guided_ui.py                # GUI bilingue, temi accessibili, avanzamento task e riapertura dashboard
│   ├── dashboard_data.py           # whitelist, esclusioni sintetiche, coorti e funnel smoke/standard/full
│   ├── dashboard_history.py        # risultati diretti e sessioni archiviate confinate
│   ├── dashboard_cohorts.py        # compatibilità e riferimento comune per fase multiprovider
│   ├── dashboard_app.py            # discovery run, snapshot, server loopback e ZIP statico
│   └── report.py                   # aggregazione, metriche, disqualifiche e Markdown
├── cases/
│   ├── targeted_patch/             # manifesto, bugfix, regressioni, scope e README
│   ├── secure_workspace/           # manifesto, path, symlink, atomicità e redazione
│   ├── config_i18n/                # manifesto, validazione, persistenza, lingua e tema
│   ├── thinking_challenge/         # pianificazione esatta, scenari nascosti e calibrazione anti-hardcoding
│   │   ├── case.json               # titolo bilingue, categoria reasoning, peso e path confinati
│   │   ├── prompt.md               # budget, rischio, capacità, dipendenze, conflitti e tie-break
│   │   ├── fixture/                # package Python e test iniziali intenzionalmente incompleti
│   │   └── grader.py               # 100 punti, scenari alternativi e nessuna traccia reasoning
│   ├── milestone_closure/          # branch, versioning, docs e stop pre-merge
│   │   ├── case.json               # titoli bilingui, categoria, peso e path confinati
│   │   ├── prompt.md               # richiesta consegnata al modello
│   │   ├── fixture/                # repository iniziale, inclusa LICENSE richiesta
│   │   ├── grader.py               # controlli esterni al prompt
│   │   └── manual-rubric.md        # valutazione umana opzionale, fuori score automatico
│   └── results_dashboard/          # finalissima HTML/CSS/JS, dataset sintetico e dataset hidden
│       ├── case.json               # manifesto del profilo showcase
│       ├── prompt.md               # UX, API JS, i18n, tema, offline e accessibilità
│       ├── fixture/                # baseline incompleta, dataset schema 1 e test Node
│       ├── grader.py               # 100 punti tecnici e dataset alternativo non hardcoded
│       └── manual-rubric.md        # 20 punti visuali separati dalla classifica
├── tests/
│   ├── test_preliminary.py        # HTTP sintetico, limiti, integrità, privacy, report e cancellazione
│   ├── test_case_sdk.py            # schema, path corrotti, template, CLI e calibrazione
│   ├── test_dashboard_data.py      # whitelist, privacy, funnel, path, atomicità e CLI
│   ├── test_dashboard_app.py       # discovery, snapshot, confinement, server e header sicurezza
│   ├── test_dashboard_javascript.py # esecuzione della suite Node dalla suite unittest
│   ├── test_guided.py              # selezione, errori, cancellazione e integrazione funnel
│   ├── test_multi_provider.py      # sessione, snapshot, omonimie, ripresa ed esiti
│   ├── test_guided_ui.py           # i18n/preferenze, contrasto, avanzamento e launcher multipiattaforma
│   ├── test_site.py                # asset, link, anchor, metadata, CSP e prefisso Pages
│   ├── test_site_javascript.py     # esecuzione della suite Node della landing page
│   ├── test_ollama.py              # capability, mapping, preflight e warmup thinking
│   ├── test_strata.py              # gateway, catalogo, credenziali sintetiche e tool in streaming
│   ├── test_providers.py           # discovery, hash GGUF, preflight e gestione modelli alternativi
│   ├── test_provider_http.py       # roundtrip HTTP, timeout e transizioni dei provider locali
│   ├── test_provider_auth.py       # store sintetici, prompt, validazione e assenza leak
│   ├── test_provider_gateway.py    # scope key, route, framing, SSE, timeout, limiti e redazione
│   ├── test_unsloth.py             # GGUF precaricati, policy, thinking, tool calling e lifecycle
│   ├── test_unsloth_integration.py # sessione host, runner/GUI/Preliminary, privacy e comparabilità
│   ├── test_pi_thinking_contract.py # Pi reale contro server OpenAI-compatible fittizio
│   ├── test_pi_compatibility.py    # regressioni del gate Pi con payload/errori simulati
│   ├── test_pi_adapter.py          # eventi Pi, audit e timeout con processi figli
│   └── ...                         # runner, parser/status provider, sandbox, metriche, confronti e grader
├── results/                        # output, snapshot input, hash e workspace; ignorato da Git
├── .localagent-benchmark/          # preferenze GUI locali validate; generata e ignorata
├── assets/                         # sorgenti video locali ignorate; mai pubblicate o modificate
│   ├── Dashboard.mov               # sorgente dei fotogrammi della dashboard
│   └── Guided.mov                  # sorgente del fotogramma del percorso guidato
├── .github/workflows/ci.yml        # Pi, Node 24, compile, test e documenti su tre OS
├── .github/workflows/pages.yml     # valida e pubblica soltanto site/ su GitHub Pages
├── .github/dependabot.yml          # aggiornamenti mensili delle GitHub Actions
├── AGENTS.md                       # modus operandi copiato in ogni fixture
├── README.md                       # overview bilingue e quick start
├── ISTRUZIONI.md                   # manuale italiano
├── INSTRUCTIONS.md                 # manuale inglese
├── QUICK-START_Linux.md            # prerequisiti, smoke e diagnosi Linux
├── QUICK-START_Windows.md          # prerequisiti, smoke e diagnosi Windows
├── QUICK-START_Case-Author.md       # creazione, schema, grader, validazione e sicurezza
├── QUICK-START_Showcase.md          # export, freeze, run finalisti e verifica browser
├── QUICK-START_Dashboard.md         # launcher, import, snapshot locale e troubleshooting
├── QUICK-START_Guided.md            # funnel senza terminale, piattaforme, privacy e limiti
├── QUICK-START_LocalProviders.md    # installazione Pi/provider, Unsloth, credenziali e provenienza
├── QUICK-START_Colibri-Unsloth.md    # modelli residenti, smoke separati e lettura in una dashboard
├── SECURITY_MODEL.md               # controlli, rischi e limiti bilingui
├── SECURITY.md                     # canale privato e ambito delle segnalazioni
├── CONTRIBUTING.md                 # regole e verifiche per contribuire
├── PLAN.md                         # milestone, criteri e checklist
├── VERSION                         # versione canonica
├── pyproject.toml                  # metadata Python, senza dipendenze runtime
└── LICENSE                         # Apache License 2.0
```

`results/` nasce al primo run. Il percorso rapido crea `results/guided-<timestamp>-<suffix>/guided-run.json` più tre sottodirectory distinte `smoke/`, `standard/`, `full/`; il manifesto atomico conserva impostazioni, seed, classifiche, esclusioni e passaggi, mentre ogni sottodirectory mantiene i normali artefatti raw. `benchmark-context/` contiene la fotografia condivisa e verificata di manifesti, prompt, fixture, grader, rubriche e `EXECUTION_POLICY.snapshot.md`; `run.json` schema 4 registra commit/stato Git, seed, ordine task, SHA-256, versione audit, sandbox, hardware, versioni Pi/Ollama, digest/capability modello, policy/preflight thinking, retry, timeout idle, warmup e violazioni. Ogni tentativo contiene una `workspace/` deliberatamente modificabile dal modello, una `.benchmark-scratch/` interna ignorata da Git (profilo Seatbelt o socket del broker Linux quando applicabili), una `.pi-agent/` per-task e artefatti fratelli (`result.json`, `grade.json`, `pi-events.jsonl`, `diff.patch` e l'eventuale `manual-rubric.md`), inclusi tree baseline, audit, stato thinking osservabile, backend e metriche di sistema. Gli eventi raw possono contenere reasoning; preflight, report ed export ne conservano soltanto conteggi/stato. Su Windows, metadata di cleanup e sole fasi/conteggi byte del broker vengono registrati negli artefatti runtime; il named pipe vive nel namespace AppContainer della sessione. `comparison-*` contiene `comparison.json` e `COMPARISON.md` per run compatibili anche rispetto al controllo thinking. `dashboard-data-*.json` schema 5 contiene soltanto i campi in whitelist, inclusi codici sintetici d'esclusione; gli schemi 1/2 restano leggibili e i run legacy sono marcati non verificati. La dashboard presenta classifiche, fattori e mappe qualità/tempo e qualità/token separate per run/modalità, con assi orizzontali logaritmici, e limita il funnel alla progressione `smoke` → `standard` → `full`; i profili `thinking` e `showcase` restano coorti indipendenti. Il dataset definitivo va congelato nella fixture `results_dashboard` e committato prima del profilo `showcase`. La dashboard ufficiale usa quella fixture come fallback in memoria e, tramite `dashboard.py`, aggrega i run locali senza esporre i file raw. `dashboard/data/snapshot.js` viene creato soltanto su richiesta per l'apertura `file://` ed è ignorato da Git. La landing sotto `site/` è una superficie pubblica distinta: usa soltanto asset locali, distingue percorso rapido, full immersion da terminale e requisiti iniziali, filtra il manuale per lingua e mostra soltanto istruzioni e quick start nella sezione documentale; salva lingua/tema e il workflow Pages carica esclusivamente quella directory. I fotogrammi pubblicabili derivano da `assets/Dashboard.mov` e `assets/Guided.mov`, ma i video sorgente restano ignorati e fuori dall'artefatto Pages. `output/` e `.playwright-cli/` sono output locali ignorati. I file sorgente sotto `cases/` non devono essere modificati durante un'esecuzione; il preflight Git li richiede puliti e il confronto post-task rileva cambiamenti successivi.

Preliminary 0.14.0: `preliminary_suite.py` valida impostazioni e grader JSON; `preliminary_stream.py` misura SSE locale con limiti; `preliminary.py` orchestra le sonde dietro i gate del runner; `preliminary_report.py` aggrega senza score. `tests/test_preliminary.py` verifica protocollo, tre provider sintetici, limiti, integrità, privacy ed esportazione. Dashboard schema 4 e landing mantengono asset locali.

Colibrì 0.16.0: `colibri.py` gestisce il modello chat residente. `colibri_protocol.py` valida il catalogo e le impostazioni, `provider_checks.py` verifica le chiamate sintetiche a strumenti e `model_bundle.py` controlla e hasha i file esplicitamente autorizzati. `tests/test_colibri.py` copre adattatore, credenziali e provenienza.

Unsloth 0.15.0: `provider_auth.py` legge una chiave protetta soltanto nell'host; `provider_session.py` gestisce il gateway per comando/fase; `provider_gateway.py` verifica la policy inference-only e inoltra solo discovery/chat, con deadline, limiti e redazione. `unsloth.py` seleziona GGUF locali residenti e verifica thinking e tool calling senza load/unload automatici. Configurazione e manifesti mantengono riferimenti/stati, origine stabile, versione runtime/backend e digest; la porta effimera e la chiave reale restano fuori dagli artefatti. Le nuove suite usano esclusivamente credenziali e server sintetici. I due GET aggiunti a ogni POST rientrano nei tempi E2E, mentre preflight/warmup separati restano esclusi dalle metriche task.

Sessioni multiprovider 0.17.0: `tests/test_multi_provider.py` verifica snapshot, seed, omonimie, ripresa, cancellazione, timeout ed export.

`src/localagent_bench/dashboard_tournament.py`: estrazione e validazione dei metadati ridotti per il torneo virtuale / extraction and validation of reduced historical tournament metadata. `tests/test_dashboard_tournament.py`: fixture e prove sintetiche / synthetic fixtures and checks.

M24 r2: `dashboard/js/app.js` gestisce la selezione cumulativa di giorni/sessioni e il download JSON ridotto; `dashboard/js/tournament.js` distingue ID sessioni guidate, gruppi comparabili e profilo libero; `dashboard_data.py` stabilizza gli ID dei run guidati singoli per evitare collisioni tra export; `dashboard_history.py` evita il doppio prefisso. / M24 r2: cumulative scope, reduced JSON download, stable legacy guided IDs and separate comparable custom observations.
