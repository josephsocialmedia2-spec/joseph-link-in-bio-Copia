# Newsletter Premium 4.0 — procedura di aggiornamento mensile

Il layout approvato è fisso: A5 orizzontale 210 × 148 mm, due pagine di stampa, quattro pannelli A6 dopo la piega a 105 mm. Esterno: retro a sinistra, copertina a destra. Interno: due immobili in evidenza a sinistra, quattro a destra. Due QR da 27 mm.

## Aggiornamento di ogni edizione

1. Verificare prezzi, disponibilità e fotografie delle sei schede sul sito ufficiale dell'agenzia; controllare la data dell'archivio `immobili/catalogo.json`.
2. Aggiornare solo i dati editoriali di `gestione/newsletter/edizione.js`: mese, etichetta, data catalogo, due pillole, sei immobili e indirizzo del nuovo report pubblico.
3. Creare il report in `osservatorio/AAAA-MM/index.html`, mantenendo le fonti originali pertinenti, il catalogo, la rivista, le schede, WhatsApp e Privacy. Conservare le edizioni precedenti per i QR dei volantini già distribuiti.
4. Non inserire statistiche, prezzi o promesse non verificati. Non pubblicare dati operativi delle consegne.
5. Conservare CSS, struttura e dimensioni del modello. Non modificare editor digitale, bozze locali, generatore email e Seller Radar.
6. Verificare il workflow **Newsletter Premium A5 · QA**: due pagine A5 orizzontali, quattro pannelli, sei schede, due QR decodificabili, immagini caricate, assenza di sconfinamenti, geometria anteprima/stampa.
7. Controllare visivamente il PDF e le immagini di stampa negli artefatti del workflow. Stampare fronte-retro lato corto, scala 100%, senza intestazioni/piè di pagina del browser. Fare una prova fisica di piega.

Il workflow `newsletter-print-monthly.yml` prepara una bozza ogni primo giorno del mese alle 07:30 UTC (08:30 in inverno, 09:30 in estate in Italia). Sincronizza il catalogo ufficiale in una copia temporanea, produce edizione.js, report-bozza.html e VERIFICA.md negli artefatti GitHub Actions. Non sovrascrive l'edizione pubblicata; richiede revisione delle fotografie e approvazione prima della pubblicazione. Nessun invio email.
