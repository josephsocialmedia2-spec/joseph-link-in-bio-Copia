# CASE247 — Runbook di migrazione
Branch: case247/migration-dry-run-20261222. publication_allowed=false.
## Prima del collaudo
- Verificare branch, configurazioni, quattro record Facebook disabilitati e Instagram unico.
- Non distribuire Edge Functions di migrazione in produzione.
- Conservare i link AgentPricing e le quattro tracce musicali originali.
- Verificare presenza dei secret CASE247_SHEETS_ID, CASE247_SHEETS_SERVICE_ACCOUNT_JSON, CASE247_REGIA_BRIDGE_KEY senza stamparli.
- Usare esclusivamente dati sintetici [TEST_CASE247_IGNORE].
## Cloud
Il workflow di migrazione è manuale e genera il piano Europe/Rome. I cron GitHub richiedono il branch predefinito: nessuna attivazione senza approvazione. Non sostituire il cron esistente. Prima del live verificare retry, idempotenza e persistenza delle code.
## Collaudo
Eseguire pytest, test API isolato, verifica manifest, QA, ricevute, lettura Sheets e anteprime reali. Nessun KPI commerciale derivato da simulazioni. Non pubblicare dati personali o log riservati nel repository pubblico.
## Rollback
1. Interrompere le esecuzioni del workflow di migrazione dalla pagina Actions.
2. Mantenere publication_allowed=false e publishing_enabled=false; non abilitare credenziali di pubblicazione.
3. Identificare i commit di migrazione e usare git revert sul solo branch dedicato dopo revisione; non usare reset o force push su main.
4. Verificare che nessuna funzione di produzione sia stata sostituita e che il CRM originale sia intatto.
5. Se una futura distribuzione modifica il database, ripristinare solo le modifiche documentate tramite migrazione inversa approvata; non cancellare lead reali.
## Blocchi aperti
Salvataggio CRM transazionale, deduplica server persistente, connessione Sheets effettiva, manifest con evidenze grafiche, esecuzione dei nove slot, output dashboard, test E2E e approvazione live.
