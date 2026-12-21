const {test}=require('node:test'),assert=require('node:assert/strict');
const C=require('../gestione/menu-operativo/core.js'),U=require('../gestione/case247-conversioni/store.js'),CRM=require('../gestione/acquisizione-farming/crm/logic.js');
const day=C.day(),event=(kind,data)=>C.makeEvent(kind,data,crypto.randomUUID(),new Date().toISOString());
function windows(){const data=new Map(),ws=[];let tail=Promise.resolve();return ()=>{const w=new EventTarget();w.navigator={locks:{request(_k,fn){const t=tail.catch(()=>{}).then(fn);tail=t;return t}}};w.localStorage={getItem:k=>data.get(k)??null,setItem:(k,v)=>{data.set(k,v);for(const other of ws)if(other!==w){const e=new Event('storage');Object.defineProperty(e,'key',{value:k});other.dispatchEvent(e)}}};ws.push(w);return w}}
test('mobile + CRM + legacy Reel panels share only the same QA journal, same filter and exact channel attribution',async()=>{
 const w=windows(),a=w(),b=w(),mobile=U.journal(a,{qa:true}),panel=U.journal(b,{qa:true});let changes=0;panel.subscribe(()=>changes++);
 await mobile.append(event('REEL_CREATE',{reelId:'QA-REEL',zone:'Condove',date:day,title:'Reel QA'}));await panel.dispatch({type:'production',data:{reelId:'QA-REEL',status:'Prodotto'}});
 await panel.dispatch({type:'distribution',data:{reelId:'QA-REEL',channel:'Instagram',landing:'https://josephdigitalstrategist.com/'}});const did=panel.get().distributions[0].id;
 await panel.dispatch({type:'publish',data:{distributionId:did,link:'https://www.instagram.com/reel/QA_TEST/',date:day,confirm:true}});
 for(let i=0;i<3;i++)await panel.dispatch({type:'conversion',data:{distributionId:did,crmRef:'QA-CRM-001',evidenceRef:'QA-EVID-'+i,stage:U.STAGES[i],date:day,confirm:true}});
 const ev=mobile.getEvents(),m=U.metrics(panel.get()),v=CRM.operationalProjection(ev,'Condove',day);assert.deepEqual(v.kpi,{interessati:1,appuntamenti:1,incarichi:1});assert.equal(m.mandates,1);assert.equal(v.badges.Report,1);assert.equal(Object.keys(v.badges).length,12);assert.equal(U.project(ev,{date:day,zone:'Almese'}).filter.zone,'Almese');
 await panel.dispatch({type:'filter',data:{date:day,zone:'Almese'}});assert.equal(U.readFilter(a).zone,'Almese');assert.equal(U.metrics(mobile.get()).mandates,0);assert.ok(changes>=7);assert.equal(a.localStorage.getItem(U.KEY),null);assert.equal(a.localStorage.getItem(U.KEY+'-qa'),null);assert.equal(U.journal(w(),{}).getEvents().length,0);
});
test('live journal uses only authorized Sheet adapter, validates contact and does not persist live events',async()=>{
 const w=windows()(),rows=[],adapter={refs:new Map([['C-1',{zone:'Condove',blocked:false}]]),async events(){return rows.slice()},async contacts(){},async append(e){rows.push(e)}};
 const live=U.journal(w,{adapter});await live.refresh();await live.append(event('LEAD_CAPTURE',{ref:'C-1',zone:'Condove',source:'Farming',date:day,confirmed:true}));
 assert.equal(C.reduce(rows).leads.length,1);assert.equal(w.localStorage.getItem(U.QA_KEY),null);
 await assert.rejects(live.append(event('LEAD_CAPTURE',{ref:'C-2',zone:'Condove',source:'Radar',date:day,confirmed:true})),/Rubrica/);assert.equal(rows.length,1);
 const second=U.journal(w,{adapter});await second.refresh();assert.equal(C.reduce(second.getEvents()).leads.length,1);
 adapter.append=async()=>{throw Error('timeout')};await assert.rejects(live.append(event('CALLBACK',{ref:'C-1',date:day})),/non confermata/);assert.equal(live.connected(),false);
});
