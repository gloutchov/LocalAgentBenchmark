# Dashboard ufficiale / Official results dashboard

Usa `python3 dashboard.py --session results/guided-multi-…/guided-run.json` per riaprire una sessione. Il riepilogo mostra gli esiti di ciascuna fase, anche se il provider non ha prodotto un run. Il filtro distingue provider e ID del modello. Il tempo di caricamento esplicito compare nei dettagli del run, l'attesa manuale nel riepilogo di sessione. Gli export schema 5 includono provider, ID della sessione e tempo di caricamento, mentre le edizioni precedenti rimangono leggibili.

Use `python3 dashboard.py --session results/guided-multi-…/guided-run.json` to reopen a session. Its summary shows each stage outcome, including providers that produced no run. The model filter distinguishes provider and model ID. Explicit loading time appears in run details, and manual waits appear in the session summary. Schema 5 exports include provider, session ID, and loading time, and older exports remain readable.

Le sessioni in **Selezione libera** mostrano nel riepilogo gli ID dei casi confermati e Preliminary, se selezionato. Le misure Preliminary compaiono anche nella sezione dedicata. Le task e i punteggi usano il profilo `custom`, fuori dal funnel. Per rivedere la selezione completa usa **Ultima sessione** o `--session` con il manifesto originale.

**Custom selection** sessions list the confirmed case IDs and optional Preliminary in the session summary. Preliminary measurements also appear in their own section. Tasks and scores use the `custom` profile, outside the funnel. To review the full selection, use **Latest session** or `--session` with the original manifest.

Questa guida riguarda la dashboard mantenuta dal progetto in `dashboard/`. La dashboard candidata costruita dai modelli nel profilo `showcase` è invece una prova separata: un risultato da valutare, non l'interfaccia ufficiale.

This guide covers the project-maintained dashboard in `dashboard/`. The candidate dashboard built by models in the `showcase` profile is a separate test outcome, not the official interface.

Il percorso guidato 0.11.0 apre automaticamente questa dashboard con i tre run `smoke`, `standard` e `full` appena completati. Se il funnel si arresta, il pulsante **Ultima sessione / Latest session** può rileggere dal manifesto anche uno o due run già disponibili, ricostruire il dataset ridotto in memoria e mostrarli senza rieseguire i modelli. / The 0.11.0 guided path opens this dashboard with its completed `smoke`, `standard`, and `full` runs. If the funnel stops, **Latest session** can also reuse one or two available runs from the guided manifest and never reruns models.

## Apertura immediata / Open immediately

Dalla root del repository eseguire `python3 dashboard.py`. Il launcher cerca i risultati locali compatibili, serve la dashboard soltanto su loopback e apre il browser.

From the repository root, run `python3 dashboard.py`. The launcher discovers compatible local results, serves the dashboard on loopback only, and opens the browser.

## Risultati locali correnti / Current local results

Dalla root del repository:

From the repository root:

```bash
python3 dashboard.py
```

Il launcher:

- cerca le directory compatibili direttamente sotto `results/`;
- costruisce in memoria lo stesso dataset ridotto di `dashboard-data`;
- serve soltanto gli asset autorizzati e il dataset pubblico su `127.0.0.1`;
- sceglie una porta libera, apre il browser e stampa l'URL;
- non modifica i run, non crea export e non espone i file raw.

The launcher discovers compatible directories directly below `results/`, builds the sanitized dataset in memory, serves only allowlisted assets and public data on `127.0.0.1`, selects an available port, and opens the browser. It neither modifies runs nor creates exports or serves raw files.

Terminare con `Ctrl+C`. Se non viene trovato alcun run compatibile, la dashboard usa in memoria la fixture revisionata del caso `results_dashboard`.

Stop it with `Ctrl+C`. If no compatible run is found, the dashboard uses the reviewed `results_dashboard` fixture in memory.

## Sorgenti esplicite / Explicit sources

Selezionare run specifici:

Select specific runs:

```bash
python3 dashboard.py \
  results/SMOKE-RUN \
  results/STANDARD-RUN \
  results/FULL-RUN
```

Aprire un export pubblico già creato:

Open an existing public export:

```bash
python3 dashboard.py --dataset results/finalists-dashboard-data.json
```

Non aprire automaticamente il browser o scegliere una porta:

Do not open the browser automatically, or choose a port:

```bash
python3 dashboard.py --no-open
python3 dashboard.py --no-open --port 8765
```

