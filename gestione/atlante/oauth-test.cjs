const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const s = fs.readFileSync(__dirname+'/cloud.js','utf8');
new vm.Script(s);
new vm.Script(fs.readFileSync(__dirname+'/school-library.js','utf8'));
const libraryContext={window:{}};vm.runInNewContext(fs.readFileSync(__dirname+'/school-library-data.js','utf8'),libraryContext);const school=libraryContext.window.ATLANTE_SCHOOL_LIBRARY;assert.equal(school.length,9);assert.ok(school.every(s=>s.lessons.length&&s.lessons.every(l=>l.title&&l.text)));assert.ok(school.reduce((n,s)=>n+s.lessons.length,0)>=23);
new vm.Script(fs.readFileSync(__dirname+'/app.js','utf8'));
new vm.Script(fs.readFileSync(__dirname+'/sw.js','utf8'));
const start=s.indexOf('async function googleLogin(){'), end=s.indexOf('\nasync function pdfText(',start);assert.ok(start>=0&&end>start);
const login=s.slice(start,end);
const ctx={cfg:{google:'client',account:'personal@example.com'},window:{google:{accounts:{oauth2:{}}}},gToken:null,connectedEmail:'',schoolMode:false,gbase:'https://www.googleapis.com/drive/v3',actual:'personal@example.com',status:()=>{},syncCount:0,req:async()=>({user:{emailAddress:ctx.actual}}),syncGoogle:async()=>{ctx.syncCount++}};
ctx.google={accounts:{oauth2:{initTokenClient:c=>({requestAccessToken:r=>{assert.equal(r.prompt,'select_account');assert.equal(r.login_hint,ctx.cfg.account);assert.equal(c.include_granted_scopes,false);c.callback({access_token:'mock'})}})}}};
vm.createContext(ctx);vm.runInContext(login,ctx);
(async()=>{await ctx.googleLogin();assert.equal(ctx.gToken,'mock');assert.equal(ctx.syncCount,1);ctx.actual='school@example.com';await assert.rejects(ctx.googleLogin(),/Account Google diverso/);assert.equal(ctx.gToken,null);assert.equal(ctx.syncCount,1);console.log('PASS: syntax, personal account selection, wrong-account rejection');})().catch(e=>{console.error(e);process.exitCode=1;});

const entryStart=s.indexOf('function classroomEntries('),entryEnd=s.indexOf('async function syncClassroom(',entryStart);assert.ok(entryStart>=0&&entryEnd>entryStart);const classCtx={encodeURIComponent};vm.createContext(classCtx);vm.runInContext(s.slice(entryStart,entryEnd),classCtx);const found=classCtx.classroomEntries({id:'c1',name:'Matematica' },'courseWorkMaterials',{id:'m1',title:'Lezione',description:'Testo',materials:[{driveFile:{driveFile:{id:'pdf1',title:'lezione.pdf'}}},{link:{title:'Link',url:'https://example.com'}}]});assert.equal(found.length,3);assert.equal(found[0].inlineText,'Lezione\n\nTesto');assert.equal(found[1].mimeType,'application/pdf');assert.equal(found[2].external,true);console.log('PASS: Classroom text, attachment and external link catalog');

assert.ok(s.includes('const schoolClientId="941671828786-a04cjvdimca8tr8a5nkg7sr76vomh8uo.apps.googleusercontent.com"'));const schoolLoginSource=s.slice(s.indexOf('async function schoolLogin(){'),s.indexOf('async function classroomPages'));assert.ok(schoolLoginSource.includes('client_id:schoolClientId,'));assert.ok(!schoolLoginSource.includes('client_id:cfg.google,'));console.log('PASS: dedicated school OAuth client');

const agendaSource=fs.readFileSync(__dirname+'/study-agenda.js','utf8');
new vm.Script(agendaSource);
const agendaCtx={window:{},document:{getElementById:()=>null,addEventListener:()=>{}},setInterval:()=>{}};
vm.createContext(agendaCtx);vm.runInContext(agendaSource,agendaCtx);
const a=agendaCtx.window.atlanteStudy,baseTime=Date.parse('2026-12-01T10:00:00Z'),D=86400000;
let rs=null;for(const [i,n] of [1,3,7,14,30,60,60].entries()){rs=a.nextReview(rs,'Corretto',baseTime);assert.equal(Date.parse(rs.due)-baseTime,n*D);assert.equal(rs.level,Math.min(i,5))}
rs=a.nextReview(rs,'Parziale',baseTime);assert.equal(rs.level,4);assert.equal(Date.parse(rs.due)-baseTime,D);
rs=a.nextReview(rs,'Errore',baseTime);assert.equal(rs.level,-1);assert.equal(Date.parse(rs.due)-baseTime,600000);
const oldCard={attempts:[{grade:'Corretto',date:new Date(baseTime).toISOString()}]};assert.equal(a.reviewState(oldCard).level,0);assert.equal(a.isDue(oldCard,baseTime),false);assert.equal(a.isDue(oldCard,baseTime+D),true);assert.equal(a.isDue({},baseTime),true);
assert.equal(a.record(oldCard,'Corretto',baseTime+D).level,1);
console.log('PASS: spaced repetition schedule, partial/error recovery, migration from existing attempts');

