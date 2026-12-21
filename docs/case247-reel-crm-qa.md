# CASE247 — Reel, distribuzione e attribuzione CRM

## Perimetro
Estensione della Regia 2.3, Social Growth (entrambe le viste esistenti) e CRM Farming/Acquisizione. Nessun nuovo CRM, nessuna anagrafica, nessun invio, nessuna modifica alle automazioni. Il repository è pubblico: non inserire dati personali, recapiti, token, URL privati o dati reali di prova.

## Modello
- Tre Reel al massimo per data Europe/Rome, condivisi fra Avigliana, Almese, Condove e Alta Valle Susa.
- Stati produzione: da produrre, prodotto, programmato. Distribuzione separata per Reel e canale; conferma manuale con permalink e data del post reale. La pianificazione non conta come pubblicazione.
- UTM: fonte canale, medium organic_social, campagna territorio/data, contenuto ID Reel. Landing pubblica autorizzata; nessun invio automatico.
- Attribuzione: un ID interno già presente nel CRM originale, una distribuzione confermata, riferimenti evidenza distinti. Interesse esplicito, appuntamento svolto, incarico acquisito in sequenza. Non registrare un semplice appuntamento fissato come svolto.
- Gli esiti sono dichiarati e verificati dall'operatore; non sono validati direttamente sul master Google Sheets/Excel. Non copiare anagrafiche. I contatori originari rimangono separati.
- KPI per coorte della data di produzione e territorio: pubblicazioni, proprietari, appuntamenti, incarichi; tasso Reel con almeno un incarico / Reel pubblicati. Il KPI non è un rapporto fra numero di post e incarichi. CSV di soli aggregati. Nessun dato storico preesistente viene reinterpretato o importato automaticamente.
- Store reattivo locale alla stessa origine browser; eventi storage e custom event. Web Locks quando disponibili. Senza Web Locks le scritture fra schede simultanee non hanno garanzia atomica. I dati non sono sincronizzati fra dispositivi e possono andare persi se si cancella la memoria del browser.
- Modalità QA separata: aggiungere ?case247qa=1 alla URL, non usarla per dati reali. I link del modulo mantengono tale modalità.

## Collaudo eseguito
2026-12-21. Node: `node tests/case247-conversioni.test.cjs` — PASS.
- 3 Reel, rifiuto quarto, stati in sequenza, programmazione e pubblicazione distinte.
- 3 distribuzioni, UTM, permalink, deduplica e conferma obbligatoria.
- Funnel simulato: 1 post confermato, 1 lead, 1 appuntamento svolto, 1 incarico, 100% sul singolo Reel pubblicato; rifiuto duplicati e salti.
- Filtro territoriale, ricaricamento serializzato, corruzione archivio non sovrascritta.
- Due finestre simulate: eventi same-tab/cross-tab, Web Locks simulati, preservazione scritture, isolamento QA.
- Analisi HTML: 4 mount presenti e risorse esistenti. Sintassi JS valida.
- Playwright: script `tests/case247-conversioni-browser.py` pronto per collaudo UI. NON eseguito oltre l'avvio: Chromium nel workspace punta a un eseguibile mancante. Non sono stati verificati con un browser reale responsività, click e rendering CSV, né aggiornamento live fra schede reali. Ripetere servendo la radice repository con `python -m http.server 8765` e usando `CHROMIUM=/percorso/chromium python tests/case247-conversioni-browser.py`.

## Prima del rilascio
Il master CRM effettivo è indipendente e il sito statico pubblico non dispone di una API privata autenticata per leggerlo/scriverlo. Per la sincronizzazione cloud automatica, occorre un adapter autenticato al master esistente (ID immutabili, stati espliciti, autorizzazioni minime, protezione lato server). Non aggiungere token al frontend e non duplicare il CRM. Verificare su browser reale e approvare il rilascio prima di integrare nel ramo di produzione.
