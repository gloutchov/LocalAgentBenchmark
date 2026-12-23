# Preliminary — reattività e affidabilità / responsiveness and grounding

<a name="preliminary-2--questionario-locale--local-questionnaire"></a>

## Questionario / Questionnaire

**Italiano.** Crea `questions/Domande.txt` nella root del progetto. Scrivi da 1 a 100 domande in UTF-8. Inizia ogni domanda al margine sinistro con il suo numero in ordine crescente, seguito da `.` o `)` e da uno spazio. Titoli e righe di continuazione possono restare nel testo. Il file può occupare al massimo 64 KiB.

```text
1. Quanto fa 6 × 7?

2. Descrivi due modi per conservare i libri
   in una biblioteca pubblica.
```

Per valutare automaticamente la prima domanda, crea il file facoltativo `questions/Domande.answers.json` accanto al testo. Elenca le varianti accettate per numero di domanda. Nell'esempio la prima domanda è oggettiva e la seconda è aperta.

```json
{"1": ["42", "quarantadue"]}
```

Il confronto ignora maiuscole e differenze di spaziatura. Per tutte le domande senza chiave si usa una rubrica manuale con correttezza, completezza e chiarezza. Ogni modello riceve una richiesta nuova dopo preflight e warmup. Il runner registra risposte vuote o mancanti, formato non valido e troncamento segnalato dal provider. In caso di troncamento conta le risposte JSON già complete che riesce a recuperare. I token mancanti nel resoconto del provider sono indicati come N/D. La richiesta usa `defaults.max_tokens`, il timeout generale fino a 1.200 secondi o il `--timeout` esplicito, e i limiti di streaming della configurazione `preliminary`.

```bash
python3 benchmark.py run --profile preliminary --models NOME_MODELLO --questionnaire questions/Domande.txt
python3 benchmark.py session --model ollama=NOME_MODELLO --questionnaire questions/Domande.txt
```

Nel Percorso Rapido scegli **Selezione libera**, poi **Questionario…**. Il questionario prende il posto del Preliminary sintetico per quella selezione. Puoi abbinarlo ai casi. Scegli esplicitamente il file da inviare all'endpoint loopback configurato e usa un provider locale di cui ti fidi. Le copie congelate stanno in `benchmark-context/questionnaire/` e le risposte con rubrica in `questionnaire-private/` sotto i risultati. Il report e la dashboard espongono solo esiti, tempi, token e conteggi. La rubrica resta locale e non alimenta la classifica.

**English.** Create `questions/Domande.txt` in the project root. Write 1 to 100 UTF-8 questions. Start each question at the left margin with its number in ascending order, followed by `.` or `)` and a space. Section headings and continuation lines can stay in the text. The file limit is 64 KiB.

To grade an objective question, create the optional `questions/Domande.answers.json` file alongside it. List accepted variants by question number, as in the example above. Matching ignores case and whitespace differences. Questions without a key use a manual rubric for accuracy, coverage, and clarity. Each model gets one fresh request after preflight and warmup. The runner records omissions, empty answers, invalid format, and provider-reported truncation. For a truncated output, it counts any complete JSON answers it can recover. Token counts are N/A when the provider omits them. The request uses `defaults.max_tokens`, the general timeout up to 1,200 seconds or explicit `--timeout`, and the `preliminary` streaming limits.

In the guided launcher, choose **Custom selection**, then **Questionnaire…**. The questionnaire takes the place of synthetic Preliminary for that selection. You can combine it with selected cases. Select the file you intend to send to the configured loopback endpoint and use a local provider you trust. Frozen inputs live in `benchmark-context/questionnaire/` and answers and rubrics in `questionnaire-private/` under results. The report and dashboard show only outcomes, timings, tokens, and counts. The rubric stays local and has no effect on the ranking.

## Preliminary sintetico / Synthetic Preliminary

## Italiano