I path devono restare nella root del progetto. `--dataset` e le directory di run sono alternative. La porta `0`, usata per default, sceglie automaticamente una porta disponibile.

Paths must remain inside the project root. `--dataset` and positional run directories are mutually exclusive. Port `0`, the default, automatically selects an available port.

Per una sessione guidata le sorgenti esplicite corrispondono a `results/guided-…/smoke`, `standard` e `full`. Non passare `guided-run.json` al file chooser: è un manifesto operativo locale, non un `dashboard-data.json`. / For a guided session, explicit sources are its `smoke`, `standard`, and `full` directories. Do not pass `guided-run.json` to the file chooser: it is a local operational manifest, not a `dashboard-data.json` export.

## Quale file scegliere / Which file to choose

Il controllo **Scegli file / Choose files** della pagina accetta soltanto file `dashboard-data.json` compatibili. Non selezionare:

The page's **Scegli file / Choose files** control accepts compatible `dashboard-data.json` files only. Do not select:

- `run.json`;
- `report.json` o `REPORT.md`;
- `result.json`, `grade.json`, log o patch;
- una directory completa di run;
- lo snapshot JavaScript `dashboard/data/snapshot.js`.

Creare prima il file corretto con:

First create the correct file with:

```bash
python3 benchmark.py dashboard-data \
  results/SMOKE-RUN results/STANDARD-RUN results/FULL-RUN \
  --output results/finalists-dashboard-data.json
```

In alternativa aprire il resoconto originale in **Apri resoconto…** o **Storico benchmark**, quindi usare **Esporta JSON dashboard**: esporta il dataset ridotto completo caricato (inclusi import successivi), non il manifesto operativo, non i filtri. Se oltre 32 MiB, suddividere le sorgenti. Revisionare il JSON e poi selezionare `results/finalists-dashboard-data.json`. È possibile scegliere più export insieme: run identici vengono deduplicati, mentre ID uguali con contenuti diversi vengono rifiutati. Ogni file può occupare al massimo 32 MiB.

Alternatively open the original report with **Open report…** or **Benchmark history**, then use **Export dashboard JSON**: it exports the entire loaded reduced dataset including later imports, not the operational manifest or filters. Above 32 MiB, export separate source subsets. Review the JSON, then select `results/finalists-dashboard-data.json`. Multiple exports may be selected together: identical runs are deduplicated, while matching IDs with different contents are rejected. Each file is capped at 32 MiB.

Il filtro profilo include `thinking` e `showcase`. Per una panoramica delle giornate precedenti, scegli **Storico benchmark** nel Percorso Rapido o esegui `python3 dashboard.py --history`. Lo storico mostra il periodo disponibile, comprende i run diretti e le sessioni valide nella directory risultati e lascia consultabili i risultati per sessione, provider e profilo.

The profile filter includes `thinking` and `showcase`. To review previous days, choose **Benchmark history** in the launcher or run `python3 dashboard.py --history`. History shows the date range, includes direct runs and valid guided sessions in the results directory, and preserves each result’s session, provider and profile.

Classifica e Confronto dei fattori usano un riferimento comune per i provider della stessa fase con input, seed e controlli compatibili. Il riferimento usa i minimi di tempo e token delle task idonee per caso e ripetizione. Gli altri run restano visibili nel proprio gruppo. In una vista singola **Dettaglio task** ordina i tentativi per profilo, esito e punteggio.

The leaderboard and factor comparisons use a shared reference for providers in the same phase with compatible inputs, seed and controls. The reference uses the minimum duration and output tokens of eligible tasks per case and repetition. Other runs remain visible in their own groups. In an individual view, **Task details** sorts attempts by profile, outcome, and score.


In alto, **Punteggio complessivo** mostra `overall_score` per modello su un asse fisso da 0 a 100%. Dentro ciascun profilo, le barre Instant (`off`) e Thinking sono affiancate sotto lo stesso modello. Nello Storico ogni barra mostra il massimo osservato, con minimo e media nel dettaglio. Aprendo un singolo run si vede il suo punteggio originale. Il puntatore apre il riepilogo, disponibile anche raggiungendo la barra con `Tab`.

At the top, **Overall score** shows each model’s `overall_score` on a fixed 0–100% scale. Within each profile, Instant (`off`) and Thinking bars sit side by side under the same model. In History each bar shows the highest observed score, with the minimum and mean in its details. Opening a single run shows its original score. Hover over a bar or focus it with `Tab` to read its summary.

