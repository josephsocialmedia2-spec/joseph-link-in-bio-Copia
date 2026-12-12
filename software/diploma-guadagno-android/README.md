# Diploma & Guadagno Android

## Versione 1.8 – Agenda manuale, senza sveglie
Nessuna cadenza automatica, suoneria programmata o avvio automatico PHOENIX. L'app annulla le precedenti sveglie interne quando viene aperta, aggiornata o ripristinata. Agenda, collegamenti agli appunti, archivio Atlante, gioco Eureka e audio PHOENIX manuale restano disponibili. Le sveglie dell'app Orologio e i promemoria Google Calendar sono indipendenti. Compilazione: SDK 35, JDK 17 e Gradle 8.9 oppure GitHub Actions. APK debug.

## Versione 1.5 – PHOENIX
Nelle versioni precedenti, alle 07:30 partiva un servizio audio in primo piano con Google TTS italiano offline. Dieci concetti, 5 secondi di pausa dopo ciascuna parola, ripetizione senza limite, STOP da app o notifica. ESERCITATI avvia subito. Servono motore Google, voce italiana offline, notifiche e sveglie precise; Android può interrompere un servizio per arresto forzato o restrizioni del sistema. Le due sessioni iniziali sono tratte dalle lezioni Scuola Audio di statica e sistemi. Il pulsante Collega backup Atlante seleziona un JSON privato con accesso persistente: vengono accettati progetti approvati con almeno 10 etichette distinte e brevi; il file viene riletto a ogni sessione, usando l'ultima copia valida se non disponibile. L'esportazione da Atlante è ancora manuale: il browser e Android non condividono IndexedDB. Nessun dato di studio viene inviato a server.

## Versione 1.6 – Gioco Eureka
Il servizio audio mantiene il wake lock anche a schermo spento; il nuovo pulsante apre le impostazioni di ottimizzazione batteria. Dopo almeno un giro completo, STOP RIPETIZIONE E GIOCA o GIOCA dalla notifica interrompe l'audio e mostra le dieci parole mescolate. Il gioco richiede l'ordine esatto, premia con Eureka e omino con coppa, conserva tempo, record, differenza e intervallo dall'ultimo successo della stessa sequenza. Android può comunque terminare il servizio in condizioni eccezionali. Nessun dato di gioco esce dal dispositivo.
