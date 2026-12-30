# REGIA SOPHIA – motore 1.0

Modulo autonomo nel repository CASE247; non cambia i workflow, i ledger né le pubblicazioni CASE247 in esercizio. Nessun generatore a pagamento. Nessuna credenziale, clip privata o copia del foglio deve essere aggiunta al repository pubblico.

## Funzioni collaudabili

* `ztd_sophia_engine.py`: riconcilia 36 episodi e 216 destinazioni sui sei canali/account, produce tre richieste di render per volta, adatta le caption (recapito e sito La Sacra), mappa i comuni sulle pagine esistenti, preserva le uscite native e blocca duplicati, prodotti non approvati e ricevute incerte. La proiezione privata `MOTORE SOPHIA` non sostituisce le schede sorgenti.
* `ztd_sophia_media.py`: verifica decodifica, MP4 verticale, audio, durata e SHA256; non confonde QA tecnica con parlato, labiale e diritti.
* `ztd_sophia_dispatch.py`: trasporto Facebook Reel ufficiale, inizialmente disabilitato. Verifica identità pagina, disponibilità slot, foto/video approvati immutabili, fonte e diritti, registro degli invii; scrive INTENT durabile prima di mutare il provider e conferma solo con lettura ID/permalink. In caso dubbio non ripete. Un canary massimo per esecuzione. Non fa pubblicazioni Instagram, TikTok, YouTube o LinkedIn senza adapter e OAuth verificati; usa le ricevute delle programmazioni native per non duplicarle.

## Attivazione controllata

Il workflow `.github/workflows/ztd-sophia-engine.yml` esegue test su push. Sul ramo principale, verifica e aggiorna la proiezione privata alle 03:20 e alle 08:30, 13:30, 18:30 dal lunedì al sabato (Europe/Rome). GitHub Actions può ritardare; oltre 35 minuti non si pubblica automaticamente. `ZTD_SOPHIA_SHEET_ID` e `ZTD_SOPHIA_SERVICE_ACCOUNT_JSON` sono secret obbligatori, con accesso autorizzato esclusivamente al registro privato e per i media al singolo MP4 approvato. Se assenti, non esegue scritture né chiamate ai social. Non riutilizzare indiscriminatamente il service account CRM.

Facebook richiede anche `ZTD_SOPHIA_FB_PAGE_TOKENS_JSON` (token pagina per ID verificato), `ZTD_SOPHIA_META_VERSION`, `ZTD_SOPHIA_LIVE_FB=true` solo dopo preflight reale e tab QA con hash, diritti, fonte aggiornata, approvazione, ID file, slot e riconciliazione nativa. Non serve impostare il flag per fare il collaudo offline. Non inserire token o password in file/tracce/issue. Registro `MOTORE SOPHIA INVII` append-only: non rimuovere un INTENT per forzare un reinvio.

## Dipendenze esterne ancora necessarie

* Avatar riutilizzabile: render di prova Colossyan in corso; accesso API, quota e licenza commerciale gratuita non ancora certificati. La produzione automatica video resta sospesa finché un provider autorizzato non può renderizzare gli avatar fedelmente. Nessuna registrazione multipla o elusione limiti.
* Instagram: connessione API ufficiale del profilo esatto e pubblicazione Reel verificata.
* YouTube: OAuth e verifica identità di ciascun canale, Data API, indicazione contenuto sintetico.
* TikTok: Content Posting API con audit e consenso esplicito, non un bot che sostituisce l'interfaccia ufficiale.
* LinkedIn: permessi OAuth social e Videos API; riconciliazione stato nativo.
* X: escluso su richiesta.

## Fonti API

- Meta Reel: https://developers.facebook.com/docs/graph-api/reference/page/video_reels
- YouTube: https://developers.google.com/youtube/v3/docs/videos/insert
- TikTok: https://developers.tiktok.com/docs/en/content-posting-api-reference-direct-post
- LinkedIn: https://learn.microsoft.com/en-us/linkedin/marketing/integrations/community-management/shares/videos-api
- Actions: https://docs.github.com/en/actions/reference/workflows-and-actions/workflow-syntax

## Test

`cd campagne/sophia-engine && python -m unittest -v`. Le fixture sono sintetiche; nessun file privato è tracciato. La verifica locale sui dati reali è separata dai test CI. Non dichiarare attiva l'intera macchina fino a verifica nativa di ogni adapter.
