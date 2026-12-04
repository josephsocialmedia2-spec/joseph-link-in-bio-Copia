# ATLANTE PHOENIX–OCME — Registro implementazione

Aggiornamento: 2026-12-04

| Attività | Stato | Evidenza | Prossimo intervento |
|---|---|---|---|
| Tabella personale `public.atlante_records` | IMPLEMENTATO | Supabase project `nqnmlsmeiynxbdojeyjt`, RLS true, 4 policy | Test auth con utente reale |
| Controllo revisioni | IMPLEMENTATO | RPC `atlante_put_record` verificata presente | Test conflitto autenticato |
| Motore locale → cloud | IMPLEMENTATO, NON COLLAUDATO | `sync.js`, `boot.js`, `app.js` | E2E e test di perdita rete |
| Recupero cloud → dispositivo | DA ESEGUIRE | Non presente importazione sicura dello snapshot | Implementare merge e ripristino esplicito |
| Backup e migrazione dati preesistenti | DA ESEGUIRE | IndexedDB esistente conservato | Export, migrazione e rollback |
| Archiviazione privata audio/PDF | DA ESEGUIRE | Nessuna policy storage dedicata | Definire bucket e policy |
| APK firmato | BLOCCATO | Nessun keystore di firma autorizzato verificato | Configurare signing e CI |
| Test PC → Android → PC | DA ESEGUIRE | Nessun test su dispositivi eseguito | Collaudo con credenziali autorizzate |

**Verifica database:** 4 policy, RLS attivo, RPC presente, 0 record ATLANTE. Nessuna prova di sincronizzazione effettiva.

**Limiti:** l'interfaccia cloud corrente usa prompt di accesso provvisori; non dichiarare completato il prodotto. Nessun APK scaricabile disponibile. Non disattivare automazioni esistenti.