In **Dettaglio task / Task details**, l'export schema 3 mostra i modelli esclusi in schede separate dalle task svolte: il motivo è un codice sintetico derivato dal controllo thinking o dall'audit d'integrità, con backend sandbox effettivo. Filtrando un modello escluso prima delle task, il conteggio task resta zero. L'esclusione non dimostra da sola che la sandbox OS abbia bloccato l'azione. Gli export schema 1/2 restano importabili ma non contengono questi motivi. / Schema-3 exports show excluded models in separate cards with a sanitized thinking or integrity reason and the effective sandbox backend. A model excluded before tasks still has zero executed tasks. Exclusion alone does not prove an OS-level block. Schema-1/2 exports remain importable but have no exclusion reasons.

Le **Mappe di efficienza** usano `quality_score` sull’asse verticale e durata mediana o token mediani sull’asse orizzontale logaritmico. Modelli uguali mantengono lo stesso simbolo tra provider. La linea di Pareto collega le osservazioni non dominate secondo qualità e costo per la singola mappa. Raggiungi un punto con `Tab` per leggere provider, valori ed eventuale appartenenza alla frontiera.

The **Efficiency maps** use `quality_score` on the vertical axis and median duration or median output tokens on the logarithmic horizontal axis. The same model keeps its marker across providers. The Pareto line connects nondominated observations for that plot’s quality and cost metrics. Use `Tab` to inspect the provider, values and frontier membership.

L'importazione resta nella memoria della scheda del browser. Non invia dati, non scrive file e si annulla ricaricando la pagina. Solo lingua e tema vengono memorizzati come preferenze locali.

Imports remain in the browser tab's memory. No data is uploaded and no file is written; reload the page to discard imported data. Only language and theme are retained as local preferences.

## Viste principali / Primary views (0.23.0)

- **Sessione / Session:** scegli una sessione guidata o un run singolo. Smoke, Standard e Full mostrano soltanto ciò che è stato registrato, distinguendo gli esiti e la presenza nella fase successiva. Le tabelle dei finalisti rispettano le coorti originali: non confrontare punteggi Overall tra riferimenti diversi.
- **Storico / History:** parte da **Tutto lo storico**; espandi il selettore per scegliere uno o più giorni (ora locale del browser, fine del run) oppure sessioni/test. Scegli il profilo, anche Selezione libera (`custom`); tutte le coorti sono mostrate separatamente di default. Raggruppamento per ID del modello (non aliases inferiti), configurazioni provider espandibili, modalità Instant e livelli Thinking separati, media dei punteggi validi, intervallo minimo–massimo, tempo mediano delle task superate e copertura. L’ordinamento facoltativo per media o tempo usa il migliore tra i provider della famiglia per la singola modalità scelta, non un punteggio accorpato. Il dettaglio cronologico non interpola misure mancanti. Hash/informazioni mancanti: i risultati precedenti restano consultabili isolatamente.
- **Torneo virtuale / Virtual tournament:** simulazione descrittiva, non un nuovo run. Schema 7 registra impronte delle condizioni note (versione benchmark, commit, hardware registrato, controlli, configurazione, policy, input e peso delle prove), piani task registrati e impronta della configurazione del modello/provider; non prova l’identità fisica del computer o la provenienza dei pesi di un provider che non la attesta. Raggruppa le fasi compatibili di tutti i giorni/sessioni selezionati, separate per modalità thinking e sandbox. La selezione è condivisa con Storico; i run `custom` compatibili si aggregano nello Storico ma non sostituiscono le fasi Smoke/Standard/Full. Semi d’ordine diversi sono ammessi nella simulazione descrittiva e contati visibilmente, non equivalgono a una prova statistica `compare`. Ricalcola Overall con la formula ufficiale 80/10/5/5 e un riferimento comune per caso/ripetizione in ciascuna fase, senza riutilizzare i rank pre-calcolati, considerando tutte le osservazioni complete. Limiti simulati 4 allo Standard, 2 al Full. Se presenti esiti esclusi, errori, timeout o tentativi parziali relativi alla configurazione, nessuna promozione certa; un'assenza indica una prova da completare. Varianti di fase incompatibili sospendono la simulazione. Il risultato è sempre limitato ai candidati registrati: non equivale a una classifica universale. Nessun test viene avviato dalla dashboard. Gli export schema 1–6 sono leggibili; riaprendo i report originali si ricavano i metadati schema 7 solo quando sufficienti. L'analisi avanzata mantiene i grafici e i dettagli storici originari, di natura descrittiva.

