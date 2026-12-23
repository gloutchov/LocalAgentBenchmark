# Percorso rapido guidato / Guided quick path

Questa procedura confronta i modelli di un provider locale scelto tra quelli configurati in `benchmark.json` senza richiedere di comporre comandi. Sono supportati Ollama, LM Studio, il router llama.cpp, Unsloth, Colibrì e Strata. Vedere [QUICK-START_LocalProviders.md](QUICK-START_LocalProviders.md). Dopo una conferma esplicita propone Preliminary opzionale, poi esegue `smoke` su tutti i modelli selezionati, promuove al massimo i primi quattro classificabili a `standard`, promuove al massimo i primi due a `full` e apre la dashboard ufficiale sui tre run del funnel e sull'eventuale Preliminary.

This workflow compares models from one of the local providers configured in `benchmark.json`: Ollama, LM Studio, the llama.cpp router, Unsloth, Colibrì, and Strata. See [QUICK-START_LocalProviders.md](QUICK-START_LocalProviders.md). After explicit confirmation it optionally runs Preliminary, then runs `smoke` on every selected model, promotes up to four rankable models to `standard`, up to two to `full`, and opens the official dashboard on the three funnel runs plus optional Preliminary.

In **Selezione libera**, premi **Questionario…** per avviare il Questionario. Se vuoi eseguire solo il questionario, apri **Prove** e usa **Deseleziona**, poi **Usa la selezione**. I casi che lasci spuntati vengono eseguiti dopo il questionario. Il nome del file appare nella conferma. **Rimuovi questionario** ripristina la scelta del Preliminary sintetico nel pannello Prove. [Guida al formato e ai risultati](QUICK-START_Preliminary.md#questionario--questionnaire)

In **Custom selection**, click **Questionnaire…** to run the Questionnaire. For a questionnaire-only run, open **Tests**, click **Clear selection**, then **Use selection**. Any cases you leave checked run afterwards. The confirmation shows the filename. **Remove questionnaire** restores the synthetic Preliminary option in the Tests panel. [Input and results guide](QUICK-START_Preliminary.md#questionario--questionnaire)

## Requisiti / Requirements

- checkout sorgente completo di LocalAgent Benchmark 0.21.0;
- Python 3.10 o successivo con Tkinter;
- Git;
- provider locale configurato su loopback con almeno un modello tool-capable;
- Pi disponibile come `pi`; compatibilità verificata durante il rilevamento e prima di ogni fase;
- `AGENTS.md`, `.gitignore`, manifesti, prompt, fixture, grader e rubriche selezionati puliti rispetto a Git.

The source checkout, Python 3.10+ with Tkinter, Git, a configured loopback model server, Pi passing the startup compatibility check, and clean protected benchmark inputs are required. No third-party Python package is added.

Su macOS, se il comando `pi` di default si arresta all'avvio perché Node non espone `enableCompileCache`, la GUI prova Node 24 di Homebrew se è già installato. Il percorso usa quel runtime dopo aver verificato l'avvio di Pi, poi esegue il consueto controllo contrattuale.

On macOS, if the default `pi` command fails to start because Node lacks `enableCompileCache`, the GUI tries the installed Homebrew Node 24. It checks that Pi starts with that runtime and then runs the usual Pi contract check.

## Elenco dei provider / Provider list

Le colonne **Provider** e **Disponibilità** indicano l'origine e i modelli da caricare. Per scegliere modelli di uno o più provider, usa la selezione multipla o **Seleziona tutti**. Con `python3 guided_benchmark.py` la configurazione standard controlla Ollama (11434), LM Studio (1234), Unsloth (8888), llama.cpp (8080) e Colibrì (8000) su loopback. La finestra di conferma indica i provider selezionati. Lo stato segnala quelli indisponibili. Usa `additional_providers` per aggiornare le porte applicabili.

The **Provider** and **Availability** columns identify the source and the models that need loading. Use multi-select or **Select all** to choose models from one or several providers. With `python3 guided_benchmark.py`, the default configuration checks Ollama (11434), LM Studio (1234), Unsloth (8888), llama.cpp (8080), and Colibrì (8000) on loopback. The confirmation dialog lists the selected providers. Unavailable providers appear in the status area. Set any custom alternative ports under `additional_providers`.

## Unsloth nel percorso guidato / Unsloth in guided mode

Configurare una voce con `kind: "unsloth"`, un URL HTTP loopback e `credential_ref` come descritto nella [guida provider](QUICK-START_LocalProviders.md#unsloth). Prima del rilevamento caricare manualmente un GGUF locale e predisporre nel portachiavi una chiave Unsloth con accesso `inference`. La GUI legge soltanto la credenziale esistente: non chiede la chiave in una finestra, non eredita `--credential-prompt` e non salva segreti nelle preferenze. Se il portachiavi manca o l'accesso è negato, correggere la configurazione prima di riprovare oppure usare la CLI con prompt esplicito. I modelli devono rimanere caricati durante le fasi; caricamento/scaricamento e reset della cache sono manuali. Nessun warmup viene descritto come avvio a freddo.

Configure an entry with `kind: "unsloth"`, an HTTP loopback URL and `credential_ref` as described in the [provider guide](QUICK-START_LocalProviders.md#unsloth). Before discovery, manually load a local GGUF and place an Unsloth key with `inference` access in the OS credential store. The GUI only reads an existing credential: it has no key-entry dialog, does not inherit `--credential-prompt`, and never stores secrets in preferences. Resolve missing/denied credential-store access before retrying, or use the explicit CLI prompt. Keep models loaded throughout the phases; loading, unloading and cache reset are manual. Warmup does not certify a cold start.

Nel catalogo Colibrì usa il server `coli serve` con un solo modello chat residente. Imposta la finestra dichiarata, seleziona **Thinking off** e **Sandbox required** e verifica il modello con la [guida Colibrì](QUICK-START_LocalProviders.md#colibrì).

For Colibrì discovery, use `coli serve` with one resident chat model. Use the advertised context window, select **Thinking off** and **Sandbox required**, and follow the [Colibrì guide](QUICK-START_LocalProviders.md#colibrì).

Per Strata, carica il modello nell’app e copia l’indirizzo mostrato in **Serving**. Seleziona **Thinking off** e aggiorna la lista dei modelli. [Configurazione Strata](QUICK-START_LocalProviders.md#strata)

For Strata, load the model in the app and copy the address shown in **Serving**. Select **Thinking off** and refresh the model list. [Strata setup](QUICK-START_LocalProviders.md#strata-setup)

[Confronta i modelli Colibrì e Unsloth uno alla volta / Compare Colibrì and Unsloth models one at a time](QUICK-START_Colibri-Unsloth.md).

## Avvio con doppio clic / Double-click launch

- **macOS:** aprire `launchers/LocalAgent-Benchmark.command`. Se Finder mostra un avviso per uno script sorgente non firmato, usare il menu contestuale **Apri** dopo aver verificato il checkout.
- **Windows 10/11:** aprire `launchers\LocalAgent-Benchmark.cmd`. Il launcher prova prima `py -3`, poi `python`; una finestra console può restare dietro alla GUI e mostrare soltanto eventuali errori di avvio.
- **Linux:** aprire `launchers/LocalAgent-Benchmark.sh`. Il comportamento del doppio clic dipende dal file manager; scegliere **Esegui** quando viene chiesto. Non viene distribuito un pacchetto desktop nativo.

On macOS open `launchers/LocalAgent-Benchmark.command`; on Windows open `launchers\LocalAgent-Benchmark.cmd`; on Linux open `launchers/LocalAgent-Benchmark.sh` and choose **Run** if the file manager asks. These are thin source launchers, not signed binaries or installers.

Chi preferisce un launcher già installato dal pacchetto Python può avviare `localagent-benchmark-guided`; non è necessario per il normale checkout sorgente.

An installed source package also exposes `localagent-benchmark-guided`; it is not required for a normal source checkout.

## Prima della conferma / Before confirmation

La finestra esegue i controlli equivalenti a `doctor`, rileva i modelli dal provider configurato e mostra:

- nome, dimensione e capability thinking nota dei modelli locali;
- modelli selezionati, inizialmente tutti;
- scelta tra **Torneo** (profili `smoke` → `standard` → `full`, limiti `4` → `2`) e **Selezione libera**;
- due toggle per scegliere thinking `off`/`medium` e sandbox `audit`/`required`, più timeout e warmup da `benchmark.json`;
- un avviso che la durata dipende da modelli, hardware e casi e non è garantita.

Fare clic sull'intestazione modello, dimensione o thinking per ordinare la tabella; un secondo clic inverte l'ordine e la freccia mostra la direzione attiva. La selezione resta invariata durante il riordino.

Il toggle **Thinking** spento richiede `off`, acceso richiede `medium`; non c'è fallback automatico. Il toggle **Sandbox** spento usa solo l'audit senza isolamento OS; acceso richiede un backend OS applicabile e interrompe l'avvio se manca. Le scelte sono mostrate prima della conferma, valgono per tutta la sessione e vengono registrate nel manifesto. Nella dashboard, **Dettaglio task** elenca separatamente i modelli esclusi prima delle task per thinking osservato con `off` e quelli esclusi dopo tentativi fuori workspace/rete o altre violazioni; la riga indica se la sandbox OS era applicata. Un'esclusione non dimostra da sola che il sistema operativo abbia bloccato l'azione.

The window performs the equivalent of `doctor`, detects models from the configured provider, and displays the selected models, Tournament or Custom selection, thinking mode, sandbox, timeout, and warmup. Click the model, size, or thinking column heading to sort it; a second click reverses the order and the arrow shows the active direction. Selection is preserved while sorting. The benchmark starts only after confirmation.

Il timeout mostrato è per **singola task** (`defaults.timeout_seconds`, default 1.200 secondi), non per l'intera sessione; controllo Pi, preflight e warmup hanno limiti propri. Per limitare un primo test, selezionare un modello e ridurre il valore in `benchmark.json` prima di aprire la GUI. Su Windows, alla scadenza vengono terminati anche i processi Pi/Node figli e l'attesa dell'output è limitata; AppContainer `required` concede al watchdog esterno fino a 300 secondi aggiuntivi.

The displayed timeout is **per task** (`defaults.timeout_seconds`, 1,200 seconds by default), not for the whole session; the Pi contract, preflight, and warmup have their own limits. For a shorter first test, select one model and lower this setting in `benchmark.json` before starting the GUI. On Windows, expiry also terminates Pi/Node child processes and bounds output collection; `required` AppContainer allows the outer watchdog up to 300 additional seconds.

The **Thinking** toggle selects `off` or `medium` without automatic fallback. The **Sandbox** toggle selects audit only, without OS isolation, or `required`, which stops before a run if no applicable OS backend is available. Both choices apply to the entire session and are recorded in the session manifest. In the dashboard, **Task details** lists preflight thinking exclusions and workspace/network integrity exclusions separately from executed tasks, with the effective sandbox status. An exclusion alone does not prove that the OS blocked the action.

Lingua e tema seguono il sistema per default. Gli override vengono salvati soltanto in `.localagent-benchmark/guided-preferences.json`, dentro la root e ignorato da Git.

Language and theme follow the operating system by default. Overrides are stored only in `.localagent-benchmark/guided-preferences.json` inside the project root and ignored by Git.

Nel tema scuro, i selettori di lingua e tema, i modelli selezionati, i pulsanti disabilitati e la barra di avanzamento usano colori coordinati con contrasto leggibile. La barra avanza per le task completate all'interno di ogni fase e arriva al termine della fase dopo la verifica degli artefatti.

In dark mode, the language and theme selectors, selected models, disabled buttons, and progress bar use readable contrasting colors. The bar advances for completed tasks within each stage and reaches the stage boundary after its artifacts are validated.

## Selezione libera / Custom selection

1. Scegli i modelli e seleziona **Selezione libera**. Apri **Prove**.
2. Leggi le descrizioni e spunta le prove da eseguire. **Smoke**, **Standard** e **Full** impostano i casi dai profili di `benchmark.json`. La spunta di **Preliminary** è indipendente dai preset. Puoi usarla anche come unica prova. Usa `Tab` per spostarti e `Spazio` per cambiare le spunte.
3. Seleziona **Usa la selezione**. Avvia il percorso e controlla i casi e i provider nella conferma. La coda usa gli stessi casi su ogni modello idoneo. La dashboard mostra l’elenco selezionato e gli esiti. La sessione esegue Preliminary per primo, quando selezionato. I controlli obbligatori valgono anche per i casi successivi.

1. Choose models and select **Custom selection**. Open **Tests**.
2. Read the descriptions and check the tests to run. **Smoke**, **Standard**, and **Full** set case checkboxes from the profiles in `benchmark.json`. **Preliminary** has an independent checkbox and can run on its own. Adjust any checkbox with `Tab` and `Space`.
3. Choose **Use selection**. Start the session and review cases and providers in the confirmation. The queue runs the same cases on each eligible model. The dashboard lists the selection and outcomes. The session runs Preliminary first when selected. Mandatory checks also apply to the following cases.

Lo stesso flusso è disponibile da CLI per uno o più modelli. Sostituisci gli ID di esempio con quelli del tuo catalogo.

The CLI offers the same workflow with one or more models. Replace the example model IDs with your own.

```sh
python3 benchmark.py session --model ollama=local-coder --profile preliminary
python3 benchmark.py session --model ollama=local-coder --cases targeted_patch thinking_challenge --preliminary
python3 benchmark.py session --model ollama=local-coder --model lmstudio=local/coder --cases thinking_challenge --seed 20
```

Il manifesto `guided-run.json` registra la selezione e lo snapshot condiviso. Un modello temporaneamente indisponibile rimane visibile tra gli esiti. Se lo snapshot cambia, la sessione si interrompe. **Ultima sessione** rilegge gli esiti disponibili.

The `guided-run.json` manifest records the selection and shared snapshot. An unavailable model remains visible in the outcomes. A snapshot change aborts the session. **Latest session** reads the available outcomes.

## Selezione e risultati / Selection and results

Il flusso non ricalcola la classifica: usa nell'ordine la `leaderboard` già prodotta dal report ufficiale. Modelli esclusi per integrità, controllo thinking non verificato, incompletezza o task fallita non vengono promossi. Una task fallita esclude il solo modello interessato quando il report della fase è completo e compatibile; gli altri continuano. Se i classificabili sono meno di quattro o due, proseguono tutti quelli disponibili; se non ne resta nessuno, il percorso si ferma senza trasformare un fallimento in successo.

The flow does not reimplement ranking: it consumes the official report `leaderboard` in its existing order. Integrity exclusions, unverified thinking controls, incomplete models, and failed tasks never become successful promotions. A failed task excludes only its model when the stage report is complete and compatible, allowing other valid models to continue. Fewer candidates simply means a smaller next stage.

Ogni sessione crea una directory simile a:

```text
results/guided-YYYYMMDD-HHMMSS-XXXXXX/
├── guided-run.json
├── smoke/
├── standard/
└── full/
```

`guided-run.json` registra modelli scoperti e selezionati, impostazioni effettive, seed base e di fase, directory, graduatorie, esclusioni e transizioni. I tre run conservano i normali `run.json`, `report.json`, `REPORT.md` e artefatti per task. Tutto può contenere nomi modello, path, output e altri dati locali sensibili: non condividere `results/` senza revisione.

The session manifest records discovery, selection, effective settings, seeds, directories, leaderboards, exclusions, and transitions. Normal raw run artifacts remain local and potentially sensitive.

## Annullamento, ripresa e dashboard / Cancellation, recovery, and dashboard

Il pulsante **Annulla / Cancel** chiede conferma, termina il runner e i suoi processi figli e conserva gli artefatti completati o diagnosticabili. Una sessione interrotta non viene ripresa né promossa parzialmente: correggere il problema e avviare una nuova sessione.

**Cancel** asks for confirmation, stops the runner process tree, and preserves completed or diagnostic artifacts. Interrupted sessions are not resumed or partially promoted; fix the issue and start a new session.

Al completamento viene validato in memoria il dataset ridotto dei tre run e viene avviata la dashboard ufficiale su `127.0.0.1`. Se il funnel si ferma, **Ultima sessione / Latest session** può usare da uno a quattro run già disponibili e mostrare i risultati parziali senza reinterpretarli come completamento. Funziona anche dopo aver riaperto la GUI e non riesegue il benchmark. La dashboard non è la dashboard candidata del profilo `showcase`.

After completion the reduced three-run dataset is validated in memory and the official loopback dashboard is launched. If the funnel stops, **Latest session** can reuse one to four available runs and show partial results without presenting them as a completed funnel. It also works after restarting the GUI and never reruns models.

Dopo un riavvio, **Ultima sessione** cerca la sessione guidata più recente con risultati nella cartella configurata. Se la sessione manca o non è apribile, si apre la finestra di sistema. Usa **Apri resoconto…** per scegliere direttamente un `guided-run.json` precedente o il `report.json` di un singolo run. Seleziona un file nella cartella del progetto. Questi controlli funzionano senza avviare un test.

After a restart, **Latest session** looks for the latest guided session with results in the configured directory. If the session is missing or cannot be opened, the system file picker opens. Use **Open report…** to select an earlier `guided-run.json` or a single run’s `report.json`. Select a file inside the project directory. These controls work without starting a benchmark.

**Storico benchmark** apre in una pagina i run locali e le sessioni precedenti con risultati utilizzabili, anche da giornate diverse. La dashboard indica il periodo e conserva l’origine dei risultati. Nella sezione multiprovider il lato sinistro mostra gli esiti positivi e il lato destro distingue task fallite, integrità non verificata e altre cause. Su finestre strette le due viste sono in colonna.

**Benchmark history** opens usable local results and previous sessions from multiple days on one page. The dashboard shows the date range and retains each result’s source. In the multi-provider section, successful outcomes are on the left. The right distinguishes failed tasks, unverified integrity and other outcomes. Narrow windows stack the two views.

## Configurazione / Configuration

Il percorso usa `benchmark.json` come fonte unica. La sezione dedicata è:

```json
"guided": {
  "profiles": ["smoke", "standard", "full"],
  "promotion_limits": [4, 2],
  "preferences_file": ".localagent-benchmark/guided-preferences.json"
}
```

I profili devono restare esattamente nell'ordine indicato, i limiti devono essere interi positivi decrescenti e nessun profilo guidato può includere `results_dashboard`. Provider/endpoint, Pi, thinking, retry, timeout, warmup, sandbox e directory risultati continuano a provenire dalle rispettive sezioni centrali. Il percorso guidato rifiuta endpoint non locali e non applica fallback silenziosi.

Profiles must remain in the listed order, promotion limits must be descending positive integers, and guided profiles cannot include `results_dashboard`. All other effective settings come from the central configuration. Non-local provider endpoints and silent fallback are rejected.

## Cosa non esegue / What it does not run

Il Torneo usa soltanto smoke, standard, full e l’eventuale Preliminary. La Selezione libera usa le prove confermate, incluso Preliminary quando selezionato. I due flussi applicano gli stessi controlli su preflight, snapshot, sandbox, audit, warmup e scoring. La fixture della finalissima resta soggetta ai controlli degli input tracciati.

Tournament uses smoke, standard, full and optional Preliminary. Custom selection uses the confirmed tests, including Preliminary when selected. Both apply the same preflight, snapshot, sandbox, audit, warmup, and scoring checks. The showcase fixture remains subject to tracked-input checks.

## Risoluzione problemi / Troubleshooting

- **Tkinter non disponibile / Tkinter unavailable:** installare una distribuzione Python che includa Tk; i launcher sorgente non scaricano componenti.
- **Provider non raggiungibile / Provider unavailable:** avviare il server selezionato e usare un endpoint loopback in `benchmark.json`.
- **Nessun modello / No models:** rendere disponibile almeno un modello tool-capable nel provider, poi scegliere **Rileva di nuovo / Detect again**.
- **Pi non disponibile o versione errata / Pi missing or wrong version:** verificare che `pi` sia nel `PATH` del launcher grafico e leggere il controllo fallito; Pi 0.85.1 è la versione di riferimento verificata.
- **Input protetti sporchi / Dirty protected inputs:** revisionare e committare legittimamente le modifiche prima del benchmark; non aggirare il preflight.
- **Sandbox required non disponibile / required sandbox unavailable:** installare/configurare il backend previsto oppure cambiare consapevolmente `benchmark.json`; non avviene alcun downgrade automatico.
- **Task fallita o fase incompleta / Failed task or incomplete stage:** consultare la directory mostrata e i report; il funnel non prosegue.
- **Dashboard non avviabile / Dashboard cannot start:** chiudere eventuali processi locali in conflitto e usare **Ultima sessione**; i run non vengono ricreati.
- **Durata elevata / Long duration:** è normale con molti modelli. Il funnel limita le fasi più costose, ma non garantisce un tempo massimo complessivo.

## Privacy e distribuzione / Privacy and distribution

La GUI non introduce telemetria, CDN o chiamate Internet. Gli endpoint applicativi sono i provider configurati e la dashboard su loopback. I processi ricevono argomenti strutturati, non comandi shell interpolati. Non vengono cancellati automaticamente run precedenti.

The GUI adds no telemetry, CDN, or Internet call. Its application endpoints are the local model provider and the loopback dashboard. Child processes receive structured arguments rather than interpolated shell commands, and prior runs are never deleted automatically.

La release 0.11.0 distribuisce questi launcher come file sorgente nel repository e negli archivi sorgente generati da GitHub. Non promette installer, app bundle, eseguibili firmati o artifact binari multipiattaforma.

Release 0.11.0 distributes these launchers as source files in the repository and GitHub-generated source archives. It does not claim to provide installers, signed app bundles, executables, or cross-platform binary artifacts.

## Preliminary opzionale / Optional Preliminary

Prima di smoke, il toggle Preliminary esegue sui modelli selezionati misure descrittive di reattività e affidabilità su fonti sintetiche. È attivo nella nuova configurazione e può essere disattivato prima di avviare. Le promozioni restano soltanto smoke → standard → full; la dashboard può ricevere quattro directory distinte, con Preliminary fuori dal funnel e dalle classifiche. Errori descrittivi non escludono modelli, i controlli obbligatori sì.

Before smoke, optionally run descriptive responsiveness and synthetic-source grounding probes on all selected models. The new configuration enables this toggle; disable it before starting to skip it. Promotions remain smoke → standard → full. The dashboard may receive four distinct directories; Preliminary stays outside rankings and funnel. Descriptive errors do not exclude models; mandatory control failures do. See [Preliminary](QUICK-START_Preliminary.md).

Le dimensioni GUI sono centralizzate in `guided.window_size` (900×720) e `guided.minimum_size` (760×720). La tabella scorrevole si adatta all’altezza disponibile e lascia spazio ai pulsanti in fondo. I file legacy senza queste opzioni usano gli stessi valori. / GUI dimensions are configured by `guided.window_size` (900×720) and `guided.minimum_size` (760×720). The scrollable table adapts to the available height and leaves room for the action buttons. Legacy configurations use the same defaults.


## Sessione multiprovider / Multi-provider session

Avvia almeno due dei provider elencati in `provider` e `additional_providers`. Avvia dalla GUI con una sola conferma oppure da terminale. Sostituisci gli identificativi dell'esempio con quelli esposti dai tuoi server.

Start at least two of the providers listed under `provider` and `additional_providers`. Confirm once in the GUI or start from the terminal. Replace the example identifiers with those advertised by your servers.

```bash
python3 benchmark.py session --model ollama=qwen3.5:9b --model lmstudio=local/coder --seed 17
```

- La coda avanza in sequenza per provider. Per i provider che caricano modelli su richiesta, le promozioni riusano la classifica di ciascun run. Unsloth e Colibrì eseguono ciascun modello residente nel proprio percorso. Gli ID uguali di provider diversi restano distinti.
- Per Unsloth e Colibrì, **Da caricare** identifica modelli aggiunti esplicitamente con `provider.model_files` o `provider.colibri.model_bundles`. Quando la coda lo richiede, carica il modello nella sua app o nel suo server, poi premi **Verifica e riprendi** o Invio nel terminale. `guided.model_wait_timeout_seconds` imposta l'attesa (300 secondi per default). In modalità non interattiva, i modelli che richiedono un intervento vengono esclusi.
- `--profile smoke` esegue solo lo smoke. Per il funnel completo, `--preliminary` aggiunge le misure descrittive. `--no-open` conserva il manifesto per aprire la dashboard in seguito. Il codice CLI è 0 per una sessione completa, 1 con esclusioni, 2 per un errore di avvio o di sessione e 130 in caso di annullamento.
- Il manifesto è `results/guided-multi-…/guided-run.json`. Nella GUI usa **Ultima sessione** oppure esegui `python3 dashboard.py --session PERCORSO_MANIFESTO`.

- The queue runs providers sequentially. For providers that load models on demand, promotion follows each run's official leaderboard. Unsloth and Colibrì run each resident model in its own funnel. Identical IDs from different providers stay distinct.
- For Unsloth and Colibrì, **Needs loading** identifies models explicitly declared in `provider.model_files` or `provider.colibri.model_bundles`. When the queue pauses, load the model in its app or server, then select **Verify and resume** or press Enter in the terminal. `guided.model_wait_timeout_seconds` controls the wait (300 seconds by default). Non-interactive execution excludes models that need manual action.
- `--profile smoke` runs smoke only. Use `--preliminary` to include descriptive measurements in the full funnel. `--no-open` keeps the manifest for later viewing. CLI exit codes are 0 for completion, 1 with exclusions, 2 for startup or session failure, and 130 for cancellation.
- Find the manifest at `results/guided-multi-…/guided-run.json`. Use **Latest session** in the GUI or run `python3 dashboard.py --session MANIFEST_PATH`.
