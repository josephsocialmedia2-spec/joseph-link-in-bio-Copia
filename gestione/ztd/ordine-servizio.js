(function coach(){
"use strict";
const demoPage=document.currentScript?.dataset.ztdCoach==="demo",KEY="ztd-coach-ordine-servizio-v1-live",DEFAULT="2026-12-07";
const zones=[
["Avigliana Centro e Stazione","Avigliana",["Corso Laghi","Piazza del Popolo","Viale Roma","Via Umberto I"],"Appartamenti vicino ai servizi e alla stazione."],
["Avigliana Laghi, Drubiaglio e Bertassi","Avigliana",["Via Monginevro","Via Sant'Agostino","Via Drubiaglio","Via Bertassi"],"Villette, indipendenti, seconde case e famiglie."],
["Almese Centro","Almese",["Piazza Martiri della Libertà","Via Roma","Via Avigliana","Via Granaglie"],"Appartamenti e piccole palazzine."],
["Frazioni di Almese · Rivera e Milanere","Almese",["Via Rivera","Piazza della Chiesa, Rivera","Via San Mauro","Via Milanere"],"Indipendenti, rustici e famiglie."]];
const days=["Domenica","Lunedì","Martedì","Mercoledì","Giovedì","Venerdì","Sabato"];
const today=()=>new Intl.DateTimeFormat("sv-SE",{timeZone:"Europe/Rome",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date());
function valid(v){if(typeof v!=="string"||!/^\d{4}-\d{2}-\d{2}$/.test(v))return false;const d=new Date(v+"T12:00:00Z");return Number.isFinite(+d)&&d.toISOString().slice(0,10)===v;}
function monday(iso){const d=new Date(iso+"T12:00:00Z");d.setUTCDate(d.getUTCDate()-((d.getUTCDay()+6)%7));return d.toISOString().slice(0,10);}
function plan(iso,anchor,override=null){
if(!valid(iso)||!valid(anchor))throw Error("Data non valida.");
const delta=Math.floor((Date.parse(monday(iso)+"T12:00:00Z")-Date.parse(monday(anchor)+"T12:00:00Z"))/604800000),week=override??((delta%4+4)%4+1),z=zones[week-1],dow=new Date(iso+"T12:00:00Z").getUTCDay(),roads=[[0,1],[0,1],[2,3],[0,1],[2,3],[0,2],[1,3]][dow].map(i=>z[2][i]);
const calls=dow===0?0:dow===1||dow===2?5:3;
const field=dow===0?"Riposo e programmazione facoltativa.":dow===1||dow===2?"Entra in 3 attività delle vie indicate. Presentati dopo un acquisto o un caffè; proponi un breve incontro e lascia il recapito se gradito.":dow===3||dow===4?"Visita 3 attività già contattate e 2 nuove attività. Osserva i cartelli pubblici di vendita e registra solo le informazioni sull'immobile utili al radar. Rispetta accessi, opposizioni e divieti.":dow===5?"Fai 3 follow-up concordati e prepara un contenuto locale verificato: foto o breve video. Controlla gli esiti prima del prossimo giro.":"Recupera gli incontri concordati e prepara il giro successivo. Niente distribuzione a tappeto.";
const addr=r=>r+", "+z[1]+", Torino, Italia",maps="https://www.google.com/maps/dir/?api=1&origin="+encodeURIComponent(addr(roads[0]))+"&destination="+encodeURIComponent(addr(roads[1]))+"&travelmode="+(week===2||week===4?"driving":"walking"),search="https://www.google.com/maps/search/?api=1&query="+encodeURIComponent("attività commerciali "+addr(roads[0]));
const script=dow===5?"Buongiorno, sono [Nome], ci siamo conosciuti durante il giro in zona.\nCome concordato, la ricontatto per sapere se desidera aggiornamenti sul mercato locale.\nSe preferisce non essere ricontattato, rispetto la sua scelta.":dow===0?"Nessuna chiamata obbligatoria.":"Buongiorno, sono Joseph, mi occupo di marketing immobiliare ad Avigliana e Almese.\n\nVoi siete un punto di riferimento per tante persone del territorio. Mi piacerebbe creare un rapporto di conoscenza reciproca, in modo che, se qualche vostro cliente avesse bisogno di informazioni immobiliari, sappiate a chi indirizzarlo.\n\nPosso passare a presentarmi personalmente e lasciarvi il mio biglietto da visita?";
return {iso,week,z,dow,roads,calls,field,maps,search,script};}
const css=`
.ztd-coach-red{box-sizing:border-box;display:block;width:100%;margin:0 0 14px;padding:15px 18px;min-height:64px;border:2px solid #fca5a5;border-radius:12px;background:#b91c1c;color:#fff;font:800 clamp(18px,2.4vw,25px)/1.2 system-ui,sans-serif;letter-spacing:.015em;text-align:center;cursor:pointer;box-shadow:0 3px 12px #0005}
#ztd-networking .ztd-coach-red{min-height:64px;background:#b91c1c;color:#fff;border:2px solid #fca5a5}
.ztd-coach-red small{display:block;color:#fee2e2;font:600 12px/1.35 system-ui,sans-serif;margin-top:5px}
.ztd-coach-red:hover,.ztd-coach-red:focus-visible{background:#991b1b;outline:3px solid #fca5a5;outline-offset:3px}
#ztd-coach-dialog{box-sizing:border-box;width:min(760px,calc(100vw - 24px));max-width:760px;max-height:calc(100dvh - 24px);margin:auto;padding:20px;border:1px solid #475569;border-top:5px solid #dc2626;border-radius:14px;background:#1f2937;color:#f8fafc;overflow:auto;font:14px/1.45 system-ui,sans-serif;z-index:20000}
#ztd-coach-dialog::backdrop{background:#020617cc}#ztd-coach-dialog *{box-sizing:border-box}#ztd-coach-dialog h2{font-size:clamp(22px,3vw,30px);margin:0 0 4px;line-height:1.15}#ztd-coach-dialog h3{margin:0 0 8px;font-size:16px;color:#93c5fd}#ztd-coach-dialog p{margin:6px 0}
#ztd-coach-dialog .coach-head{display:flex;justify-content:space-between;align-items:flex-start;gap:12px}#ztd-coach-dialog .coach-eyebrow{font-size:11px;letter-spacing:.12em;font-weight:800;color:#fca5a5}#ztd-coach-dialog .coach-muted{font-size:12px;color:#cbd5e1}
#ztd-coach-dialog .coach-row{display:flex;gap:8px;align-items:center;flex-wrap:wrap}#ztd-coach-dialog .coach-box{margin:12px 0;padding:14px;border:1px solid #475569;border-radius:10px;background:#172132;min-width:0}#ztd-coach-dialog label{display:block;font-size:13px;font-weight:600;margin:6px 0}
#ztd-coach-dialog input,#ztd-coach-dialog textarea,#ztd-coach-dialog button,#ztd-coach-dialog a.coach-link{font:inherit;border:1px solid #64748b;border-radius:8px;padding:9px 12px;color:#f8fafc;background:#253449;max-width:100%}#ztd-coach-dialog input,#ztd-coach-dialog textarea{display:block;width:100%;min-width:0;background:#111827;margin-top:4px}#ztd-coach-dialog textarea{min-height:70px;resize:vertical}
#ztd-coach-dialog button,#ztd-coach-dialog a.coach-link{min-height:42px;font-weight:700;cursor:pointer;text-decoration:none;display:inline-flex;align-items:center;justify-content:center;text-align:center}#ztd-coach-dialog button:hover,#ztd-coach-dialog a.coach-link:hover{border-color:#93c5fd}#ztd-coach-dialog .coach-primary{background:#93c5fd!important;color:#111827!important;border-color:#93c5fd!important}
#ztd-coach-dialog .coach-script{white-space:pre-wrap;overflow-wrap:anywhere;border-left:3px solid #93c5fd;padding:8px 12px;background:#111827;margin:8px 0}#ztd-coach-dialog .coach-grid,#ztd-coach-dialog .coach-zones{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}#ztd-coach-dialog .coach-zones{margin:8px 0}#ztd-coach-dialog .coach-zones button{font-size:12px;justify-content:flex-start;text-align:left}#ztd-coach-dialog .coach-zones button[aria-current=true]{border:2px solid #93c5fd;background:#1e3a5f}
#ztd-coach-dialog .coach-status{min-height:20px;font-size:13px;color:#86efac;overflow-wrap:anywhere}#ztd-coach-dialog .coach-caption{padding:10px;border:1px solid #475569;border-radius:8px;background:#0b1220;text-align:center;font-size:16px;min-height:46px}
#ztd-coach-dialog .coach-road{margin:10px 0;padding:10px;border:1px solid #475569;border-radius:10px;background:#111827}
#ztd-coach-dialog .coach-road summary{font-size:16px;font-weight:750;color:#93c5fd;padding:8px;cursor:pointer}
#ztd-coach-dialog .coach-road .coach-box{margin:8px 0}
#ztd-coach-dialog select{display:block;width:100%;margin-top:5px;padding:10px;border:1px solid #64748b;border-radius:8px;background:#111827;color:#f8fafc;font:inherit}
#ztd-coach-dialog [hidden]{display:none!important}
#ztd-coach-dialog .coach-return-stops{padding-left:1.55rem;font-size:16px;line-height:1.55}#ztd-coach-dialog .coach-return-stops li+li{margin-top:5px}
@media(max-width:520px){#ztd-coach-dialog{padding:12px}#ztd-coach-dialog .coach-grid,#ztd-coach-dialog .coach-zones{grid-template-columns:1fr}#ztd-coach-dialog .coach-row>*{flex:1 1 130px}.ztd-coach-red{padding:13px 10px}}
`;
let memory={anchor:DEFAULT,days:{},contactResults:{}},dialog,contextEnv="",voiceToken=0,playing=false,utter;
const CLOUD_URL="https://nqnmlsmeiynxbdojeyjt.supabase.co",PUBLISHABLE="sb_publishable_Clz5qPTkTtvwV0rqWTcfMQ_sCDSRgnu",PUBLIC_CONTACTS=[
  [
    "canton-divino",
    "Canton Divino",
    "Via Umberto I, 27",
    "0119369771",
    "info.cantondivino@gmail.com",
    "https://www.instagram.com/ristorantecantondivino/",
    "https://www.comune.avigliana.to.it/it-it/vivere-il-comune/dove-mangiare/ristorante-canton-di-vino-39889-1-02673de1e0c148136782cb727e553f58",
    "Mar–ven a cena dalle 19:30; sab–dom anche pranzo; verifica prima di andare.",
    "",
    "1"
  ],
  [
    "gran-caffe",
    "Gran Caffè del Corso",
    "Corso Laghi, 6",
    "0119327700",
    "",
    "",
    "https://turismoavigliana.it/portfolio-items/gran-caffe-del-corso/",
    "Servizio fino alle 19:30 (portale turistico); verifica prima di andare",
    "Recapito del portale turistico; altra scheda online riporta un numero diverso.",
    "1"
  ],
  [
    "piccolo-caffe",
    "Piccolo Caffè",
    "Corso Laghi, 67",
    "0119320223",
    "",
    "",
    "https://www.comune.avigliana.to.it/it-it/vivere-il-comune/dove-mangiare/piccolo-caffe-39425-1-098cc30060a15ad1a72504474933fd3c",
    "",
    "Il portale turistico indica il civico 69; il Comune indica 67. Verifica sul posto.",
    "1"
  ],
  [
    "martinica",
    "Bar La Martinica",
    "Corso Laghi, 1",
    "",
    "",
    "",
    "https://www.comune.avigliana.to.it/it-it/vivere-il-comune/dove-mangiare/bar-la-martinica-39393-1-ed9177dbef7e7370d04f59ef98040c91",
    "",
    "Recapiti discordanti nelle schede online: confermare presso l'attività.",
    "1"
  ],
  [
    "torri",
    "Bar le Torri",
    "Corso Laghi, 84",
    "0114149018",
    "",
    "",
    "https://www.comune.avigliana.to.it/it-it/vivere-il-comune/dove-mangiare/bar-le-torri-39395-1-f91dcba078c1aca752544a496a20441d",
    "",
    "",
    "1"
  ],
  [
    "caffe-stazione",
    "Al Binario 7 (Caffè Stazione)",
    "Corso Laghi, 7",
    "",
    "",
    "",
    "https://turismoavigliana.it/portfolio-items/caffe-stazione/?portfolioCats=548%2C510",
    "Orari da confermare",
    "Recapiti discordanti tra le fonti. Passa di persona e conferma il numero prima di chiamare.",
    "1"
  ],
  [
    "avilius",
    "Avilius Caffetteria Osteria",
    "Corso Laghi, 147–149",
    "3408402094",
    "",
    "",
    "https://www.comune.avigliana.to.it/it-it/vivere-il-comune/dove-mangiare/avilius-caffetteria-osteria-53827-1-325911211c17830297215feb38cfb16a",
    "",
    "",
    "1"
  ],
  [
    "nonnare",
    "Trattoria Nonnarè",
    "Corso Laghi, 72",
    "01119660439",
    "trattorianonnare@gmail.com",
    "https://www.facebook.com/p/Trattoria-Nonnare-61557577108858/?locale=it_IT",
    "https://turismoavigliana.it/portfolio-items/trattoria-nonnare/",
    "",
    "",
    "1"
  ],
  [
    "dalmasso",
    "Pasticceria Dalmasso",
    "Corso Laghi, 10",
    "0119311482",
    "",
    "https://pasticceriadalmasso.it/",
    "https://pasticceriadalmasso.it/",
    "Mar–dom 08:00–13:00 / 15:30–19:45; lun chiuso",
    "",
    "1"
  ],
  [
    "capobianco",
    "Capobianco Abbigliamento",
    "Corso Laghi, 38",
    "0119328044",
    "",
    "",
    "https://www.capobiancoabbigliamento.it/contatti.html",
    "Mar–sab 09:00–12:30 / 15:30–19:30; lun 15:30–19:30; dom chiuso",
    "",
    "1"
  ],
  [
    "farmacia-illengo",
    "Farmacia Illengo",
    "Corso Laghi, 59",
    "0119328859",
    "",
    "",
    "https://www.dica33.it/cerca-la-farmacia/farmacia-illengo-sas-32569.asp",
    "Orari e turni da confermare",
    "",
    "1"
  ],
  [
    "merceria-corso",
    "Merceria del Corso",
    "Corso Laghi, 143",
    "0119320204",
    "",
    "",
    "https://merceriaavigliana.altervista.org/",
    "Fasce pubblicate 09:30–12:30 / 16:00–19:00; verifica il giorno",
    "",
    "1"
  ],
  [
    "ottica-laghi",
    "Ottica dei Laghi",
    "Corso Laghi, 174",
    "0119313242",
    "",
    "",
    "https://www.otticadeilaghi.it/contatti/",
    "Mar 09:00–19:30; mer–sab 09:00–12:30 / 15:30–19:30; lun e dom chiuso",
    "",
    "1"
  ],
  [
    "pummaro",
    "Pummarò",
    "Corso Laghi, 129",
    "01119660134",
    "",
    "",
    "https://www.comune.avigliana.to.it/it-it/vivere-il-comune/dove-mangiare",
    "",
    "",
    "1"
  ],
  [
    "perle-sud",
    "Le Perle del Sud",
    "Corso Laghi, 130",
    "3807947807",
    "",
    "",
    "https://www.comune.avigliana.to.it/it-it/vivere-il-comune/dove-mangiare",
    "",
    "",
    "1"
  ],
  [
    "birrificio-laval",
    "Il Birrificio LaVal",
    "Piazza del Popolo, 2",
    "3938014714",
    "",
    "",
    "https://turismoavigliana.it/portfolio-items/ristopub-il-birrificio-laval/",
    "Venerdì dalle 19:00 (scheda pubblica); verifica prima di andare",
    "",
    "1"
  ],
  [
    "tobitek",
    "Tobitek Computer e Smartphone",
    "Viale Roma, 2",
    "",
    "",
    "",
    "https://www.tobitek.it/contatti/",
    "Mattina: solo appuntamenti privati; consultare sito per accesso al pubblico",
    "L'attività indica WhatsApp come unico canale; nessuna chiamata. Visita solo se aperta al pubblico o con appuntamento.",
    "1"
  ],
  [
    "ortica",
    "L’Ortica Articoli Regalo",
    "Viale Roma, 4",
    "0119313666",
    "",
    "",
    "https://www.oraridiapertura24.it/filiale/Avigliana-L%2527Ortica%2520Articoli%2520Regalo-892556S.html",
    "Mar–sab 09:00–12:30 / 16:00–19:30; lun e dom chiuso",
    "Fonte directory: conferma attività prima del giro.",
    "1"
  ],
  [
    "minimarket-susy",
    "Minimarket Da Susy",
    "Viale Roma, 10",
    "0119311014",
    "",
    "",
    "https://odriu.eu/minimarket-da-susy/",
    "Lun–sab 08:30–20:00 (scheda pubblica); da confermare",
    "",
    "1"
  ],
  [
    "buffetti-rian",
    "Buffetti RI.AN. Trentino",
    "Viale Roma, 14",
    "0119313388",
    "",
    "",
    "https://www.oraridiapertura24.it/filiale/Avigliana-RI.AN.%2520Trentino%2520Srl-172594B.html",
    "Orari pubblicati discordanti: verifica il giorno",
    "",
    "1"
  ],
  [
    "torrefazione-palio",
    "Torrefazione Caffè del Palio",
    "Via Garibaldi, 2",
    "0119312985",
    "",
    "",
    "https://www.comune.avigliana.to.it/it-it/vivere-il-comune/dove-mangiare",
    "Lun–ven 08:00–12:30 / 15:30–18:00; sab mattina (scheda pubblica)",
    "",
    "1"
  ],
  [
    "ciclocucina",
    "Ciclocucina",
    "Piazza Conte Rosso, 20",
    "0119617556",
    "",
    "",
    "https://turismoavigliana.it/portfolio-items/ristorante-ciclocucina/?portfolioCats=548%2C510",
    "",
    "",
    "1"
  ],
  [
    "petit-japonais",
    "Le Petit Restaurant Japonais",
    "Piazza Conte Rosso, 34",
    "3935909502",
    "",
    "",
    "https://lepetitrestaurantjaponais.com/",
    "Mar–sab a cena; dom pranzo e cena; lun chiuso",
    "",
    "1"
  ],
  [
    "caffe-vecchio-borgo",
    "Antica Caffetteria del Vecchio Borgo",
    "Piazza Conte Rosso, 38",
    "3466665801",
    "",
    "",
    "https://turismoavigliana.it/portfolio-items/antica-caffetteria-del-vecchio-borgo/?portfolioCats=548%2C510",
    "07:30–20:30 (portale turistico); verifica prima di andare",
    "Civico 38 secondo Comune e Turismo Avigliana.",
    "1"
  ],
  [
    "croce-bianca",
    "Trattoria Croce Bianca",
    "Via XX Settembre, 56",
    "0119328191",
    "",
    "",
    "https://www.trattoriacrocebianca.it/",
    "",
    "Recapito nell'elenco comunale.",
    "1"
  ],
  [
    "carrozzeria-picciotto",
    "Autocarrozzeria Picciotto",
    "Via Sant'Agostino, 58",
    "0119328188",
    "",
    "",
    "https://www.carrozzeriapicciotto.it/contatti/",
    "Lun–ven 08:00–12:30 / 14:00–18:30; sab 09:00–13:00 (scheda pubblica)",
    "",
    "2"
  ],
  [
    "chalet-lago",
    "Ristorante Chalet del Lago",
    "Via Monginevro, 26",
    "3272297010",
    "",
    "",
    "https://www.chaletdelago.it/contatti",
    "Orari variabili; consultare sito e confermare",
    "",
    "2"
  ],
  [
    "green-beach",
    "Green Beach",
    "Via Monginevro, 30",
    "3202796982",
    "",
    "",
    "https://green-beach.com/contatti/",
    "Lun, mar, gio dalle 18:00; ven 18:00–01:00; sab dalle 17:00; dom dalle 12:00; mer chiuso",
    "Verifica la stagione prima della visita.",
    "2"
  ],
  [
    "cascina-drubi",
    "Azienda Agricola Cascina Drubi",
    "Via Drubiaglio, 12",
    "3209496329",
    "",
    "https://www.cascinadrubi.it",
    "https://www.portalgas.it/produttori/azienda-agricola-cascina-drubi.html",
    "Ven 17:00–19:00; sab 10:00–12:30 (scheda pubblica)",
    "Confermare l'apertura del punto vendita.",
    "2"
  ],
  [
    "antica-cappella",
    "Ristorante Antica Cappella",
    "Via Lino Maritano, 10",
    "0119311155",
    "",
    "",
    "https://turismoavigliana.it/portfolio-items/ristorante-antica-cappella/?portfolioCats=548%2C510",
    "Orari da confermare",
    "Frazione Bertassi.",
    "2"
  ],
  [
    "forno-borgo",
    "Il Forno del Borgo",
    "Via Mortera, 23/B",
    "0119313466",
    "",
    "https://ilfornodelborgo.it/",
    "https://www.ilgolosario.it/it/il-forno-del-borgo-di-bioagri-2003-ne17993",
    "Fascia mattutina 08:00–13:00 (scheda pubblica); verifica il giorno",
    "Frazione Bertassi.",
    "2"
  ],
  [
    "cibrario",
    "Azienda Agricola Cibrario",
    "Via Grignetto, 25",
    "3333510018",
    "",
    "",
    "https://www.portalgas.it/produttori/azienda-agricola-cibrario.html",
    "Su conferma del produttore",
    "Frazione Bertassi, ingresso via Fermi. Verifica se è aperta al pubblico.",
    "2"
  ],
  [
    "sor-riso",
    "Il Sor Riso",
    "Corso Laghi, 409",
    "3924820520",
    "",
    "",
    "https://www.comune.avigliana.to.it/it-it/vivere-il-comune/dove-mangiare",
    "Orari da confermare",
    "",
    "2"
  ],
  [
    "civette",
    "Le Civette",
    "Corso Laghi, 284",
    "3394391212",
    "",
    "",
    "https://www.comune.avigliana.to.it/it-it/vivere-il-comune/dove-mangiare",
    "Orari da confermare",
    "",
    "2"
  ]
];

const RETURN_DATE="2026-12-18",RETURN_IDS=["gran-caffe","minimarket-susy","forno-borgo","antica-cappella"];
function returnPlan(iso,anchor,override){
 const b=plan(iso,anchor,override),base=b.week<=2?b:plan(iso,anchor,1);
 const records=RETURN_IDS.map(id=>PUBLIC_CONTACTS.find(r=>r[0]===id));
 const origin="Stazione ferroviaria di Avigliana, Avigliana, Torino, Italia",arrival="Piazza XXV Aprile 4, Sant'Ambrogio di Torino, Torino, Italia";
 const roads=records.map(r=>r[2].split(",")[0]);
 const waypoints=records.map(r=>r[1]+", "+r[2]+", Avigliana, Torino, Italia");
 const maps="https://www.google.com/maps/dir/?api=1&origin="+encodeURIComponent(origin)+"&destination="+encodeURIComponent(arrival)+"&waypoints="+encodeURIComponent(waypoints.join("|"))+"&travelmode=driving";
 return {...base,returnRoute:true,contactIds:RETURN_IDS,stops:records,roads,maps,origin,arrival,z:["Avigliana → Sant'Ambrogio · rientro in auto","Avigliana",roads,"Giro commerciale nel senso del rientro. Sant'Ambrogio è soltanto il punto di arrivo."],field:"Segui le tappe nell'ordine indicato, fermandoti soltanto presso attività aperte e dove puoi sostare in sicurezza. Fai i richiami concordati, se presenti, e annota gli esiti prima del rientro."};
}

const BASEKEY=KEY+"-cloud-base",BACKUPKEY=KEY+"-before-merge";
let session=null,syncing=false,syncStatus=null,onSynced=null;
const empty=()=>({anchor:DEFAULT,days:{},contactResults:{}});
function canonical(v){if(v===undefined)return "undefined";if(v===null||typeof v!=="object")return JSON.stringify(v);if(Array.isArray(v))return "["+v.map(canonical).join(",")+"]";return "{"+Object.keys(v).sort().map(k=>JSON.stringify(k)+":"+canonical(v[k])).join(",")+"}";}
function normalize(s){
 if(!s||!valid(s.anchor)||!s.days||typeof s.days!=="object"||Array.isArray(s.days))throw Error("Archivio non valido.");
 const out={anchor:monday(s.anchor),days:{},contactResults:{}};
 if(Object.keys(s.days).length>3000)throw Error("Archivio troppo grande.");
 for(const [k,v] of Object.entries(s.days)){if(!/^\d{4}-\d{2}-\d{2}\|[1-4]$/.test(k)||!valid(k.slice(0,10))||!v||typeof v!=="object"||Array.isArray(v)||!["calls","visits","meetings","contacts"].every(x=>Number.isInteger(v[x])&&v[x]>=0&&v[x]<=9999)||typeof v.note!=="string"||v.note.length>400||typeof v.updatedAt!=="string"||!Number.isFinite(Date.parse(v.updatedAt)))throw Error("Consuntivo non valido: "+k);out.days[k]={calls:v.calls,visits:v.visits,meetings:v.meetings,contacts:v.contacts,note:v.note,updatedAt:v.updatedAt};}
 const cr=s.contactResults??{};if(!cr||typeof cr!=="object"||Array.isArray(cr)||Object.keys(cr).length>5000)throw Error("Archivio contatti non valido.");
 for(const [k,v] of Object.entries(cr)){if(!/^[a-z0-9-]{1,60}\|\d{4}-\d{2}-\d{2}$/.test(k)||!valid(k.slice(-10))||!v||!["Non raggiunto","Contattato","Incontro concordato","Non interessato","Non ricontattare"].includes(v.status)||typeof v.updatedAt!=="string"||!Number.isFinite(Date.parse(v.updatedAt))||!(v.next===""||valid(v.next)))throw Error("Esito non valido: "+k);out.contactResults[k]={status:v.status,next:v.status==="Non ricontattare"?"":v.next,updatedAt:v.updatedAt};}
 if(JSON.stringify(out).length>800000)throw Error("Archivio troppo grande per la sincronizzazione.");return out;
}
function mergeStates(a,b,base,resolve){
 a=normalize(a);b=normalize(b);const previous=base?normalize(base):null,eq=(x,y)=>canonical(x)===canonical(y);
 const pick=(key,x,y,old)=>{if(eq(x,y))return x;if(x===undefined)return y;if(y===undefined)return x;if(previous&&eq(x,old))return y;if(previous&&eq(y,old))return x;return resolve(key,x,y);};
 const aBlank=Object.keys(a.days).length===0&&Object.keys(a.contactResults).length===0&&a.anchor===DEFAULT,bBlank=Object.keys(b.days).length===0&&Object.keys(b.contactResults).length===0&&b.anchor===DEFAULT;
 const result={anchor:aBlank?b.anchor:bBlank?a.anchor:pick("Partenza rotazione",a.anchor,b.anchor,previous?.anchor),days:{},contactResults:{}};
 for(const group of ["days","contactResults"])for(const k of new Set([...Object.keys(a[group]),...Object.keys(b[group])])){const x=a[group][k],y=b[group][k];if(group==="contactResults"&&(x?.status==="Non ricontattare"||y?.status==="Non ricontattare"))result[group][k]=x?.status==="Non ricontattare"?x:y;else result[group][k]=pick((group==="days"?"Consuntivo ":"Esito attività ")+k,x,y,previous?.[group]?.[k]);}
 return normalize(result);
}
function chooseConflict(key,a,b){const choice=prompt("Due versioni diverse: "+key+"\nLOCALE: "+JSON.stringify(a)+"\nCLOUD/FILE: "+JSON.stringify(b)+"\nDigita LOCALE o CLOUD per scegliere. Annulla conserva entrambe.");if(choice?.trim().toUpperCase()==="LOCALE")return a;if(choice?.trim().toUpperCase()==="CLOUD")return b;throw Error("Conflitto non risolto. Nessuna fusione eseguita.");}
function cloudMessage(t){if(syncStatus)syncStatus.textContent=t;}
async function request(path,opts={},auth=false){
 const headers={"apikey":PUBLISHABLE,"Content-Type":"application/json",...(opts.headers||{})};if(auth){if(!session||Date.now()>session.expires-30000)throw Error("Sessione scaduta: accedi nuovamente.");headers.Authorization="Bearer "+session.token;}
 const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),15000);
 try{const response=await fetch(CLOUD_URL+path,{...opts,headers,signal:controller.signal,cache:"no-store"});const data=await response.json().catch(()=>null);if(!response.ok)throw Error("Servizio cloud: HTTP "+response.status+" · "+String(data?.msg||data?.message||data?.error_description||"richiesta non riuscita").slice(0,180));return data;}finally{clearTimeout(timer);}
}
function localBase(){try{return JSON.parse(localStorage.getItem(BASEKEY)||"null");}catch{return null;}}
function backupLocal(s){localStorage.setItem(BACKUPKEY,JSON.stringify({type:"ztd-coach-v1",data:s,exportedAt:new Date().toISOString()}));}
async function synchronize(manual=false){
 if(env()!=="live"||contextEnv!=="live"||!session||syncing)return;
 syncing=true;const currentSession=session;cloudMessage("Sincronizzazione in corso…");
 if(dialog)dialog.inert=true;
 try{
  const owner=session.uid,base=localBase();if(base&&base.owner!==owner)throw Error("Questo browser è già associato a un altro account. Esporta i dati e usa il tuo account originale.");
  const rawBefore=localStorage.getItem(KEY),local=normalize(read("live")),rows=await request("/rest/v1/ztd_coach_sync_v1?select=revision,payload&user_id=eq."+encodeURIComponent(owner),{},true);
  if(!Array.isArray(rows)||rows.length>1)throw Error("Risposta cloud inattesa.");
  const remote=rows[0],merged=remote?mergeStates(local,remote.payload,base?.data,manual?chooseConflict:(k)=>{throw Error("Conflitto: "+k+". Premi Sincronizza per scegliere la versione.");}):local;
  if(session!==currentSession||env()!=="live"||localStorage.getItem(KEY)!==rawBefore)throw Error("Dati locali cambiati durante la sincronizzazione. Riprova.");
  if(canonical(local)!==canonical(merged))backupLocal(local);
  if(!remote){await request("/rest/v1/ztd_coach_sync_v1",{method:"POST",headers:{Prefer:"return=representation"},body:JSON.stringify({user_id:owner,revision:1,payload:merged})},true);}
  else if(canonical(normalize(remote.payload))!==canonical(merged)){const out=await request("/rest/v1/ztd_coach_sync_v1?user_id=eq."+encodeURIComponent(owner)+"&revision=eq."+encodeURIComponent(remote.revision),{method:"PATCH",headers:{Prefer:"return=representation"},body:JSON.stringify({payload:merged,revision:Number(remote.revision)+1,updated_at:new Date().toISOString()})},true);if(!Array.isArray(out)||out.length!==1)throw Error("Il cloud è cambiato da un altro dispositivo. Riprova.");}
  if(localStorage.getItem(KEY)!==rawBefore)throw Error("Un'altra scheda ha modificato i dati locali. Riprova prima di chiudere.");
  localStorage.setItem(KEY,JSON.stringify(merged));localStorage.setItem(BASEKEY,JSON.stringify({owner,data:merged}));cloudMessage("Sincronizzato · "+Object.keys(merged.days).length+" consuntivi · "+Object.keys(merged.contactResults).length+" esiti attività · "+new Date().toLocaleTimeString("it-IT"));if(canonical(local)!==canonical(merged)&&onSynced)onSynced(merged);
 }catch(e){cloudMessage("Non sincronizzato: "+e.message+" I dati locali restano disponibili.");}finally{syncing=false;if(dialog)dialog.inert=false;}
}
function downloadBackup(s){const blob=new Blob([JSON.stringify({type:"ztd-coach-v1",data:normalize(s),exportedAt:new Date().toISOString()},null,2)],{type:"application/json"}),url=URL.createObjectURL(blob),a=el("a");a.href=url;a.download="ZTD-ordine-servizio-"+today()+".json";document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),2000);}
function syncPanel(refresh){
 const x=box("SINCRONIZZAZIONE SMARTPHONE ↔ PC");onSynced=refresh;syncStatus=el("p",contextEnv==="demo"?"Prova: nessun accesso al cloud.":"Archivio locale. Accedi con lo stesso account su smartphone e PC.","coach-status");syncStatus.setAttribute("role","status");x.append(syncStatus);
 if(contextEnv==="demo"){x.append(el("p","La simulazione non trasferisce dati reali. Nell'operativo sono disponibili accesso privato, esportazione e importazione.","coach-muted"));return x;}
 const e=input("email",""),pw=input("password","");e.autocomplete="email";pw.autocomplete="current-password";const g=el("div",undefined,"coach-grid");g.append(label("Email account ZTD",e),label("Password",pw));x.append(g);
 const row=el("div",undefined,"coach-row");
 async function authenticate(signup){
  if(syncing)return;if(!e.value.trim()||pw.value.length<6){cloudMessage("Inserisci email e password di almeno 6 caratteri.");return;}
  if(signup&&!confirm("Creare un nuovo account ZTD con questa email? Potrebbe essere richiesta la conferma via email."))return;
  syncing=true;cloudMessage("Connessione all'archivio privato…");
  try{const result=await request(signup?"/auth/v1/signup":"/auth/v1/token?grant_type=password",{method:"POST",body:JSON.stringify({email:e.value.trim(),password:pw.value})});pw.value="";
   if(!result?.access_token){cloudMessage("Controlla la tua email e conferma la registrazione, poi torna qui e accedi.");return;}
   if(!result.user?.id||!result.user?.email_confirmed_at)throw Error("Account non verificato.");const b=localBase();if(b&&b.owner!==result.user.id)throw Error("Questo browser è associato a un altro account.");session={uid:result.user.id,token:result.access_token,expires:Date.now()+Number(result.expires_in||3600)*1000};cloudMessage("Accesso verificato. Premi Sincronizza per unire gli archivi.");
  }catch(err){pw.value="";cloudMessage("Accesso non riuscito: "+err.message);}finally{syncing=false;}
 }
 row.append(btn("Accedi",()=>authenticate(false),"coach-primary"),btn("Crea account",()=>authenticate(true)),btn("Sincronizza",()=>synchronize(true)),btn("Esci",()=>{session=null;pw.value="";cloudMessage("Accesso cloud chiuso. I dati locali rimangono.");}));
 x.append(row,el("p","Prima esporta dal telefono. Usa la stessa email e password su entrambi i dispositivi. Dopo l'accesso, sincronizza; i nuovi salvataggi si sincronizzano durante la sessione. Le password non vengono salvate in questo modulo.","coach-muted"));
 const transfer=el("div",undefined,"coach-row"),file=input("file","");file.accept=".json,application/json";file.hidden=true;file.onchange=async()=>{try{const selected=file.files?.[0];if(!selected)return;if(selected.size>1500000)throw Error("File troppo grande.");const raw=JSON.parse(await selected.text());if(raw.type!=="ztd-coach-v1")throw Error("Backup ordine di servizio non valido.");const local=normalize(read("live")),merged=mergeStates(local,raw.data,null,chooseConflict);backupLocal(local);write("live",merged);refresh(merged);cloudMessage("Backup importato e unito; nessun record cancellato.");}catch(err){cloudMessage("Importazione non riuscita: "+err.message);}finally{file.value="";}};
 transfer.append(btn("Esporta backup JSON",()=>{try{downloadBackup(read("live"));}catch(err){cloudMessage(err.message);}}),btn("Importa backup JSON",()=>file.click()),btn("Esporta copia prima della fusione",()=>{try{const b=JSON.parse(localStorage.getItem(BACKUPKEY)||"null");if(!b)throw Error("Nessuna copia precedente disponibile.");downloadBackup(b.data);}catch(err){cloudMessage(err.message);}}));x.append(transfer,file);if(session)cloudMessage("Sessione cloud disponibile · premi Sincronizza.");return x;
}
function contactPanel(p,status){
 const x=box("ATTIVITÀ COMMERCIALI · VIE E SCHEDE CONTATTO");
 const demo=contextEnv==="demo";
 x.append(el("p",demo?"Stai consultando le attività reali in modalità prova. Gli esiti qui sono simulati.":"Recapiti pubblici da siti ufficiali, Comune, Turismo Avigliana e directory consultati il 18 dicembre 2026. Non sono stati verificati con telefonata; conferma operatività, orari e disponibilità. Nessuna comunicazione automatica.","coach-muted"));
 if(demo){
   const go=btn("Passa all'ambiente operativo",()=>{if(demoPage){location.assign("https://josephsocialmedia2-spec.github.io/joseph-link-in-bio-Copia/gestione/ztd/#ztd-networking");return;}const mode=document.getElementById("mode");if(mode){dialog.close();mode.value="live";mode.dispatchEvent(new Event("change",{bubbles:true}));open();}},"coach-primary");x.append(go);
 }
 const list=p.returnRoute?p.contactIds.map(id=>PUBLIC_CONTACTS.find(r=>r[0]===id)).filter(Boolean):PUBLIC_CONTACTS.filter(r=>Number(r[9])===p.week);
 const byRoad=new Map();
 const roads=[...new Set([...p.roads,...(p.returnRoute?[]:p.z[2]),...list.map(r=>r[2].split(",")[0])])];
 for(const road of roads){byRoad.set(road,[]);}
 for(const row of list){const road=row[2].split(",")[0];byRoad.get(road).push(row);}
 const priority=p.roads;
 let saved={};try{saved=read(contextEnv).contactResults||{};}catch(err){status.textContent="Archivio esiti non leggibile: "+err.message;return x;}
 const due=Object.entries(saved).filter(([k,v])=>v.next&&v.next<=p.iso&&!Object.entries(saved).some(([kk,vv])=>kk.startsWith(k.split("|")[0]+"|")&&(vv.status==="Non ricontattare"||kk>k))).map(([k])=>k.split("|")[0]);
 const followupIds=new Set(due);
 x.append(el("p",list.length+" attività censite · "+roads.length+" vie o piazze · "+list.filter(r=>priority.includes(r[2].split(",")[0])).length+" tappe nelle vie di oggi","coach-muted"));
 const dueCount=list.filter(r=>followupIds.has(r[0])).length;
 if(dueCount)x.append(el("p",dueCount+" richiami concordati da gestire in questa zona.","coach-eyebrow"));
 const toolbar=el("div",undefined,"coach-row"), search=input("search","");search.placeholder="Cerca negozio o via";search.setAttribute("aria-label","Cerca negozio o via");x.append(search,toolbar);const groups=[];
 const toggle=btn("Espandi tutte le vie",()=>{const open=groups.some(g=>!g.open);groups.forEach(g=>g.open=open);toggle.textContent=open?"Riduci le vie":"Espandi tutte le vie";});toolbar.append(toggle);
 for(const [road,rows] of byRoad){
  rows.sort((a,b)=>{const num=s=>Number(s.match(/,\s*(\d+)/)?.[1]||0);return num(a[2])-num(b[2])||a[1].localeCompare(b[1],"it")});
  const group=el("details",undefined,"coach-road");groups.push(group);group.open=priority.includes(road)||rows.some(r=>followupIds.has(r[0]));
  const heading=el("summary",(p.returnRoute?"Tappa "+(p.roads.indexOf(road)+1)+" · ":"")+road+" · "+rows.length+(priority.includes(road)?" · OGGI":""));group.append(heading);
  const roadMap="https://www.google.com/maps/search/?api=1&query="+encodeURIComponent(road+", "+p.z[1]+", Torino, Italia");
  group.append(link("Apri la via in Maps",roadMap));
  if(!rows.length)group.append(el("p","Nessuna attività con recapito sufficientemente confermato su questa via. Censimento sul posto.","coach-muted"));
  for(const [id,name,address,phone,email,web,source,hours,note] of rows){
   const card=el("section",undefined,"coach-box coach-contact"),prior=Object.entries(saved).filter(([k])=>k.startsWith(id+"|")).sort((a,b)=>b[0].localeCompare(a[0])),record=saved[id+"|"+p.iso]||{},opposed=prior.some(([,v])=>v.status==="Non ricontattare");
   card.dataset.search=(name+" "+address).toLocaleLowerCase("it");
   card.append(el("h3",name),el("p",address+", "+p.z[1]+" (TO)"),el("p",phone?"+39 "+phone:"Telefono non utilizzabile: da verificare"));
   card.append(el("p",hours?"Orari indicati: "+hours:"Orari da verificare prima della visita.","coach-muted"));if(note)card.append(el("p",note,"coach-muted"));
   if(prior.length)card.append(el("p","Ultimo esito: "+prior[0][0].slice(-10)+" · "+prior[0][1].status+(prior[0][1].next?" · Richiamo "+prior[0][1].next:""),"coach-muted"));if(opposed)card.append(el("p","NON RICONTATTARE · opposizione registrata.","coach-eyebrow"));if(!opposed&&followupIds.has(id))card.append(el("p","RICHIAMO CONCORDATO · da gestire","coach-eyebrow"));
   const actions=el("div",undefined,"coach-row");
   if(!demo&&!opposed&&phone){const call=el("a","Chiama +39 "+phone,"coach-link coach-primary");call.href="tel:+39"+phone;actions.append(call);}
   if(demo&&!opposed)actions.append(btn("Simula esito",()=>{status.textContent="Simulazione: nessun contatto reale effettuato.";}));
   actions.append(link("Maps","https://www.google.com/maps/search/?api=1&query="+encodeURIComponent(name+" "+address+" "+p.z[1]+" TO")),link("Fonte recapiti",source));if(web&&web!==source)actions.append(link("Sito / pagina ufficiale",web));card.append(actions);
   const sel=el("select");for(const value of ["","Non raggiunto","Contattato","Incontro concordato","Non interessato","Non ricontattare"]){const o=el("option",value||"Seleziona esito");o.value=value;sel.append(o);}sel.value=record.status||"";const next=input("date",record.next||"");
   card.append(label(demo?"Esito simulato":"Esito effettivo",sel),label("Richiamo concordato (facoltativo)",next),btn(demo?"Salva prova":"Salva esito",()=>{try{if(!sel.value)throw Error("Seleziona un esito.");const latest=read(contextEnv).contactResults||{};if(Object.entries(latest).some(([k,v])=>k.startsWith(id+"|")&&v.status==="Non ricontattare")&&sel.value!=="Non ricontattare")throw Error("Opposizione registrata: non ricontattare.");if(next.value&&(!valid(next.value)||next.value<p.iso))throw Error("Data richiamo non valida.");const s=read(contextEnv);write(contextEnv,{...s,contactResults:{...(s.contactResults||{}),[id+"|"+p.iso]:{status:sel.value,next:sel.value==="Non ricontattare"?"":next.value,updatedAt:new Date().toISOString()}}});status.textContent=demo?"Esito simulato salvato. Nessun dato reale modificato.":"Esito salvato nel registro dell'ordine di servizio. Nessuna comunicazione inviata.";if(sel.value==="Non ricontattare"){actions.replaceChildren(el("p","Contatto bloccato · non ricontattare."));}}catch(err){status.textContent=err.message;}}));
   group.append(card);
  }
  x.append(group);
 }
 search.addEventListener("input",()=>{const q=search.value.trim().toLocaleLowerCase("it");for(const g of groups){const cards=[...g.querySelectorAll(".coach-contact")];const matchRoad=g.querySelector("summary").textContent.toLocaleLowerCase("it").includes(q);let visible=matchRoad;for(const c of cards){const show=!q||matchRoad||c.dataset.search.includes(q);c.hidden=!show;visible=visible||show;}g.hidden=!!q&&!visible;if(q&&visible)g.open=true;}});
 return x;
}

