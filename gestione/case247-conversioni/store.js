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
 return {ZONES,CHANNELS,STAGES,KEY,today,empty,load,apply,metrics,utm,safeLink,browserStore};
});
