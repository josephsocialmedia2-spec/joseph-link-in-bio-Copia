/* CASE247: attribuzione locale, non CRM anagrafico. Nessuna chiamata di rete. */
(function(root,factory){
 const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;
 if(root)root.CASE247Conversion=api;
})(typeof window==='undefined'?null:window,function(){
 'use strict';
 const ZONES=['Avigliana','Almese','Condove','Alta Valle Susa'];
 const CHANNELS=['Facebook','Instagram','TikTok','LinkedIn','YouTube','Pinterest','X'];
 const STAGES=['Proprietario interessato','Appuntamento svolto','Incarico acquisito'];
 const KEY='case247-conversioni-v1';
 const assert=(yes,msg)=>{if(!yes)throw Error(msg)};
 const today=()=>new Date().toLocaleDateString('sv-SE',{timeZone:'Europe/Rome'});
 const validDate=d=>typeof d==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(d)&&Number.isFinite(Date.parse(d))&&new Date(d+'T00:00:00Z').toISOString().slice(0,10)===d;
 const slug=s=>s.toLowerCase().replace(/\s+/g,'-');
 const refOK=s=>typeof s==='string'&&/^[A-Za-z][A-Za-z0-9_-]{2,79}$/.test(s)&&!/(?:\d{9,})/.test(s);
 const empty=()=>({version:1,reels:[],distributions:[],conversions:[],filter:{date:today(),zone:'Tutte'}});
 function load(raw){if(raw===null)return empty();let s=JSON.parse(raw);
  assert(s?.version===1&&Array.isArray(s.reels)&&Array.isArray(s.distributions)&&Array.isArray(s.conversions)&&s.filter&&validDate(s.filter.date)&&['Tutte',...ZONES].includes(s.filter.zone),'Archivio non leggibile: nessuna sovrascrittura.');
  return s;
 }
 function safeLink(raw,channel){
  let u;try{u=new URL(raw)}catch{throw Error('URL non valido.')}
  assert(u.protocol==='https:'&&!u.username&&!u.password,'Usa un URL HTTPS pubblico.');
  const hosts={Facebook:['facebook.com','fb.watch'],Instagram:['instagram.com'],TikTok:['tiktok.com'],LinkedIn:['linkedin.com'],YouTube:['youtube.com','youtu.be'],Pinterest:['pinterest.com','pin.it'],X:['x.com','twitter.com']};
  assert(hosts[channel]?.some(h=>u.hostname===h||u.hostname.endsWith('.'+h)),'Il link non appartiene al canale selezionato.');
  assert(u.pathname!=='/'&&u.pathname.length>3,'Inserisci il permalink del contenuto, non la homepage.');
  const path=u.pathname;
  const patterns={Facebook:/\/(?:posts|reel|videos|share|permalink)\/|\/watch\/?$|\/permalink\.php$|\/story\.php$/,Instagram:/^\/(?:p|reels?|tv)\/[^/]+/,TikTok:/\/video\/\d+|^\/(?:t|v)\//,LinkedIn:/\/(?:posts|feed\/update|pulse)\//,YouTube:/^\/(?:shorts|watch|live)\b/,Pinterest:/^\/pin\//,X:/\/status\/\d+/};
  assert((channel==='YouTube'&&u.hostname==='youtu.be')||(channel==='Facebook'&&u.hostname==='fb.watch')||(channel==='Pinterest'&&u.hostname==='pin.it')||(channel==='TikTok'&&['vm.tiktok.com','vt.tiktok.com'].includes(u.hostname))||patterns[channel].test(path),'Serve un link a un contenuto, non al profilo.');
  const keep=['v','story_fbid','id'];for(const k of [...u.searchParams.keys()])if(!keep.includes(k))u.searchParams.delete(k);u.hash='';
  return u.toString();
 }
 function utm(reel,channel,raw){
  let u;try{u=new URL(raw)}catch{throw Error('Landing URL non valido.')}
  assert(u.protocol==='https:'&&!u.username&&!u.password,'Landing pubblica HTTPS obbligatoria.');
  assert(['josephdigitalstrategist.com','www.josephdigitalstrategist.com','josephsocialmedia2-spec.github.io','lasacraimmobiliare.it','www.lasacraimmobiliare.it'].includes(u.hostname),'Utilizza una landing pubblica autorizzata del progetto.');
  assert(!u.search&&!u.hash,'Usa la landing pulita, senza parametri o dati personali.');
  u.searchParams.set('utm_source',slug(channel));u.searchParams.set('utm_medium','organic_social');
  u.searchParams.set('utm_campaign','case247-'+slug(reel.zone)+'-'+reel.date);
  u.searchParams.set('utm_content',reel.id);
  return u.toString();
 }
 const byId=(a,id)=>a.find(x=>x.id===id);
 const id=()=>globalThis.crypto.randomUUID();
 function apply(s,cmd){
  const n=structuredClone(s),p=cmd.data||{},stamp=new Date().toISOString();
  if(cmd.type==='filter'){
   assert(validDate(p.date)&&['Tutte',...ZONES].includes(p.zone),'Filtro non valido.');n.filter={date:p.date,zone:p.zone};
  }else if(cmd.type==='reel'){
   assert(validDate(p.date)&&ZONES.includes(p.zone),'Data o zona non valida.');
   assert(typeof p.title==='string'&&p.title.trim().length>=2&&p.title.length<=100,'Titolo da 2 a 100 caratteri.');
   assert(!/@|(?:\d[\s.-]*){8,}/.test(p.title),'Non inserire recapiti o dati personali.');
   assert(n.reels.filter(x=>x.date===p.date).length<3,'Sono già presenti 3 Reel per questa giornata.');
   n.reels.push({id:id(),date:p.date,zone:p.zone,title:p.title.trim(),status:'Da produrre',createdAt:stamp});
  }else if(cmd.type==='production'){
   const r=byId(n.reels,p.reelId);assert(r,'Reel non trovato.');
   const stages=['Da produrre','Prodotto','Programmato'];assert(stages.indexOf(p.status)===stages.indexOf(r.status)+1,'Avanza uno stato alla volta.');
   r.status=p.status;
  }else if(cmd.type==='distribution'){
   const r=byId(n.reels,p.reelId);assert(r&&CHANNELS.includes(p.channel),'Reel o canale non valido.');
   assert(r.status!=='Da produrre','Completa prima la produzione.');
   assert(!n.distributions.some(x=>x.reelId===r.id&&x.channel===p.channel),'Canale già associato al Reel.');
   n.distributions.push({id:id(),reelId:r.id,channel:p.channel,utm:utm(r,p.channel,p.landing),status:'Pianificata',createdAt:stamp});
  }else if(cmd.type==='publish'){
   const d=byId(n.distributions,p.distributionId);assert(d&&d.status==='Pianificata','Distribuzione non disponibile.');
   assert(p.confirm===true,'Conferma la pubblicazione effettiva.');
   const link=safeLink(p.link,d.channel);
   assert(!n.distributions.some(x=>x.permalink===link),'Permalink già registrato.');
   assert(validDate(p.date)&&p.date<=today(),'Data pubblicazione effettiva obbligatoria.');
   assert(p.date>=byId(n.reels,d.reelId).date,'Pubblicazione precedente alla giornata del Reel.');
   d.status='Pubblicata';d.permalink=link;d.publishedDate=p.date;d.confirmedAt=stamp;
  }else if(cmd.type==='conversion'){
   const d=byId(n.distributions,p.distributionId);assert(d?.status==='Pubblicata','Associa una pubblicazione effettiva.');
   assert(refOK(p.crmRef)&&refOK(p.evidenceRef),'Inserisci ID CRM e riferimento evidenza interni, non recapiti.');
   assert(p.confirm===true,'Conferma di aver verificato il risultato nel CRM originale.');
   assert(validDate(p.date)&&p.date<=today()&&p.date>=d.publishedDate,'Data esito non valida.');
   const level=STAGES.indexOf(p.stage);assert(level>=0,'Esito non valido.');
   const prior=n.conversions.filter(x=>x.crmRef===p.crmRef);
   assert(!prior.length||prior.every(x=>x.distributionId===d.id),'ID CRM già attribuito a un’altra pubblicazione.');
   assert(!n.conversions.some(x=>x.evidenceRef===p.evidenceRef),'Evidenza già registrata.');
   assert(prior.length===level&&prior.every((x,i)=>x.stage===STAGES[i]),'Registra gli esiti in sequenza, una sola volta.');
   assert(!prior.length||p.date>=prior.at(-1).date,'Data anteriore allo stadio precedente.');
   n.conversions.push({id:id(),distributionId:d.id,crmRef:p.crmRef,stage:p.stage,evidenceRef:p.evidenceRef,date:p.date,confirmedAt:stamp});
  }else throw Error('Azione non riconosciuta.');
  return n;
 }
 function metrics(s){
  const {date,zone}=s.filter,all=s.reels.filter(r=>r.date===date),r=all.filter(x=>zone==='Tutte'||x.zone===zone);
  const ids=new Set(r.map(x=>x.id)),d=s.distributions.filter(x=>ids.has(x.reelId)),p=d.filter(x=>x.status==='Pubblicata');
  const ps=new Set(p.map(x=>x.id)),c=s.conversions.filter(x=>ps.has(x.distributionId));
  const lead=c.filter(x=>x.stage===STAGES[0]),appointments=c.filter(x=>x.stage===STAGES[1]),mandates=c.filter(x=>x.stage===STAGES[2]);
  const publishedReels=new Set(p.map(x=>x.reelId)), convertedReels=new Set(mandates.map(x=>byId(p,x.distributionId).reelId));
  return {r,d,p,c,allCount:all.length,planned:r.length,produced:r.filter(x=>x.status!=='Da produrre').length,publishedReels:publishedReels.size,pubs:p.length,leads:lead.length,appointments:appointments.length,mandates:mandates.length,
   conversion:publishedReels.size?100*convertedReels.size/publishedReels.size:null};
 }
 function browserStore(win,qa=false){
  const key=KEY+(qa?'-qa':'');const changes='case247-conversioni-update';
  const get=()=>load(win.localStorage.getItem(key));
  const subscribe=fn=>{const handler=e=>{if(e.type===changes||e.key===key||e.key===null)fn()};win.addEventListener(changes,handler);win.addEventListener('storage',handler);return()=>{win.removeEventListener(changes,handler);win.removeEventListener('storage',handler)}};
  let queue=Promise.resolve();
  function dispatch(cmd){
   const work=async()=>{const current=get();const next=apply(current,cmd);win.localStorage.setItem(key,JSON.stringify(next));win.dispatchEvent(new Event(changes));return next};
   const task=()=>win.navigator.locks?win.navigator.locks.request(key,work):work();
   queue=queue.catch(()=>{}).then(task);return queue;
  }
  return {get,dispatch,subscribe,key};
 }
 // The browser integrations use one journal (existing Sheet in live mode, isolated event array in QA).
 // The old pure reducer/API is retained for reading historical v1 backups and unit compatibility;
 // it is not selected by any operational page.
 const QA_KEY='case247-control-qa-events-v1',ZONE_KEY='case247-control-zone-v1',DATE_KEY='case247-control-date-v1',UPDATE='case247-journal-update';
 const core=()=>typeof module==='object'&&module.exports?require('../menu-operativo/core.js'):window.Case247;
 function readFilter(w){const zone=w.localStorage.getItem(ZONE_KEY)||'Tutte',date=w.localStorage.getItem(DATE_KEY)||today();return {zone:ZONES.includes(zone)?zone:'Tutte',date:validDate(date)?date:today()}}
 function setFilter(w,filter){assert(validDate(filter.date)&&['Tutte',...ZONES].includes(filter.zone),'Filtro non valido.');w.localStorage.setItem(ZONE_KEY,filter.zone==='Tutte'?'':filter.zone);w.localStorage.setItem(DATE_KEY,filter.date);w.dispatchEvent(new Event(UPDATE))}
 function project(events,filter){
  const state=core().reduce(events),s={...empty(),filter};
  for(const r of state.reels){s.reels.push({id:r.id,date:r.date,zone:r.zone,title:r.title,status:r.scheduled?'Programmato':r.done?'Prodotto':'Da produrre'});
   for(const channel of new Set([...Object.keys(r.plans||{}),...Object.keys(r.published)])){
    const pub=r.published[channel],id=r.id+'|'+channel;
    s.distributions.push({id,reelId:r.id,channel,utm:r.plans?.[channel]?.utm||utm(r,channel,'https://josephsocialmedia2-spec.github.io/joseph-link-in-bio-Copia/'),status:pub?'Pubblicata':'Pianificata',...(pub?{permalink:pub.url,publishedDate:pub.date,confirmedAt:pub.at}:{})});
   }
  }
  for(const l of state.leads){
   if(!l.reelId||!l.network)continue;const distributionId=l.reelId+'|'+l.network;
   if(!s.distributions.some(d=>d.id===distributionId&&d.status==='Pubblicata'))continue;
   const push=(stage,evidenceRef,date)=>s.conversions.push({id:l.ref+'|'+stage,distributionId,crmRef:l.ref,stage,evidenceRef,date});
   push(STAGES[0],l.evidence||l.ref,l.date);if(l.appointment)push(STAGES[1],l.appointment.proof,l.appointment.date);if(l.mandate)push(STAGES[2],l.mandate.proof,l.mandate.date);
  }
  return s;
 }
 function commandEvent(events,filter,cmd){
  const s=project(events,filter),p=cmd.data||{},r=s.reels.find(x=>x.id===p.reelId),d=s.distributions.find(x=>x.id===p.distributionId),stamp=new Date().toISOString();
  let kind,data;
  if(cmd.type==='reel'){assert(validDate(p.date)&&ZONES.includes(p.zone)&&typeof p.title==='string'&&p.title.trim().length>=2&&p.title.length<=100&&!/@|(?:\d[\s.-]*){8,}/.test(p.title),'Reel non valido');kind='REEL_CREATE';data={reelId:id(),date:p.date,zone:p.zone,title:p.title.trim()}}
  else if(cmd.type==='production'){assert(r,'Reel non trovato');assert(p.status==='Prodotto'&&r.status==='Da produrre'||p.status==='Programmato'&&r.status==='Prodotto','Sequenza produzione non valida');kind=p.status==='Prodotto'?'REEL_DONE':'REEL_SCHEDULED';data={reelId:r.id}}
  else if(cmd.type==='distribution'){assert(r&&CHANNELS.includes(p.channel),'Reel/canale non valido');kind='SOCIAL_PLAN';data={reelId:r.id,network:p.channel,utm:utm(r,p.channel,p.landing)}}
  else if(cmd.type==='publish'){assert(d&&d.status==='Pianificata'&&p.confirm===true,'Pubblicazione non confermata');assert(validDate(p.date)&&p.date<=today(),'Data pubblicazione non valida');const url=safeLink(p.link,d.channel);assert(!s.distributions.some(x=>x.permalink===url),'Permalink già registrato');kind='SOCIAL_PUBLISHED';data={reelId:d.reelId,network:d.channel,url,date:p.date}}
  else if(cmd.type==='conversion'){
   assert(d?.status==='Pubblicata'&&p.confirm===true&&refOK(p.crmRef)&&refOK(p.evidenceRef),'Conferma, ID CRM e riferimento evidenza obbligatori');assert(validDate(p.date)&&p.date<=today()&&p.date>=d.publishedDate,'Data esito non valida');
   const prior=s.conversions.filter(x=>x.crmRef===p.crmRef),level=STAGES.indexOf(p.stage);assert(level>=0&&prior.length===level&&prior.every(x=>x.distributionId===d.id),'Sequenza o attribuzione non valida');assert(!s.conversions.some(x=>x.evidenceRef===p.evidenceRef),'Evidenza duplicata');assert(!prior.length||p.date>=prior.at(-1).date,'Data anteriore allo stadio precedente');
   const reel=s.reels.find(x=>x.id===d.reelId);kind=['LEAD_CAPTURE','APPOINTMENT','MANDATE'][level];data={ref:p.crmRef,date:p.date,confirmed:true,...(level===0?{zone:reel.zone,source:'Social',reelId:reel.id,network:d.channel,evidence:p.evidenceRef}:{proof:p.evidenceRef,...(level===1?{attended:true,time:null}:{})})};
  }else throw Error('Azione non riconosciuta');return core().makeEvent(kind,data,id(),stamp);
 }
 function journal(win,{qa=false,adapter=null}={}){
  let cache=[],queue=Promise.resolve(),connected=qa||!!adapter, listeners=new Set();
  function local(){let v=JSON.parse(win.localStorage.getItem(QA_KEY)||'[]');assert(Array.isArray(v),'Registro di collaudo non valido');return v}
  function getEvents(){return qa?local():cache.slice()}
  function notify(){listeners.forEach(fn=>fn())}
  function storage(e){if(e.key===ZONE_KEY||e.key===DATE_KEY||qa&&e.key===QA_KEY)notify()}
  win.addEventListener('storage',storage);win.addEventListener(UPDATE,notify);
  const get=()=>project(getEvents(),readFilter(win));
  async function refresh(){if(!qa&&adapter&&connected){try{cache=await adapter.events()}catch(e){connected=false;cache=[];notify();throw e}}return getEvents()}
  function setAdapter(a){adapter=a;connected=qa||!!a;cache=[];notify()}
  function append(build){
   const work=async()=>{
    assert(connected,'CRM non collegato. Accedi al Google Sheet originale.');
    const latest=qa?local():await adapter.events(),e=typeof build==='function'?build(latest):build;
    if(!qa&&e.data.ref&&['LEAD_CAPTURE','CALLBACK','APPOINTMENT','MANDATE'].includes(e.kind)){
      await adapter.contacts();const row=adapter.refs.get(e.data.ref),lead=core().reduce(latest).leads.find(l=>l.ref===e.data.ref);
      assert(row&&!row.blocked&&row.zone===(e.data.zone||lead?.zone),'ID Rubrica assente, zona diversa, opposizione o conflitto.');
    }
    const verdict=core().reduce([...latest,e]);const rejection=verdict.rejected.find(x=>x.id===e.id);assert(!rejection,rejection?.reason);
    if(qa){win.localStorage.setItem(QA_KEY,JSON.stringify([...latest,e]));win.dispatchEvent(new Event(UPDATE));return [...latest,e]}
    try{await adapter.append(e)}catch(err){const check=await adapter.events().catch(()=>null);if(!check?.some(x=>x.id===e.id)){connected=false;cache=[];notify();throw Error('Scrittura non confermata: riconnetti e verifica prima di ripetere.')}}
    try{cache=await adapter.events()}catch(err){connected=false;cache=[];notify();throw Error('Rilettura non confermata: riconnetti prima di ripetere.')}
    notify();assert(cache.some(x=>x.id===e.id),'Evento non confermato dal foglio');const rejected=core().reduce(cache).rejected.find(x=>x.id===e.id);assert(!rejected,rejected?.reason);return cache.slice();
   };
   const task=()=>qa&&win.navigator?.locks?win.navigator.locks.request(QA_KEY,work):work();queue=queue.catch(()=>{}).then(task);return queue;
  }
  async function dispatch(cmd){if(cmd.type==='filter'){setFilter(win,cmd.data);return get()}await append(latest=>commandEvent(latest,readFilter(win),cmd));return get()}
  return {get,getEvents,append,dispatch,refresh,setAdapter,connected:()=>connected,subscribe(fn){listeners.add(fn);return()=>listeners.delete(fn)},dispose(){win.removeEventListener('storage',storage);win.removeEventListener(UPDATE,notify);listeners.clear()}};
 }
 return {ZONES,CHANNELS,STAGES,KEY,today,empty,load,apply,metrics,utm,safeLink,browserStore,journal,project,commandEvent,readFilter,setFilter,QA_KEY,ZONE_KEY,DATE_KEY,UPDATE};
});
