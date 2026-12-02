const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const context={window:{addEventListener(){}},document:{getElementById(){return null},addEventListener(){}},setTimeout(){},setInterval(){}};
vm.createContext(context);vm.runInContext(fs.readFileSync(__dirname+'/preparazione.js','utf8'),context);
const snap=context.window.atlantePrep.snapshot;
const f=[{id:'a',modifiedTime:'1'},{id:'b',modifiedTime:'1'},{id:'c',modifiedTime:'1',external:true},{id:'d',modifiedTime:'2'},{id:'e',modifiedTime:'1'},{id:'f',modifiedTime:'1'},{id:'g',modifiedTime:'1'}];
const p=[{cloudFile:'a',cloudVersion:'1',source:'abc',subject:'Statica',preparation:{version:'prep-1',subject:'Statica'}},{cloudFile:'b',cloudVersion:'1',source:''},{cloudFile:'d',cloudVersion:'1',source:'old'},{cloudFile:'e',cloudVersion:'1',source:'new'},{cloudFile:'f',cloudVersion:'1',source:'new',preparation:{status:'Errore: test'}}];
assert.equal(JSON.stringify(snap(f,p,{g:{version:'1',reason:'403'}}).map(x=>x.state)),JSON.stringify(['Preparato','OCR necessario','Risorsa esterna','Da importare','In coda Python','Errore Python','Importazione non riuscita']));
console.log('PASS: archive coverage, source version, external, OCR, pending, failure');

assert.equal(snap([{id:'ocr',modifiedTime:'1'}],[{cloudFile:'ocr',cloudVersion:'1',source:'testo',subject:'Statica',ocrUnverified:true,preparation:{version:'prep-1',subject:'Statica'}}],{})[0].state,'OCR preparato · da verificare');
