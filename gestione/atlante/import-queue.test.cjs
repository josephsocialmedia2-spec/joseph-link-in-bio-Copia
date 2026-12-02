const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const s=fs.readFileSync(__dirname+'/cloud.js','utf8');
const ctx={catalog:{files:Array.from({length:557},(_,i)=>({id:String(i),modifiedTime:'1',inlineText:'Fonte'})),importIssues:{}},db:{projects:[]},gToken:'mock',batchStopped:false,batchProgress:'',navigator:{onLine:true},supported:()=>true,renderSourceCloud(){},persist(){},window:{atlantePrep:{scan(){}}},wakeImports(){ctx.wakes++},wakes:0};
ctx.importFile=async f=>{ctx.db.projects.push({cloudFile:f.id,cloudVersion:f.modifiedTime});return true};
vm.createContext(ctx);
const a=s.indexOf('function pendingImports()'),b=s.indexOf('function resumeImports()',a);
vm.runInContext(s.slice(a,b).replace(/function wakeImports\([\s\S]*?\nasync function processImports/,'async function processImports'),ctx);
(async()=>{for(let i=0;i<47;i++)await ctx.processImports(false);assert.equal(ctx.db.projects.length,557);assert.equal(ctx.pendingImports().length,0);assert.equal(ctx.wakes,46);await ctx.processImports(false);assert.equal(ctx.db.projects.length,557);console.log('PASS: 557 records, automatic continuation, no duplicate imports')})().catch(e=>{console.error(e);process.exitCode=1});
