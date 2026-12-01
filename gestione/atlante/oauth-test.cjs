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
