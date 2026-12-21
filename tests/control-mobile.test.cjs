const {test}=require('node:test'),assert=require('node:assert/strict');
const C=require('../gestione/menu-operativo/core.js');
const day='2026-12-21';let seq=0;const ev=(k,d)=>C.makeEvent(k,d,'t-'+(++seq),day+'T12:00:00Z');
const reel=(r,z='Avigliana')=>ev('REEL_CREATE',{reelId:r,date:day,zone:z,title:'Test '+r});
const done=r=>ev('REEL_DONE',{reelId:r});
const lead=(ref,z,source,reelId=null)=>ev('LEAD_CAPTURE',{ref,zone:z,source,reelId,date:day,confirmed:true});
const meet=ref=>ev('APPOINTMENT',{ref,date:day,time:'14:30',proof:'TEST-CONFERMA',confirmed:true});
const mandate=ref=>ev('MANDATE',{ref,date:day,proof:'TEST-INC',confirmed:true});
test('3 Reel -> Social queue 12 -> CRM -> Agenda -> Report; unique milestones',()=>{
 const e=[reel('r1'),reel('r2'),reel('r3'),done('r1'),done('r2'),done('r3')];
 let v=C.select(C.reduce(e),'Avigliana',day);assert.equal(v.todayCompleted,3);assert.equal(v.queue.length,12);
 const urls={Facebook:'https://www.facebook.com/test/posts/123',Instagram:'https://www.instagram.com/reel/example/',TikTok:'https://www.tiktok.com/@test/video/123',LinkedIn:'https://www.linkedin.com/posts/example'};
 for(let r of ['r1','r2','r3'])for(const [network,url] of Object.entries(urls))e.push(ev('SOCIAL_PUBLISHED',{reelId:r,network,url:url.replace(/123|example/g,r.replace("r","" )+"123")}));
 e.push(lead('C000','Avigliana','Social','r1'),meet('C000'));
 v=C.select(C.reduce(e),'Avigliana',day);assert.equal(v.queue.filter(x=>x.post).length,12);assert.equal(v.todayAppointments,1);assert.equal(v.kpi.appuntamenti,1);
 e.push(mandate('C000'));v=C.select(C.reduce(e),'Avigliana',day);assert.deepEqual(v.kpi,{interessati:1,appuntamenti:1,incarichi:1});assert.equal(v.bySource.find(x=>x.label==='Social').incarichi,1);
});
test('offline sources feed one funnel and zone segmentation',()=>{
 let state=C.reduce([lead('C001','Condove','Farming'),lead('C002','Condove','Passaparola'),lead('C003','Almese','Newsletter'),lead('C004','Alta Valle Susa','Lettere')]);assert.equal(C.select(state,'Condove',day).kpi.interessati,2);assert.equal(C.select(state,'Almese',day).badges.Newsletter,1);assert.equal(C.select(state,'Alta Valle Susa',day).badges.Lettere,1);
 for(const area of ['',...C.ZONES])assert.equal(Object.keys(C.select(state,area,day).badges).length,12)
});
test('round trip append-only Sheet rows, deduplicate identical ID and reference',()=>{
 const a=lead('C001','Condove','Farming'),b=lead('C001','Condove','Radar');const data=C.parseRows([['event_id','tipo','timestamp','payload_json'],C.toRow(a),C.toRow(a),C.toRow(b)]);const s=C.reduce(data);assert.equal(s.leads.length,1);assert.equal(s.rejected.length,1);assert.equal(s.leads[0].source,'Farming');
});
test('invalid actions fail closed',()=>{
 const e=[reel('r1'),reel('r2'),reel('r3'),reel('r4'),ev('SOCIAL_PUBLISHED',{reelId:'r1',network:'Facebook',url:'https://www.facebook.com/test/posts/123'}),lead('C001','Almese','Social','r1'),mandate('C001')];let s=C.reduce(e);assert.equal(s.reels.length,3);assert.equal(s.leads.length,0);assert.equal(s.rejected.length,4);assert.equal(C.proofUrl('https://evil.com/p/abc','Instagram'),false);
});
test('real appointment requires proof; report preserves historical conversion',()=>{
 const a=lead('C100','Alta Valle Susa','Radar'),m=meet('C100'),v=mandate('C100');let s=C.reduce([a,m,v,v]);assert.equal(s.leads[0].stage,'INCARICO');assert.equal(C.select(s,'Alta Valle Susa',day).appointments.length,1);assert.equal(C.select(s,'Alta Valle Susa',day).todayAppointments,0);
});
test('market comparison and high valley map',()=>{
 let s=C.reduce([ev('MARKET_REFERENCE',{zone:'Condove',ref:'OMI-1',title:'Comparabile verificato',date:day}),ev('MARKET_REFERENCE',{zone:'Almese',ref:'OMI-2',title:'Comparabile 2',date:day})]);assert.equal(C.select(s,'Condove',day).comparables.length,1);assert.equal(C.zoneFor('Sauze d’Oulx'),'Alta Valle Susa');
});
test('Sheets adapter initializes only one tab in existing workbook and writes RAW events',async()=>{
 const fs=require('node:fs'),vm=require('node:vm');let calls=[];
 const reply=data=>({ok:true,json:async()=>data});
 const fake=async(url,opt)=>{calls.push({url,opt});if(url.includes('fields='))return reply({properties:{title:'ZTD TEST'},sheets:[{properties:{title:'Rubrica',sheetId:1}},{properties:{title:'Farming',sheetId:2}},{properties:{title:'Passaparola',sheetId:3}}]});if(url.endsWith(':batchUpdate'))return reply({replies:[]});if(url.includes(':append'))return reply({updates:{updatedRows:1}});return reply({values:[['event_id','tipo','timestamp','payload_json']]})};
 let context={window:{Case247:C},fetch:fake};vm.runInNewContext(fs.readFileSync(require('node:path').join(__dirname,'../gestione/menu-operativo/sheets.js'),'utf8'),context);
 let db=new context.window.Case247Sheets('test123456789012345678901','fake',fake);let m=await db.inspect();assert.equal(m.ready,false);await db.init();await db.append(lead('C001','Condove','Farming'));let batch=calls.find(x=>x.url.endsWith(':batchUpdate'));let req=JSON.parse(batch.opt.body).requests;assert.equal(req.length,2);assert.equal(req[0].addSheet.properties.title,'CASE247_Operazioni');assert.equal(req[1].updateCells.fields,'userEnteredValue');assert.ok(calls.at(-1).url.includes('valueInputOption=RAW'));assert.ok(!calls.some(x=>x.url.includes('Rubrica!')&&x.opt.method!=='GET'));
});
