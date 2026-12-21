/* CASE247: event-derived shared state. No contacts or credentials in browser persistence. */
(function(root,factory){const api=factory();if(typeof module==="object"&&module.exports)module.exports=api;else root.Case247=api})(typeof window==="undefined"?globalThis:window,function(){
"use strict";
const ZONES=["Avigliana","Almese","Condove","Alta Valle Susa"], SOURCES=["Social","Farming","Radar","Rivista","Newsletter","Lettere","Passaparola"], NETWORKS=["Facebook","Instagram","TikTok","LinkedIn"], MODULES=["Agenda","CRM","Farming","Radar","Social","Reel","Rivista","Newsletter","Lettere","Mercato","Passaparola","Report"];
const ALL_NETWORKS=[...NETWORKS,"YouTube","Pinterest","X"];
const ALTA=["Bardonecchia","Oulx","Sestriere","Sauze d'Oulx","Sauze di Cesana","Cesana Torinese","Claviere","Salbertrand","Exilles","Chiomonte","Gravere","Giaglione","Venaus","Novalesa","Moncenisio","Pragelato","Susa"];
const normal=s=>String(s||"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/[^a-z0-9]/g,"");
function zoneFor(s){return ZONES.find(x=>normal(x)===normal(s))|| (ALTA.some(x=>normal(x)===normal(s))?"Alta Valle Susa":null)}
function day(now=new Date()){return new Intl.DateTimeFormat("sv-SE",{timeZone:"Europe/Rome",year:"numeric",month:"2-digit",day:"2-digit"}).format(now)}
function dateOk(s){return /^\d{4}-\d{2}-\d{2}$/.test(s)&&Number.isFinite(Date.parse(s+"T00:00:00Z"))&&new Date(s+"T00:00:00Z").toISOString().slice(0,10)===s}
const textOk=(s,n=180)=>typeof s==="string"&&!!s.trim()&&s.length<=n;
function proofUrl(s,network){try{let u=new URL(s);let hosts={Facebook:["facebook.com","www.facebook.com","m.facebook.com"],Instagram:["instagram.com","www.instagram.com"],TikTok:["tiktok.com","www.tiktok.com","vm.tiktok.com"],LinkedIn:["linkedin.com","www.linkedin.com"],YouTube:["youtube.com","www.youtube.com","youtu.be"],Pinterest:["pinterest.com","www.pinterest.com","pin.it"],X:["x.com","www.x.com","twitter.com","www.twitter.com"]};if(u.protocol!=="https:"||u.username||u.password||!hosts[network]?.includes(u.hostname))return false;let p=u.pathname;return network==="YouTube"?(/^\/(shorts|watch|live)\b/.test(p)||u.hostname==="youtu.be"&&p.length>1):network==="Pinterest"?(/^\/pin\//.test(p)||u.hostname==="pin.it"&&p.length>1):network==="X"?/\/status\/\d+/.test(p):network==="Instagram"?/^\/(p|reel|tv)\/[^/]+/.test(p):network==="TikTok"?/\/video\/\d+/.test(p):network==="LinkedIn"?/\/feed\/update\/|\/posts\//.test(p):/\/posts\/|\/videos\/|\/reel\/|\/permalink\.php|\/story\.php|\/share\//.test(p)}catch{return false}}
const validRef=s=>typeof s==="string"&&/^[A-Za-z0-9][A-Za-z0-9._ -]{0,79}$/.test(s);
function makeEvent(kind,data,id,at){return {id,kind,at,data:{...data}}}
function reduce(events) {
 const reels=Object.create(null),leads=Object.create(null),comparables=Object.create(null),seen=new Set(),rejected=[];
 for(const e of events||[]){
  if(!e||!textOk(e.id,100)||seen.has(e.id))continue;seen.add(e.id);
  const x=e.data||{},fail=(reason)=>rejected.push({id:e.id,reason});
  try {
   if(e.kind==="REEL_CREATE"){
    if(!ZONES.includes(x.zone)||!dateOk(x.date)||!textOk(x.title,140)||!validRef(x.reelId)||reels[x.reelId]||Object.values(reels).filter(r=>r.date===x.date).length>=3)throw Error("Reel non valido o limite giornaliero");
    reels[x.reelId]={id:x.reelId,date:x.date,zone:x.zone,title:x.title,done:false,scheduled:false,plans:{},published:{}};
   }else if(e.kind==="REEL_DONE"){
    const r=reels[x.reelId];if(!r||r.done)throw Error("Reel assente o già completato");r.done=true;
   }else if(e.kind==="REEL_SCHEDULED"){
    const r=reels[x.reelId];if(!r?.done||r.scheduled)throw Error("Reel non prodotto o già programmato");r.scheduled=true;
   }else if(e.kind==="SOCIAL_PLAN"){
    const r=reels[x.reelId];if(!r?.done||!ALL_NETWORKS.includes(x.network)||r.plans[x.network]||r.published[x.network]||!textOk(x.utm,1000))throw Error("Piano distribuzione non valido o duplicato");
    const u=new URL(x.utm);if(u.protocol!=="https:"||u.username||u.password||!["josephdigitalstrategist.com","www.josephdigitalstrategist.com","josephsocialmedia2-spec.github.io","lasacraimmobiliare.it","www.lasacraimmobiliare.it"].includes(u.hostname)||u.searchParams.get("utm_content")!==r.id)throw Error("UTM non autorizzato");r.plans[x.network]={utm:x.utm};
   }else if(e.kind==="SOCIAL_PUBLISHED"){
    const r=reels[x.reelId];if(!r?.done||!ALL_NETWORKS.includes(x.network)||!proofUrl(x.url,x.network)||r.published[x.network])throw Error("Prova post non valida o già registrata");
    if(Object.values(reels).some(other=>Object.values(other.published).some(p=>p.url===x.url)))throw Error("Permalink già attribuito");if(x.date&&(!dateOk(x.date)||x.date<r.date))throw Error("Data pubblicazione non valida");r.published[x.network]={url:x.url,at:e.at,date:x.date||e.at.slice(0,10),postId:x.postId||null};
   }else if(e.kind==="LEAD_CAPTURE"){
    if(!validRef(x.ref)||!ZONES.includes(x.zone)||!SOURCES.includes(x.source)||!dateOk(x.date)||x.confirmed!==true||leads[x.ref])throw Error("Riferimento CRM, fonte o conferma non valida; possibile duplicato");
    if(x.reelId&&(!reels[x.reelId]?.done||reels[x.reelId].zone!==x.zone||x.source!=="Social"||!Object.keys(reels[x.reelId].published).length))throw Error("Campagna non pubblicata o zona incoerente");
    if(x.network&&(!x.reelId||!reels[x.reelId]?.published[x.network]))throw Error("Canale non pubblicato");leads[x.ref]={ref:x.ref,zone:x.zone,source:x.source,date:x.date,reelId:x.reelId||null,network:x.network||null,evidence:x.evidence||null,stage:"INTERESSATO",appointment:null,mandate:null,callback:null};
   }else if(e.kind==="CALLBACK"){
    const l=leads[x.ref];if(!l||l.stage==="INCARICO"||!dateOk(x.date))throw Error("Richiamo non valido");l.callback=x.date;
   }else if(e.kind==="APPOINTMENT"){
    const l=leads[x.ref];if(!l||l.stage==="INCARICO"||!dateOk(x.date)||!(x.attended===true||/^([01]\d|2[0-3]):[0-5]\d$/.test(x.time))||x.confirmed!==true||!validRef(x.proof))throw Error("Appuntamento non confermato");
    l.appointment={date:x.date,time:x.time||null,attended:x.attended===true,proof:x.proof,recorded:e.at,comparison:x.comparison||null};l.stage="APPUNTAMENTO";l.callback=null;
   }else if(e.kind==="MANDATE"){
    const l=leads[x.ref];if(!l?.appointment||l.stage==="INCARICO"||x.confirmed!==true||!validRef(x.proof)||!dateOk(x.date)||x.date<l.appointment.date)throw Error("Incarico non confermato o precedente all'appuntamento");
    l.mandate={date:x.date,proof:x.proof};l.stage="INCARICO";
   }else if(e.kind==="MARKET_REFERENCE"){
    if(!ZONES.includes(x.zone)||!validRef(x.ref)||!dateOk(x.date)||!textOk(x.title,140))throw Error("Comparabile non valido");
    comparables[x.ref]={...x};
   }else throw Error("Evento sconosciuto");
  }catch(err){fail(err.message)}
 }
 return {reels:Object.values(reels),leads:Object.values(leads),comparables:Object.values(comparables),rejected}
}
function select(state,zone,at=day()){const match=x=>!zone||x.zone===zone,leads=state.leads.filter(match),reels=state.reels.filter(match),comparables=state.comparables.filter(match);
 const queue=reels.filter(r=>r.done).flatMap(r=>[...new Set([...NETWORKS,...Object.keys(r.plans),...Object.keys(r.published)])].map(network=>({reelId:r.id,title:r.title,zone:r.zone,date:r.date,network,post:r.published[network]||null})));
 const appointments=leads.filter(l=>l.appointment).map(l=>({...l.appointment,ref:l.ref,zone:l.zone,source:l.source,mandate:!!l.mandate})).sort((a,b)=>(a.date+a.time).localeCompare(b.date+b.time));
 const count=x=>({interessati:x.length,appuntamenti:x.filter(l=>l.appointment).length,incarichi:x.filter(l=>l.mandate).length});
 const kpi=count(leads),todayReels=reels.filter(r=>r.date===at),todayCompleted=todayReels.filter(r=>r.done).length,recalls=leads.filter(l=>l.callback&&l.callback<=at).length,todayAppointments=appointments.filter(a=>a.date===at&&!a.mandate).length;
 const bySource=SOURCES.map(source=>({label:source,...count(leads.filter(l=>l.source===source))})),byZone=ZONES.filter(z=>!zone||zone===z).map(z=>({label:z,...count(leads.filter(l=>l.zone===z))}));
 return {leads,reels,comparables,queue,appointments,kpi,bySource,byZone,todayReels,todayCompleted,recalls,todayAppointments,
  badges:Object.fromEntries(MODULES.map(m=>[m,m==="Agenda"?todayAppointments:m==="CRM"?recalls:m==="Reel"?todayCompleted+"/3":m==="Social"?queue.filter(x=>!x.post).length:m==="Mercato"?comparables.length:m==="Report"?kpi.incarichi:leads.filter(x=>x.source===m).length]))}
}
function parseRows(rows){if(!rows?.length||JSON.stringify(rows[0])!==JSON.stringify(["event_id","tipo","timestamp","payload_json"]))throw Error("Registro operativo non riconosciuto");return rows.slice(1).filter(r=>r.some(Boolean)).map(r=>{if(r.length!==4)throw Error("Riga registro non valida");return {id:r[0],kind:r[1],at:r[2],data:JSON.parse(r[3])}})}
function toRow(e){return [e.id,e.kind,e.at,JSON.stringify(e.data)]}
return {ZONES,SOURCES,NETWORKS,ALL_NETWORKS,MODULES,zoneFor,day,dateOk,validRef,makeEvent,reduce,select,parseRows,toRow,proofUrl};
});
