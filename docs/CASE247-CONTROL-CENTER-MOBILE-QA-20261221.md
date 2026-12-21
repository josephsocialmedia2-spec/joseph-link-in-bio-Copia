# CASE247 – Control Center mobile, 21/12/2026

## Audit
- `gestione/` currently redirects to Regia operativa 2.3; its previous menu had nine modules and changed to one column on mobile. The new implementation replaces that menu with the 12 requested cards, not the Regia or its existing workflows. Old deep links with a query/hash still redirect to Regia 2.3.
- The original Google workbook **ZTD · Acquisizione Avigliana** was inspected via the owner's authorized Drive integration. Existing tabs: Rubrica, Farming, Agenda, Richiami, Passaparola, Annunci e marketing, Acquisizione, individual property sheets. Rubrica is an index of formulas pointing to the property sheets. Do not write to or duplicate it.
- A single append-only event tab `CASE247_Operazioni` belongs to that same existing workbook. It contains references (Rubrica ID), zone, source, stage and evidence references, plus reel and comparative events; no contact data is copied. It is created only after operator consent inside the connected app. The existing workbook ID and personal data are not embedded in source code.
- All interface counters are projections from a shared event reducer. Same-tab changes render immediately. Other connected sessions refresh from Sheets every 20 seconds; this is polling, not push real-time. QA mode is isolated in browser storage, and survives F5.
- Social distribution queue is derived from completed Reels, one entry per network. The existing publisher and its schedules remain untouched. Only an explicit operator-confirmed public permalink marks a publication as registered; not an automated verification or publication API call. New owners must already have an ID in Rubrica: the app validates the ID and zone and blocks opposition/no-agency flags before recording the event. Unknown owners must first be entered using the existing CRM's property/contact workflow. The new Agenda view is derived from appointment events; it does not overwrite the old Agenda tab.
- Market compares reference IDs and zones; no artificial market prices are generated. Existing OMI and property catalog links preserved. Legacy module links remain as separate original tools, no claim of automatic webhook intake or cross-origin synchronization.

## Google OAuth access for production
1. Existing workbook owner opens the Control Center settings, pastes their existing Google Sheet URL and authorized OAuth web client ID; no API secret or password required in this application.
2. Google Cloud must have Sheets API enabled and the web origin `https://josephsocialmedia2-spec.github.io` authorized. The owner signs into Google in the official popup and consents to Sheets access. Access token is held only in memory. Google may request authorization again after refresh. The source does not include credentials. No actual OAuth client was configured in this intervention.
3. If no `CASE247_Operazioni` exists, confirm the creation of that one event tab in the *existing* workbook. Its header and worksheet are initialized in the same Google batch update; no new Drive file is created.
4. Appends use RAW values, unique event IDs, deduplication and post-write reread. Unknown failures block further writes until reconciliation. Native channel webhooks or actual publisher OAuth need separate authorized integration; the app does not simulate success.

## Local verification performed
- `node --check` on all 3 JavaScript modules: PASS.
- `node --test tests/control-mobile.test.cjs`: 7 tests PASS. Covers 3 Reel / 12 simulated dispatch receipts, one funnel conversion, multi-source lead acquisition, territory filters, event replay, duplicate/malformed actions, comparison references and mocked Sheets append/init.
- Browser acceptance script included (`tests/control-mobile-browser.py`): exercises all 12 one-tap cards across 320, 360, 390, 430, 768 px, 3-column layout and no clipped labels, end-to-end synthetic funnel, four-zone filters, F5 and console errors. The local browser binary is absent so the browser run could not complete in this workspace. PR-only QA workflow is included to run on GitHub Actions.
- Actual Google writes, OAuth production connection, social publication, cross-device polling against real workbook, original Agenda/Rubrica write-back and live lead webhooks: NOT TESTED or not implemented. Synthetic identities and post URLs used only in QA. No live contact/post was created, no existing automation or CRM records changed.

## References
- Google OAuth token model: https://developers.google.com/identity/oauth2/web/guides/use-token-model
- Sheets append API: https://developers.google.com/workspace/sheets/api/reference/rest/v4/spreadsheets.values/append