const methodSource=fs.readFileSync(__dirname+'/ocme-method.js','utf8');
const methodCtx={window:{},document:{getElementById:()=>null,addEventListener:()=>{}}};
vm.createContext(methodCtx);vm.runInNewContext(methodSource,methodCtx);
const method=methodCtx.window.atlanteMethod;
for(const n of [1,2,3,7,60,101,600,1201]){const a=method.allocate(n);assert.equal(a.c+a.m+a.e,n);assert.ok(a.c>=0&&a.m>=0&&a.e>=0);for(const d of [1,3,7]){const rows=method.distribute(n,d);assert.equal(rows.length,d);assert.equal(rows.reduce((sum,r)=>sum+r.reduce((x,y)=>x+y,0),0),n);assert.equal(rows.reduce((s,r)=>s+r[0],0),a.c);assert.equal(rows.reduce((s,r)=>s+r[1],0),a.m);assert.equal(rows.reduce((s,r)=>s+r[2],0),a.e)}}
assert.equal(method.allocate(600).c,360);assert.equal(method.allocate(600).m,180);assert.equal(method.allocate(600).e,60);
assert.equal(method.cornellReady({schema:'A'}),false);assert.equal(method.cornellReady({schema:'A',cornell:{question:'Q',answer:'A',summary:'S',keywords:'K',confirmed:true,rows:[{cue:'Q',notes:'N'}]}}),true);
new vm.Script(fs.readFileSync(__dirname+'/m-chain.js','utf8'));new vm.Script(fs.readFileSync(__dirname+'/boot.js','utf8'));
console.log('PASS: C/M/E time totals, chronological distribution, Cornell gate');

const bankSource=fs.readFileSync(__dirname+'/ocme-bank.js','utf8'),bankCtx={window:{},document:{getElementById:()=>null,addEventListener:()=>{}}};
vm.createContext(bankCtx);vm.runInContext(bankSource,bankCtx);const bank=bankCtx.window.atlanteBank;
const cat={classroomCourses:[{id:'course1',name:'Matematica'}],files:[{id:'f1',name:'Definizioni',modifiedTime:'v1',courseRefs:[{id:'course1',postId:'p1',topicId:'t1',topicName:'Sistemi',title:'Definizioni'}]},{id:'f2',name:'Esercizi',modifiedTime:'v1',courseRefs:[{id:'course1',postId:'p2',topicId:'t1',title:'Esercizi'}]},{id:'vid',name:'Video',external:true,courseRefs:[{id:'course1',postId:'p2',topicId:'t1',title:'Esercizi'}]}]};
const ps=[{id:'l1',cloudFile:'f1',cloudVersion:'v1',source:'Due equazioni.'},{id:'l2',cloudFile:'f2',cloudVersion:'v1',source:'Esempio originale.'}];
const result=bank.groupCatalog(cat,ps);assert.equal(result.length,1);assert.equal(result[0].groups.length,1);const g=result[0].groups[0];assert.equal(g.files.length,3);assert.equal(g.items.length,3);const d=bank.draft(g.items[0]);assert.equal(d.readable,2);assert.equal(d.sources.length,3);assert.ok(d.source.includes('Due equazioni.'));assert.ok(d.source.includes('Esempio originale.'));assert.ok(!d.answer.includes('Video'));assert.equal(bank.draft(g.items[2]).readable,1);assert.equal(bank.draft(g.items[2]).sources.length,2);
assert.ok(bank.followups({cornell:{question:'Spiega il sistema',rows:[{cue:'Cosa sono le equazioni?'}]}}).includes('Cosa sono le equazioni?'));
assert.equal(bank.groupCatalog(cat,[{...ps[0],ocrUnverified:true}])[0].groups[0].files.filter(x=>x.text.trim()).length,0);
console.log('PASS: topic grouping, all sources, readable/external/OCR separation, exact extractive drafts, Cornell follow-ups');

