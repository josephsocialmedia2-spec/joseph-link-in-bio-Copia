const assert=require('node:assert/strict');
const C=require('../gestione/case247-conversioni/store.js');
const day=C.today();
let s=C.empty(),step=(type,data)=>s=C.apply(s,{type,data});
const fails=(type,data)=>assert.throws(()=>C.apply(s,{type,data}));
for(let i=1;i<=3;i++)step('reel',{date:day,zone:i===1?'Condove':'Almese',title:'QA Reel '+i});
fails('reel',{date:day,zone:'Avigliana',title:'Quarto'});
const reelId=s.reels[0].id;
fails('distribution',{reelId,channel:'TikTok',landing:'https://josephdigitalstrategist.com/'});
step('production',{reelId,status:'Prodotto'});step('production',{reelId,status:'Programmato'});
for(const channel of ['Instagram','Facebook','TikTok'])step('distribution',{reelId,channel,landing:'https://josephdigitalstrategist.com/'});
fails('distribution',{reelId,channel:'Instagram',landing:'https://josephdigitalstrategist.com/'});
const distributionId=s.distributions[0].id;
assert.match(s.distributions[0].utm,/utm_campaign=case247-condove-/);
fails('publish',{distributionId,link:'https://instagram.com/profile',date:day,confirm:true});
fails('publish',{distributionId,link:'https://instagram.com/reel/QA1/',date:day,confirm:false});
step('publish',{distributionId,link:'https://instagram.com/reel/QA1/',date:day,confirm:true});
assert.equal(C.metrics(s).pubs,1);
const record={distributionId,crmRef:'QA-CRM-001',date:day,confirm:true};
fails('conversion',{...record,stage:C.STAGES[2],evidenceRef:'QA-EVID-3'});
fails('conversion',{...record,stage:C.STAGES[0],evidenceRef:'QA-EVID-1',confirm:false});
for(let i=0;i<3;i++)step('conversion',{...record,stage:C.STAGES[i],evidenceRef:'QA-EVID-'+(i+1)});
fails('conversion',{...record,stage:C.STAGES[2],evidenceRef:'QA-EVID-4'});
let m=C.metrics(s);assert.deepEqual([m.planned,m.pubs,m.leads,m.appointments,m.mandates,m.conversion],[3,1,1,1,1,100]);
step('filter',{date:day,zone:'Avigliana'});assert.equal(C.metrics(s).mandates,0);
step('filter',{date:day,zone:'Condove'});m=C.metrics(C.load(JSON.stringify(s)));assert.equal(m.mandates,1);
assert.throws(()=>C.load('{"version":99}'));assert.throws(()=>C.safeLink('https://instagram.com.evil.example/reel/123','Instagram'));
console.log('PASS: cap giornaliero, stati, UTM, deduplica, evidenza, funnel, filtri, reload, archivio non valido, host.');
// Simulazione di due finestre, stessa origine e storage, con evento cross-tab.
(async()=>{
 const mem=new Map(),windows=[],locks={tail:Promise.resolve(),request(_key,fn){const t=this.tail.catch(()=>{}).then(fn);this.tail=t;return t}};
 function fakeWindow(){
  const w=new EventTarget();w.navigator={locks};
  w.localStorage={getItem:k=>mem.get(k)??null,setItem:(k,v)=>{mem.set(k,v);for(const other of windows)if(other!==w){const e=new Event('storage');Object.defineProperty(e,'key',{value:k});other.dispatchEvent(e)}}};
  windows.push(w);return w;
 }
 const a=C.browserStore(fakeWindow(),true),b=C.browserStore(fakeWindow(),true),prod=C.browserStore(fakeWindow(),false);
 let changes=0,local=0;const stop=b.subscribe(()=>changes++);a.subscribe(()=>local++);
 await Promise.all([a.dispatch({type:'reel',data:{date:day,zone:'Condove',title:'QA 1'}}),b.dispatch({type:'reel',data:{date:day,zone:'Almese',title:'QA 2'}})]);
 assert.equal(a.get().reels.length,2);assert.equal(b.get().reels.length,2);assert.equal(changes,2);assert.equal(local,2);
 await b.dispatch({type:'filter',data:{date:day,zone:'Condove'}});assert.equal(a.get().filter.zone,'Condove');assert.equal(prod.get().reels.length,0);
 assert.equal(mem.has(C.KEY),false);stop();
 await assert.rejects(a.dispatch({type:'reel',data:{date:day,zone:'Bad',title:'QA 3'}}));
 assert.equal(a.get().reels.length,2);
 mem.set(a.key,'corrupt');await assert.rejects(a.dispatch({type:'filter',data:{date:day,zone:'Tutte'}}));assert.equal(mem.get(a.key),'corrupt');
 console.log('PASS: due finestre simulate, eventi locale/cross-tab, scritture concorrenti con lock, filtro condiviso, QA separato, dati corrotti preservati.');
})().catch(err=>{console.error(err);process.exitCode=1});