const env=()=>demoPage||document.getElementById("mode")?.value==="demo"?"demo":"live";
function read(e){if(e==="demo")return memory;const raw=localStorage.getItem(KEY);if(!raw)return {anchor:DEFAULT,days:{}};const s=JSON.parse(raw);if(!s||!valid(s.anchor)||!s.days||typeof s.days!=="object"||Array.isArray(s.days))throw Error("Archivio ordine di servizio non valido.");return s;}
function write(e,s){if(e!==env())throw Error("Ambiente cambiato.");if(syncing)throw Error("Sincronizzazione in corso, riprova al termine.");const data=normalize(s);if(e==="demo")memory=data;else {localStorage.setItem(KEY,JSON.stringify(data));if(session)void synchronize(false);}}
function el(tag,txt,cls){const e=document.createElement(tag);if(txt!==undefined)e.textContent=txt;if(cls)e.className=cls;return e;}
function btn(txt,fn,cls){const b=el("button",txt,cls);b.type="button";b.onclick=fn;return b;}
function link(txt,href,cls="coach-link"){const a=el("a",txt,cls);a.href=href;a.target="_blank";a.rel="noopener noreferrer";return a;}
function label(txt,i){const l=el("label",txt);l.append(i);return l;}
function input(type,value){const i=el("input");i.type=type;i.value=value;return i;}
function box(title){const a=el("section",undefined,"coach-box");a.append(el("h3",title));return a;}
function stop(){voiceToken++;if(playing&&window.speechSynthesis)window.speechSynthesis.cancel();utter=null;playing=false;}
function open(){
stop();if(demoPage){const pause=document.getElementById("pause");if(pause&&!pause.disabled)pause.click();}contextEnv=env();let state,err="";try{state=read(contextEnv);}catch(e){state={anchor:DEFAULT,days:{}};err=e.message;}
if(!dialog){dialog=el("dialog");dialog.id="ztd-coach-dialog";dialog.setAttribute("aria-label","Ordine di servizio giornaliero");document.body.append(dialog);dialog.addEventListener("close",stop);dialog.addEventListener("cancel",stop);}
dialog.replaceChildren();let date=today(),anchor=state.anchor,override=null,returnMode=date===RETURN_DATE;
const h=el("div",undefined,"coach-head"),ht=el("div");ht.append(el("div","ACQUISIZIONE · ORDINE DI SERVIZIO","coach-eyebrow"),el("h2","Cosa faccio oggi?"),el("p",contextEnv==="demo"?"DEMO · schede reali in consultazione; esiti simulati, nessuna scrittura negli archivi reali":"OPERATIVO · salvataggio locale separato da CRM e KPI","coach-muted"));h.append(ht,btn("Chiudi ×",()=>dialog.close()));dialog.append(h);
const dates=box("Rotazione territoriale"),grid=el("div",undefined,"coach-grid"),di=input("date",date),ai=input("date",anchor),status=el("p",err,"coach-status"),zb=el("div",undefined,"coach-zones"),body=el("div");status.setAttribute("role","status");grid.append(label("Giornata",di),label("Lunedì di partenza · settimana 1",ai));dates.append(grid,el("p","Rotazione continua di 4 settimane. Partenza iniziale 7 dicembre 2026, modificabile. L'anteprima di un'altra zona non cambia la rotazione.","coach-muted"),btn("Salva partenza",()=>{try{if(!valid(ai.value))throw Error("Inserire una data valida.");const next=monday(ai.value);write(contextEnv,{...read(contextEnv),anchor:next});anchor=next;ai.value=next;override=null;returnMode=false;render();status.textContent="Partenza salvata.";}catch(e){status.textContent=e.message;}}),zb);dialog.append(syncPanel(merged=>{anchor=merged.anchor;ai.value=anchor;override=null;render();}),dates,body,status);
function render(){
 stop();if(!valid(date)){status.textContent="Data non valida.";return;}const p=returnMode?returnPlan(date,anchor,override):plan(date,anchor,override);zb.replaceChildren();const backRoute=btn("Rientro in auto · Avigliana → Sant’Ambrogio",()=>{override=null;returnMode=true;render();},"coach-primary");backRoute.setAttribute("aria-current",String(returnMode));zb.append(backRoute);zones.forEach((z,i)=>{const b=btn("Settimana "+(i+1)+" · "+z[0],()=>{override=i+1;returnMode=false;render();});b.setAttribute("aria-current",String(!returnMode&&p.week===i+1));zb.append(b);});zb.append(btn("Rotazione automatica",()=>{override=null;returnMode=false;render();}));body.replaceChildren();
 const r=box(p.returnRoute?"01 · PARTENZA, TAPPE E RIENTRO":"01 · ZONA E VIE DI OGGI");
 r.append(el("p",days[p.dow]+" · "+p.iso+" · "+(p.returnRoute?p.z[0]:"Settimana "+p.week+" · "+p.z[0])));
 if(p.returnRoute){
   r.append(el("p","PARTENZA · Stazione di Avigliana"),el("p",p.z[3],"coach-muted"));
   const itinerary=el("ol",undefined,"coach-return-stops");
   p.stops.forEach(record=>itinerary.append(el("li",record[2]+" · "+record[1])));
   r.append(itinerary,el("p","ARRIVO · Piazza XXV Aprile, Sant’Ambrogio di Torino"),el("p","Stima del percorso in auto del 18/12/2026: 6,6 km · circa 12 min di guida, soste escluse. Google Maps ricalcola il tragitto aggiornato.","coach-muted"));
 }else r.append(el("p",p.roads[0]+" → "+p.roads[1]),el("p",p.z[3],"coach-muted"));
 const rr=el("div",undefined,"coach-row");if(contextEnv==="live"||p.returnRoute){rr.append(link(p.returnRoute?"Naviga tutte le tappe del rientro":"Apri navigatore Google Maps",p.maps,"coach-link coach-primary"));if(!p.returnRoute)rr.append(link("Cerca attività della zona",p.search));}else rr.append(btn("Mostra link Maps (prova)",()=>{status.textContent=p.maps;}));
 r.append(rr,el("p",p.returnRoute?"Conferma gli orari delle attività e la disponibilità di sosta prima di partire.":"Vie e focus dal piano fornito. Percorso, civici e accessibilità da confermare in Maps; non sono stati verificati automaticamente.","coach-muted"));body.append(r);
 const relationshipObjection="Certamente, non cercavo necessariamente qualcuno oggi. Mi interessa instaurare un rapporto nel tempo. Posso lasciarle il riferimento del mio sito?",relationshipObjective="Ottenere un incontro, lasciare un riferimento e costruire una relazione. Non necessariamente acquisire subito un immobile.";
 const t=box("02 · OBIETTIVO TELEFONICO · 30 MIN");t.append(el("p",p.calls?p.calls+" "+(p.dow===5?"richiami concordati":"attività locali da contattare")+".":"Nessuna telefonata obbligatoria."),el("h3",p.dow===5?"Script di richiamo":p.dow===0?"Riposo":"Script telefonico — 30 secondi"),el("div",p.script,"coach-script"),btn("Copia script",async()=>{try{await navigator.clipboard.writeText(p.script);status.textContent="Script copiato.";}catch{status.textContent="Copia manualmente lo script.";}}),el("p","Contatta solo interlocutori per i quali hai verificato il presupposto applicabile e l'assenza di opposizioni. Nessuna richiesta di acquisto inventata o chiamata automatica.","coach-muted"));if(p.calls>0){t.append(el("h3",'Se risponde: "Non conosco nessuno".'),el("div",relationshipObjection,"coach-script"),btn("Copia risposta",async()=>{try{await navigator.clipboard.writeText(relationshipObjection);status.textContent="Risposta copiata.";}catch{status.textContent="Copia manualmente la risposta.";}}),el("h3","Obiettivo della telefonata"),el("p",relationshipObjective));}body.append(t,contactPanel(p,status));
 const f=box("03 · OBIETTIVO SUL CAMPO · 90 MIN");f.append(el("p",p.field),el("p","Priorità a relazioni, passaparola spontaneo e contenuti utili; niente raccolta di dati dei vicini o invii non autorizzati.","coach-muted"));body.append(f);
 const c=box("04 · CONTROLLO SERALE");c.append(el("p","Quante attività hai contattato, quanti incontri hai fatto e quanti nuovi riferimenti autorizzati hai registrato?"));let record={};try{record=read(contextEnv).days[date+"|"+p.week]||{};}catch(e){status.textContent=e.message;}const cg=el("div",undefined,"coach-grid"),nums={};for(const [k,n] of [["calls","Telefonate effettuate"],["visits","Attività visitate"],["meetings","Incontri concordati"],["contacts","Nuovi riferimenti autorizzati"]]){const a=input("number",Number.isInteger(record[k])&&record[k]>=0?record[k]:0);a.min="0";a.max="9999";a.step="1";nums[k]=a;cg.append(label(n,a));}const note=el("textarea");note.maxLength=400;note.value=typeof record.note==="string"?record.note:"";c.append(cg,label("Note operative (senza nomi, telefoni o dati di terzi)",note),btn("Salva consuntivo",()=>{try{const result={};for(const [k,a] of Object.entries(nums)){const n=Number(a.value);if(a.value===""||!Number.isInteger(n)||n<0||n>9999)throw Error("Inserire interi da 0 a 9999.");result[k]=n;}result.note=note.value.slice(0,400);if(/[\w.+-]+@[\w.-]+\.[a-z]{2,}|\b(?:\+?39[\s.-]?)?\d(?:[\s.-]?\d){8,}\b/i.test(result.note))throw Error("Rimuovere email e telefoni dalle note.");result.updatedAt=new Date().toISOString();const s=read(contextEnv);write(contextEnv,{...s,days:{...s.days,[date+"|"+p.week]:result}});status.textContent=contextEnv==="demo"?"Consuntivo fittizio salvato in memoria.":"Consuntivo salvato nel browser; non trasferito al CRM.";}catch(e){status.textContent=e.message;}},"coach-primary"));body.append(c);
 const narration=[p.returnRoute?"Partenza dalla stazione di Avigliana. Tappe: "+p.stops.map(r=>r[2]+" "+r[1]).join("; ")+". Arrivo a Sant’Ambrogio di Torino.":p.z[0]+". Settimana "+p.week+". "+p.roads.join(" e ")+".",p.calls?"Obiettivo telefonico: "+p.calls+" contatti in trenta minuti.":"Oggi nessuna telefonata obbligatoria.",p.field,"Stasera registra telefonate, attività visitate, incontri e nuovi riferimenti autorizzati."],v=box("VOCE E SOTTOTITOLI"),caption=el("p","Premi Ascolta per leggere l'ordine di servizio.","coach-caption");caption.setAttribute("aria-live","polite");v.append(caption);function speak(){stop();if(!window.speechSynthesis||typeof SpeechSynthesisUtterance==="undefined"){caption.textContent=narration.join(" ");status.textContent="Usa Google Traduttore per ascoltare.";return;}const token=++voiceToken;let i=0;playing=true;const next=()=>{if(token!==voiceToken||!dialog.open)return;if(i>=narration.length){playing=false;utter=null;return;}const line=narration[i++];caption.textContent=line;utter=new SpeechSynthesisUtterance(line);utter.lang="it-IT";const vs=window.speechSynthesis.getVoices().filter(x=>x.lang.toLowerCase().startsWith("it"));utter.voice=vs.find(x=>/google/i.test(x.name))||vs[0]||null;utter.onend=next;utter.onerror=()=>{if(token===voiceToken){playing=false;caption.textContent=narration.join(" ");status.textContent="Voce non disponibile; usa Google Traduttore.";}};window.speechSynthesis.speak(utter);};next();}
 const vr=el("div",undefined,"coach-row");vr.append(btn("▶ Ascolta",speak),btn("Interrompi",stop),link("Google Traduttore ↗","https://translate.google.com/?sl=it&tl=en&text="+encodeURIComponent(narration.join(" "))+"&op=translate"));v.append(vr,el("p","Voce Google italiana se disponibile nel browser; altrimenti voce italiana di sistema. Google Traduttore si apre separatamente.","coach-muted"));body.append(v);
}
di.onchange=()=>{if(valid(di.value)){date=di.value;override=null;returnMode=date===RETURN_DATE;render();}else status.textContent="Data non valida.";};ai.onchange=()=>{if(valid(ai.value)){anchor=monday(ai.value);override=null;returnMode=false;render();status.textContent="Anteprima della partenza. Premi Salva partenza per confermare.";}};render();if(!dialog.open)dialog.showModal();
}
function mount(){if(document.getElementById("ztd-coach-launch"))return;const header=demoPage?document.querySelector("main > header"):document.querySelector("#ztd-networking .nw-map-header");if(!header)return;document.head.append(el("style",css));const b=btn("COSA FACCIO OGGI?",open,"ztd-coach-red");b.id="ztd-coach-launch";b.append(el("small","ORDINE DI SERVIZIO · 4 ZONE · MAPS · TELEFONATE · TERRITORIO"));header.after(b);}
if(document.readyState==="complete")mount();else document.addEventListener("DOMContentLoaded",mount,{once:true});
})();