Preliminary è un profilo autonomo descrittivo introdotto nella versione 0.14.0. Non produce punteggi, classifiche o promozioni. Il funnel ufficiale rimane smoke → standard → full.

Dalla root di un checkout con input committati:

```sh
python3 benchmark.py run --profile preliminary --models NOME_MODELLO --thinking off --sandbox required --seed 42
python3 benchmark.py report results/NOME_RUN
python3 dashboard.py results/NOME_RUN
```

`audit` è una scelta esplicita alternativa a `required`, senza isolamento OS. Anche Preliminary esegue il gate contrattuale Pi, il probe della sandbox selezionata, discovery, fingerprint, preflight thinking, snapshot e controlli di integrità. Le misure successive sono richieste HTTP host al solo endpoint loopback configurato, senza Pi, strumenti o accesso del modello al filesystem: il backend sandbox registrato riguarda il gate Pi, non le sonde HTTP. Non si eseguono download, chiamate Internet o valutazioni tramite altri LLM.

Nel percorso rapido il toggle **Preliminary: reattività e affidabilità** è inizialmente attivo nel nuovo `benchmark.json`; può essere disattivato prima dell'avvio. I vecchi file di configurazione senza questa opzione conservano il percorso a tre fasi. Il manifesto guidato registra la scelta. La fase descrive tutti i modelli selezionati; lentezza, risposte sbagliate, errori di protocollo della risposta e fallimenti delle singole misure non determinano promozioni. Soltanto i controlli obbligatori non validi escludono il modello. Lo smoke riparte con i propri preflight e warmup, richiedendo unload quando supportato; non eredita conversazioni dalla fase precedente. Unsloth conserva i GGUF già caricati: il lifecycle è manuale e le cache del runtime possono persistere.