The **Session** view shows recorded Smoke/Standard/Full phases for one actual guided session or individual run, with outcomes and recorded next-stage presence. Finalist tables retain separate original cohorts. **History** defaults to **All history**; expand the selector to choose one or more days (browser local time, run completion) or sessions/runs. Choose a profile, including Custom selection (`custom`); all condition groups are shown separately by default. It groups by exact model ID or identical declared GGUF hash (presentation only, never pools provider scores), expands provider configurations, keeps Instant/Thinking levels separate, and shows valid mean, range, median passing-task duration, coverage and dated observations. Optional sorting by mean or time uses the best provider in each model group for the chosen mode, not a pooled score. Unverified legacy records are isolated. **Virtual tournament** is descriptive only: schema 7 fingerprints recorded benchmark version, commit, hardware characteristics, controls, configuration, policy, case inputs/weights and configuration identity; it cannot establish a physical machine identity or unrecorded weights provenance. It recomputes 80/10/5/5 Overall with a common reference per case/repetition within each compatible stage, includes all complete observations, separates effective sandbox and thinking levels across all selected days/sessions, counts order seeds (not a statistical `compare`), and simulates 4/2 advances. Missing, excluded, failed, or incomplete observations and incompatible stages cannot establish definite promotion. Custom runs may be aggregated within a compatible History group but never replace tournament phases. No universal winner claim, no actual benchmark execution or change to original reports. Old schema 1–6 imports remain readable; reopen original reports to extract available schema 7 metadata. Advanced analysis retains previous descriptive graphs and details.

## Sintesi dello storico / History summaries

**Dettaglio task** raggruppa le ripetizioni dello stesso caso per provider, modello e modalità thinking, anche fra profili diversi. Ogni riga conserva le misure e la provenienza del tentativo con il punteggio migliore. Passa sul punteggio o apri **Dettagli** da tastiera per leggere minimo, media aritmetica e numero di tentativi con punteggio. Il conteggio totale include anche i tentativi privi di punteggio.

**Task details** groups repetitions of the same case by provider, model, and thinking mode, including across profiles. Each row keeps the metrics and source of the highest scoring attempt. Hover over the score or open **Details** using the keyboard to read the minimum, arithmetic mean, and number of scored attempts. The total count also includes unscored attempts.

**Media migliore nei test** calcola la media dei punteggi individuali riportati su 100 per ciascuna coppia modello/provider. Ogni tentativo con punteggio valido pesa allo stesso modo, compresi quelli sotto soglia e i punteggi zero. Sono esclusi i tentativi senza punteggio e quelli esclusi per integrità. Il riquadro segue i filtri profilo, modello e ricerca; è una sintesi descrittiva, non classifica comparabile. Le prove Preliminary restano descrittive. Il numero di tentativi aiuta a leggere medie basate su gruppi di casi o condizioni differenti.

**Highest average test score** averages the individual scores on a 100-point scale for each model and provider. Every valid scored attempt has equal weight, including below-threshold scores and zeros. Unscored attempts and integrity exclusions are omitted. The card follows profile, model and search filters; it is descriptive, not a comparable ranking. Preliminary remains descriptive. The attempt count helps interpret averages drawn from different sets of cases or conditions.

## Esportazione / Exports

1. **Esporta tutti i risultati CSV** scarica i record ridotti originali, indipendentemente da vista e filtri. `record_type` distingue run, tentativo, piano senza risultato, esclusione, riga di classifica, sintesi per caso, Preliminary, Questionario, partecipante senza esito e stato di fase: filtrare `attempt` per i singoli tentativi in Excel. Campi non disponibili vuoti, non zero; non contiene log, prompt o risposte. **Esporta vista CSV** scarica le righe visibili in **Dettaglio task** con i filtri correnti. Nello Storico aggiunge massimo, minimo, media e conteggi. Il file usa UTF-8, virgole e intestazioni stabili.
2. **Esporta come sito** nel launcher locale scarica `localagent-dashboard.zip`. Lo ZIP comprende tutti i risultati ridotti caricati all’apertura. Per esportare una selezione più piccola, avvia il launcher con i run desiderati o con `--dataset` prima di scaricarlo.
3. Estrai lo ZIP e apri `index.html` per controllare i contenuti. Per pubblicarlo, copia tutti i file estratti, incluso `.nojekyll`, nella root o nella cartella `docs` del branch scelto. Nelle impostazioni **Pages** del repository seleziona **Deploy from a branch** e indica quel branch e quella cartella. Consulta la [guida GitHub Pages](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site).