const prioritySource=fs.readFileSync(__dirname+'/ocme-priority.js','utf8'),priorityCtx={window:{},document:{getElementById:()=>null,addEventListener:()=>{}}};
vm.createContext(priorityCtx);vm.runInContext(prioritySource,priorityCtx);
const pr=priorityCtx.window.atlantePriority,now=new Date('2026-12-04T08:00:00+01:00');
const examFiles=[{f:{id:'m1',name:'Sistemi',modifiedTime:'2026-12-03T08:00:00Z',courseRefs:[{id:'m',kind:'courseWork',postId:'a1',title:'Esercizi',dueDate:'2026-12-04'}]},text:'Definizione di sistema'}];
const courses=[{id:'m',name:'Matematica',groups:[{title:'Sistemi',items:[{id:'i1',title:'Sistemi',files:examFiles}]}]},{id:'t',name:'Topografia',groups:[{title:'Angoli',items:[{id:'i2',title:'Angoli',files:[{f:{id:'t1',name:'Angoli'},text:'Definizioni'}]}]}]},{id:'b',name:'Inglese',groups:[{title:'Video',items:[{id:'i3',title:'Video',files:[{f:{id:'v',external:true},text:''}]}]}]}];
const projects=[{id:'r',subject:'Estimo',name:'Valore',goal:'Spiegare il valore',cards:[],teachReview:{due:'2026-12-04T05:00:00Z',lastGrade:'Errore'},phase:4},{id:'future',subject:'Estimo',name:'Stima',goal:'Stima',cards:[],teachReview:{due:'2026-12-10T05:00:00Z',lastGrade:'Corretto'},phase:4}];
const result37=pr.rank({courses,projects,schedule:{weekStart:'2026-11-30',weekEnd:'2026-12-04',slots:[['venerdì','17:00','18:00','Matematica']]},now,review:c=>c.review,phase:p=>p.phase});
assert.equal(result37.validSchedule,true);assert.equal(result37.items[0].projectId,'r');assert.equal(result37.items[0].kind,'teach');assert.equal(result37.items[1].itemId,'i1');assert.ok(result37.items[1].reasons.some(x=>x.includes('Classroom · 2026-12-04')));assert.ok(result37.items[1].reasons.some(x=>x.includes('Materia in orario oggi')));assert.ok(!result37.items.some(x=>x.projectId==='future'));assert.equal(result37.blocked.length,1);
assert.equal(pr.daysUntil('2026-02-31','2026-12-04'),null);assert.equal(pr.deadlines({files:[{f:{modifiedTime:'2026-12-04'}}]},'m').length,0);
const deadlineResult=classCtx.classroomEntries({id:'c1',name:'Matematica'},'courseWork',{id:'x',title:'Esercizi',dueDate:{year:2026,month:12,day:4}});assert.equal(deadlineResult[0].courseRefs[0].dueDate,'2026-12-04');
console.log('PASS: priorities, verified dates only, schedule, review exclusion and unreadable source handling');

const mobileSource=fs.readFileSync(__dirname+'/mobile.js','utf8'),mobileCtx={window:{matchMedia:()=>({matches:false,addEventListener:()=>{}})},document:{getElementById:()=>null,addEventListener:()=>{}}};
vm.createContext(mobileCtx);vm.runInContext(mobileSource,mobileCtx);
const ux=mobileCtx.window.atlanteMobile;
assert.equal(ux.phaseTab(0),'home');assert.equal(ux.phaseTab(1),'org');assert.equal(ux.phaseTab(4),'e');
const uxStats=ux.stats([{bankUnit:{id:'u'},approved:true,phase:4,cards:[{review:{lastGrade:'Corretto',due:'2026-12-01T10:00:00Z'}}],teachReview:{lastGrade:'Corretto',due:'2026-12-01T10:00:00Z'}},{name:'empty',cards:[]}],p=>p.phase,c=>c.review,Date.parse('2026-12-04T10:00:00Z'));
assert.equal(uxStats.units,1);assert.equal(uxStats.c,1);assert.equal(uxStats.m,1);assert.equal(uxStats.e,1);assert.equal(uxStats.due,2);
assert.equal(ux.scheduleSlots({weekStart:'2026-11-30',weekEnd:'2026-12-04',slots:[['venerdì','17:00','18:00','Matematica']]},new Date('2026-12-04T10:00:00Z')).length,1);
assert.equal(ux.scheduleSlots({weekStart:'2026-11-30',weekEnd:'2026-12-04',slots:[]},new Date('2026-12-05T10:00:00Z')),null);
const uiHTML=fs.readFileSync(__dirname+'/index.html','utf8');for(const tab of ['home','org','c','m','e'])assert.ok(uiHTML.includes('data-mobile-tab="'+tab+'"'));
for(const n of ['app.js','ocme-method.js','ocme-bank.js','ocme-priority.js','m-chain.js','rullino.js','boot.js','sw.js'])new vm.Script(fs.readFileSync(__dirname+'/'+n,'utf8'));
console.log('PASS: mobile navigation, real progress metrics, schedule validity, UI module syntax');

const simpleHTML=fs.readFileSync(__dirname+'/mobile.js','utf8'),simpleCSS=fs.readFileSync(__dirname+'/mobile.css','utf8');
for(const t of ['Organizzazione','Comprensione','Memorizzazione','Esposizione','1. Cornell','2. Cascata','3. Palazzo della memoria'])assert.ok(simpleHTML.includes(t));
assert.ok(simpleCSS.includes('ocme-square-grid'));console.log('PASS: compact four-phase interface and ordered study tools');