Con Colibrì, Preliminary usa il modello chat residente tramite il gateway locale. La cache KV resta sotto il controllo del server. Vedere la [guida Colibrì](QUICK-START_LocalProviders.md#colibrì).

La 0.15.0 estende lo stesso percorso a Unsloth: la chiave resta nel gateway host e gli strumenti server sono disabilitati. Da CLI usare `python3 benchmark.py --credential-prompt run --profile preliminary --models NOME_MODELLO --thinking off --sandbox required` per un inserimento della chiave valido soltanto per quel processo; la GUI richiede il portachiavi. Ogni POST Unsloth include due controlli policy/modelli del gateway, conteggiati nel primo testo e nella durata/token/s E2E; i preflight e warmup separati restano esclusi dalle metriche delle task. Il timeout del gateway in `provider.transport.timeout_seconds` è distinto dal timeout delle sonde; non aumentare automaticamente i limiti dopo un fallimento. Vedere la [guida provider](QUICK-START_LocalProviders.md#unsloth).

### Misure

La suite versionata `preliminary/suite.json` comprende due contesti, breve e lungo, e 16 quesiti indipendenti: 8 con risposta presente, 4 con informazione assente, 4 con premessa falsa. Per impostazione iniziale si eseguono tre ripetizioni per contesto e una prova per quesito: **22 richieste per modello**, oltre ai controlli e al warmup. Modelli lenti possono richiedere diversi minuti; non è una stima della durata delle task di coding.

- **Primo testo (s):** dall'invio HTTP al primo testo visibile della risposta, escludendo campi e tag reasoning riconosciuti. Un output privo di risposta ha valore N/D.
- **Durata (s):** intera richiesta in streaming fino alla conclusione. Include attesa, elaborazione input e reasoning.
- **Token/s E2E:** token output dichiarati dal provider divisi per durata completa. Include reasoning quando incluso nel conteggio del provider; non è velocità pura di decode e non si ricava dividendo token per il tempo delle task agentiche.
- **Decode token/s:** valore `timings.predicted_per_second` soltanto se fornito dal provider. Le altre API possono lasciarlo N/D; non si simula una misura equivalente.
- **Pausa max (s):** massimo intervallo osservato fra eventi di testo visibile ricevuti dal client. Può risentire del buffering e non è latenza per singolo token.

Tempi e timeout usano un contatore monotono ad alta risoluzione, anche su Windows, per misurare correttamente richieste più brevi di un tick dell'orologio di sistema.

Report e dashboard mostrano mediane e, per primo testo e token/s E2E, intervallo minimo–massimo. I singoli campioni sono in `run.json`. Non si stimano percentili affidabili da tre ripetizioni. Le sonde di generazione possono raggiungere intenzionalmente il budget di token; questo non è un fallimento tecnico. Campioni falliti e risposte troncate sono contati esplicitamente; non sono sostituiti da zero. Le metriche disponibili derivano dai soli campioni completati che le espongono. Confrontare hardware, quantizzazione, versione provider, context window, temperature, lunghezza effettiva degli output e modalità thinking compatibili. Tokenizer differenti rendono il token/s una misura specifica del modello/runtime.

La sequenza di modelli e sonde è registrata con `--seed`; ogni richiesta contiene un identificativo deterministico diverso e usa una conversazione nuova. Questo riduce il riuso dei prefissi fra ripetizioni, ma non svuota o certifica le cache interne del runtime. Le misure sono **successive al preflight**, con unload e warmup registrati; non sono presentate come avvii a freddo verificati. Un warmup viene eseguito per cambio modello quando abilitato. Per i provider con unload verificabile, lo scaricamento viene richiesto al termine anche dopo errori, prima del passaggio allo smoke. Unsloth mantiene il modello residente: il report deve distinguere lifecycle manuale da unload riuscito.

### Affidabilità rispetto alle fonti

Il modello deve rispondere nel protocollo JSON richiesto (`status`, `value`), senza spiegazioni. Lo stesso documento sintetico accompagna ciascuna domanda: nessuna dipendenza dalla conoscenza generale o da altri quesiti. Il grader confronta categoria e valore attesi; non valuta né premia la catena di pensiero.

Un valore fattualmente corretto con categoria JSON errata è un errore di classificazione, non una risposta inventata. Si registrano separatamente risposte note corrette, informazioni mancanti riconosciute, premesse corrette, risposte non supportate a domande mancanti/con premessa falsa, astensioni inutili su domande rispondibili, errori residui, risposte non valutabili e fallimenti tecnici. Risposte non JSON o troncate sono non valutabili, non automaticamente allucinazioni. Un modello che dice sempre “non lo so” non ottiene successo sulle domande note o con premessa falsa. Questi conteggi descrivono soltanto questa batteria controllata, non un tasso generale di allucinazioni.

### Configurazione e output

La sezione `preliminary` di `benchmark.json` configura percorso suite confinato, ripetizioni (2–20), max token (64–8192), timeout per richiesta (10–1200 s), limite totale risposta e limite evento. `--repetitions` e `--timeout` sovrascrivono ripetizioni e timeout; `--cases` non è accettato con questo profilo. Non sono ammessi retry automatici o fallback thinking. I parametri della fase sono registrati nel manifesto; la suite è copiata e hashata insieme alla policy e alle istruzioni. Input sporchi/non tracciati o snapshot mutato fanno fallire i controlli. Non modificare la suite durante un run.

Ogni run ha `run.json`, `report.json`, `REPORT.md` e `benchmark-context/`. Le osservazioni locali includono risposte finali dei quesiti e soli metadati di errore; i campi reasoning e i tag `<think>` riconosciuti vengono scartati prima della persistenza. La rimozione non dimostra l'assenza di reasoning non dichiarato dal provider. Non vengono prodotti `result.json` di task agentiche. Output confinato alla root del progetto, senza sovrascrivere run esistenti. Il client rifiuta proxy, redirect, endpoint remoti, stream incompleti, eventi malformati, payload eccessivi e timeout; non salva body HTTP di errore.

`dashboard-data` esporta in schema 4 soltanto aggregati esplicitamente autorizzati da `run.json` e `report.json`; schema 1/2/3 e snapshot precedenti restano leggibili. Non esporta suite, prompt, risposte, reasoning, eventi raw, path o errori liberi. Preliminary è separato per run/thinking, fuori dal funnel e dalle mappe qualità/efficienza. `compare` rifiuta questo profilo, evitando classifiche statistiche implicite. La dashboard resta offline e lo snapshot locale è opzionale, ignorato da Git e generato soltanto con il comando esplicito documentato nella guida Dashboard.

## English

Preliminary is an independent descriptive profile introduced in 0.14.0. It creates no scores, rankings or promotions. The official funnel remains smoke → standard → full.

Run the commands above from a checkout with committed inputs, replacing the model and result-directory names. `audit` is an explicit alternative to `required`, without OS isolation. Preliminary retains the Pi contract gate, selected sandbox probe, discovery, fingerprints, thinking preflight, snapshot and integrity checks. Subsequent measurements are host HTTP calls to the configured loopback endpoint, without Pi, tools or model filesystem access: recorded sandbox enforcement applies to the Pi gate, not HTTP probes. There are no downloads, Internet requests or external LLM judges.

The quick path initially enables **Preliminary: responsiveness and grounding** in the new configuration. Turn it off before starting to retain the three-stage path. Legacy configurations without the option retain their previous behavior. The guided manifest records the choice. Slowness, incorrect answers, answer-protocol errors and individual measurement failures do not select or promote models. Mandatory control failures still exclude a model. Smoke performs its own preflight and warmup, requesting unload when supported, with no conversation inherited from Preliminary. Unsloth keeps already-loaded GGUF models resident: lifecycle is manual and runtime caches may persist.

With Colibrì, Preliminary uses the resident chat model through the host gateway. KV caching remains under server control. See the [Colibrì guide](QUICK-START_LocalProviders.md#colibrì).

Version 0.15.0 extends the same flow to Unsloth: the key stays in the host gateway and server-side tools are disabled. For a key prompt lasting only that process, use `python3 benchmark.py --credential-prompt run --profile preliminary --models MODEL_NAME --thinking off --sandbox required`; guided mode requires an OS credential-store entry. Each Unsloth POST includes two gateway policy/model checks counted in first-answer and duration/E2E tokens/s; separate preflight and warmup stay outside task metrics. The gateway deadline `provider.transport.timeout_seconds` is separate from the probe timeout; limits are not increased automatically after failure. See the [provider guide](QUICK-START_LocalProviders.md#unsloth).

### Measurements

The versioned `preliminary/suite.json` contains short and long contexts and 16 independent questions: 8 answerable, 4 missing-information and 4 false-premise questions. Defaults run three repetitions per context and each question once: **22 requests per model**, plus gates and warmup. Slow models may take several minutes; this is not a coding-task duration estimate.

- **First answer (s):** request submission to the first visible answer text, excluding recognized reasoning fields/tags; N/A when no answer text arrives.
- **Duration (s):** full streaming request, including waiting, input processing and reasoning.
- **E2E tokens/s:** provider-reported output tokens divided by full request duration, including reasoning when included in provider counts. This is not pure decode throughput or tokens divided by agent-task duration.
- **Decode tokens/s:** `timings.predicted_per_second` only when the provider supplies it. Unsupported telemetry remains N/A.
- **Max gap (s):** longest observed gap between received visible-text events. Buffering affects this measure; it is not per-token latency.

Timings and timeouts use a high-resolution monotonic counter, including on Windows, so requests shorter than a system-clock tick can still be measured.

Reports and dashboard display medians, plus minimum–maximum ranges for first answer and E2E tokens/s. Raw samples remain in `run.json`. Three repetitions do not establish reliable tail percentiles. Generation probes may intentionally reach their token budget; this is not a technical failure. Failed samples and truncated answers are counted separately, never replaced by zero. Available metrics use completed samples that actually expose each metric. Compare compatible hardware, quantization, provider versions, context windows, temperature, actual output lengths and thinking modes. Different tokenizers make tokens/s specific to the model/runtime.

`--seed` records reproducible model/probe order; requests use distinct deterministic identifiers and fresh conversations. This reduces repeated-prefix reuse but neither clears nor certifies runtime caches. Measurements occur **after preflight**, with recorded unload/warmup, and never claim verified cold-start behavior. Enabled warmup runs at each model change. Unload is requested when supported at the end, including on error, before smoke begins. Unsloth remains resident: manual lifecycle must not be reported as successful unload. POSIX cancellation unwinds the probe; the GUI also attempts recorded unload cleanup after forced child termination.

### Grounding against supplied sources

Every question includes its own synthetic document and requires exactly the JSON protocol (`status`, `value`), without explanations. Grading matches the expected category and value, with no external facts, dependence on previous questions or evaluation of chain of thought.

A factually correct value with the wrong JSON category is a classification error, not a fabricated fact. Counts distinguish correct known answers, recognized missing information, corrected false premises, unsupported answers to missing/false-premise questions, unnecessary abstentions on answerable questions, other incorrect answers, unscorable responses and technical failures. Non-JSON or truncated responses are unscorable rather than automatically hallucinations. Always answering “unknown” does not pass answerable or false-premise controls. Counts characterize this controlled suite, not a universal hallucination rate.

### Configuration and output

The `preliminary` section of `benchmark.json` controls the confined suite path, repetitions (2–20), max tokens (64–8192), per-request timeout (10–1200 seconds), response limit and event limit. `--repetitions` and `--timeout` override the respective settings; `--cases` is rejected for this profile. No automatic retries or thinking fallbacks occur. Settings are recorded; the suite, policy and instructions are frozen and hashed. Dirty/untracked inputs or a changed shared snapshot fail integrity controls. Never edit the suite during a run.

Runs contain `run.json`, `report.json`, `REPORT.md` and `benchmark-context/`. Local observations retain final question answers and error metadata only. Recognized reasoning fields and `<think>` blocks are removed before persistence; this does not establish absence of reasoning that the provider does not identify. No agent-task `result.json` files are created. Output stays in the project root without overwriting existing runs. The client refuses proxies, redirects, remote endpoints, incomplete/malformed streams, excessive payloads and timeouts, and does not save HTTP error bodies.

`dashboard-data` schema 4 exports only explicitly whitelisted aggregates from `run.json` and `report.json`. Legacy schemas 1/2/3 remain readable. Suite contents, prompts, responses, reasoning, raw events, paths and free-form errors are excluded. Preliminary groups providers from a verified phase and keeps other runs and thinking modes distinct. It stays outside the funnel and quality/efficiency maps. `compare` rejects this descriptive profile. Dashboard runtime stays offline; its optional local snapshot remains Git-ignored and requires the explicit command in the Dashboard guide.

La dashboard distingue le due tabelle con titoli e spaziatura; mantiene il thinking nel titolo del run, sposta la nota E2E sotto la tabella delle prestazioni e aggiunge grafici di reattività e affidabilità. / The dashboard separates and titles both tables, retains thinking in the run heading, places the E2E note below the performance table and adds responsiveness and grounding charts.

La dashboard locale riunisce i provider di una fase verificata nella stessa tabella e negli stessi grafici. La tabella privilegia la quota di campioni completati, poi il tempo al primo testo oppure l’accuratezza per l’affidabilità. Il grafico ordina i valori per la propria metrica. Il nome del provider identifica ogni fonte di misurazione.

The local dashboard shows providers from a verified phase in the same tables and charts. Tables prioritize completion rate, then time to first text or grounding accuracy. Each chart orders values by its own metric. The provider name identifies the measurement source.