1. **Export all results CSV** downloads original reduced records regardless of view and filters. `record_type` distinguishes runs, attempts, recorded plans without results, exclusions, leaderboard rows, case summaries, Preliminary, Questionnaire, participants without results and session phases; filter `attempt` for individual attempts in Excel. Missing fields are blank, not zero; no logs, prompts or answers. **Export filtered CSV** downloads the filtered rows visible in **Task details**. History adds maximum, minimum, mean, and attempt counts. The file uses UTF-8, commas, and stable column names.
2. **Export as site** in the local launcher downloads `localagent-dashboard.zip`. The ZIP includes all reduced results loaded when the launcher started. To publish a smaller selection, start the launcher with specific runs or `--dataset` before downloading.
3. Unpack the ZIP and open `index.html` to review the contents. To publish, copy all unpacked files, including `.nojekyll`, to the root or `docs` directory of the chosen branch. In the repository’s **Pages** settings, select **Deploy from a branch** and select that branch and directory. See the [GitHub Pages guide](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site).

Il sito esportato si apre anche offline da `file://`. File importati in seguito nella scheda rimangono disponibili per il CSV. Per includerli nello ZIP, apri il dataset desiderato tramite il launcher. Il sito rende visibili ID di modelli e casi, date e metriche. La pubblicazione è manuale.

The exported site also opens offline from `file://`. Files imported later into the tab remain available for CSV export. To include a dataset in the ZIP, open it through the launcher. The site exposes model and case IDs, dates, and metrics. Publication is manual.

## Generare uno snapshot locale opzionale / Generate an optional local snapshot

Questa operazione serve soltanto per aprire `dashboard/index.html` direttamente tramite `file://`; il flusso normale usa il launcher. Prima revisionare `cases/results_dashboard/fixture/dashboard-data.json`, poi eseguire:

This operation is only needed to open `dashboard/index.html` directly through `file://`; normal use goes through the launcher. First review `cases/results_dashboard/fixture/dashboard-data.json`, then run:

```bash
python3 dashboard.py --refresh-snapshot --force
node --test dashboard/tests/dashboard.test.js
```

`dashboard/data/snapshot.js` è generato localmente ed è ignorato da Git: non aggiungerlo o committarlo. Il launcher normale non esegue questa scrittura.

`dashboard/data/snapshot.js` is generated locally and ignored by Git: do not add or commit it. Normal launcher operation never performs this write.

## Risoluzione problemi / Troubleshooting

- **`index.html` non mostra dati tramite `file://` / `index.html` shows no data through `file://`**: avviare `python3 dashboard.py` oppure generare prima lo snapshot locale opzionale.
- **Il browser non si apre / The browser does not open**: usare `python3 dashboard.py --no-open` e aprire l'URL stampato.
- **La dashboard del percorso guidato non parte / Guided dashboard does not start**: usare **Ultima sessione / Latest session** nella GUI dopo aver risolto il problema locale. Da uno a quattro run disponibili vengono riutilizzati e non modificati.
- **Porta occupata / Port already in use**: omettere `--port`, usare `--port 0` o scegliere un altro numero.
- **Run ignorato / Run skipped**: verificare che la directory immediatamente sotto `results/` contenga `run.json` e `report.json` schema 2, 3 o 4 compatibili. Passarla esplicitamente per ottenere un errore dettagliato.
- **File rifiutato / File rejected**: verificare che sia un export dashboard schema 1–7 creato da `dashboard-data` o dal pulsante Esporta JSON dashboard, non un report raw, e che non superi 32 MiB.
- **Thinking non verificato / Unverified thinking**: i run precedenti alla 0.7.0 restano consultabili, ma la dashboard li segnala come legacy e non vanno usati come baseline prestazionali per run verificati.
- **Il browser limita `file://` / Browser restricts `file://`**: usare `python3 dashboard.py`; la UI resta identica e opera soltanto su loopback.

## Privacy

La dashboard non usa CDN, telemetria, API o asset remoti. Lo snapshot e gli export omettono prompt, risposte, reasoning, preflight dettagliati, comandi, log, path assoluti, evidenze di violazione ed errori liberi. Conservano però nomi modello, titoli dei casi, punteggi, tempi, stato/livello thinking, metriche e hash: revisionarli prima della condivisione.

The dashboard uses no CDN, telemetry, API, or remote asset. The snapshot and exports omit prompts, responses, reasoning, detailed preflights, commands, logs, absolute paths, violation evidence, and free-form errors. They still retain model names, case titles, scores, timings, summarized thinking status/level, metrics, and hashes; review them before sharing.

## Questionario / Questionnaire (schema 6)

La sezione Questionario mostra una tabella con copertura, risposte mancanti, troncamenti, conteggi di valutazione, tempi e token per modello. Lo schema 6 contiene questi aggregati e mantiene leggibili gli export precedenti. Domande, chiave, testo delle risposte e rubrica restano negli artefatti locali del run.

The Questionnaire section shows answer coverage, omissions, truncation, grading counts, timings, and tokens for each model. Schema 6 includes these summaries and the dashboard still reads earlier exports. Questions, answer keys, responses, and the rubric stay in the local run artifacts.

## Preliminary (schema 4)

Il quarto tab **Preliminary** raccoglie test Preliminary e Questionario senza alterare il torneo. Usa la selezione comune di giorni/sessioni e sandbox; la tabella conserva una riga per run, modello, provider, modalità e contesto, separando gli stati sandbox. Apri **Tabelle e grafici per prova** per approfondire. Nessuna media di mediane o classifica fra condizioni diverse. Il CSV completo e JSON includono anche queste prove; il CSV filtrato delle task non attribuisce loro score.

The fourth **Preliminary** tab collects Preliminary and Questionnaire separately from the tournament. It shares day/session and sandbox selection; one row per run, model, provider, mode and context preserves distinct sandbox states. Expand **Tables and charts by run** for detail. No averaging medians or ranking across conditions. Complete CSV and JSON include these measurements; filtered task CSV does not score them.


Passare anche la directory Preliminary a `python3 dashboard.py` oppure a `benchmark.py dashboard-data`. La sezione dedicata mostra mediane [min–max], metriche N/D, campioni falliti/troncati e conteggi di affidabilità, raggruppati per fase compatibile o per run, mantenendo distinte le modalità thinking. Non aggiunge punti, mappe qualità o stadi al funnel. Export 1/2/3 restano compatibili; soltanto aggregati in whitelist passano nello schema 4.

Include a Preliminary directory in `python3 dashboard.py` or `benchmark.py dashboard-data`. Its separate section shows medians [min–max], N/A telemetry, failed/truncated samples and grounding counts by compatible phase or run, with thinking modes separated. It adds no scores, quality-map points or funnel stages. Legacy exports 1/2/3 remain supported; schema 4 contains only whitelisted aggregates. See [Preliminary](QUICK-START_Preliminary.md).

Le tabelle Preliminary sono distinte e titolate «Reattività e velocità» e «Affidabilità rispetto alle fonti». La nota sui token/s E2E è sotto la prima tabella. Dati assenti sono mostrati una sola volta come Non disponibile, senza intervalli fittizi. I grafici sottostanti usano barre da zero, unità separate e valori espliciti, mantenendo run e modalità thinking distinti; gli esclusi e i valori mancanti non hanno barre numeriche. Le risposte corrette mostrano conteggi e frazioni, gli errori restano conteggi separati. Ogni riga dei grafici è accessibile da tastiera.

Preliminary tables have separate headings for responsiveness and grounding. The E2E tokens/s note follows the first table. Missing values appear once as unavailable, without fabricated ranges. Charts below use zero-based bars, separate units and explicit values, preserving run/thinking cohorts; excluded or missing measurements have no numeric bars. Correct responses show counts and fractions; error types remain separate counts. Chart rows are keyboard accessible.


Nelle tabelle Preliminary ordina prima per quota di campioni completati, poi per tempo al primo testo nella reattività o accuratezza nell’affidabilità. I grafici mettono in alto il valore migliore per la singola misura. I provider sono identificabili accanto ai modelli.

Preliminary tables order by completion share first, then time to first answer for responsiveness or accuracy for grounding. Each chart puts the best value for its metric first. Provider names identify the model’s source.
