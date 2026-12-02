const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const src=fs.readFileSync(__dirname+'/app.js','utf8');new vm.Script(src);
const a=src.indexOf('function originalStudySource('),b=src.indexOf('function updateReadingControls(',a),ctx={};vm.createContext(ctx);vm.runInContext(src.slice(a,b),ctx);
const p={source:'Lezione 27 nov 2026',schema:'Schema precedente',approved:true,quiz:{answer:'test'},preparation:{version:'prep-1'},cards:[{id:'a'}]};
const notes='Sistemi lineari\n5x − y = −2\nx = ⅓\n'+ 'Spiegazione completa. '.repeat(4000);
assert.equal(ctx.editStudyNotes(p,notes),true);assert.equal(p.originalSource,'Lezione 27 nov 2026');assert.equal(p.studyNotes,notes);assert.ok(p.source.endsWith(notes));assert.equal(p.approved,false);assert.equal(p.preparation,undefined);assert.equal(p.schema,'Schema precedente');assert.equal(p.cards.length,1);assert.equal(p.studySchemaNeedsReview,true);assert.equal(ctx.editStudyNotes(p,notes),false);
ctx.editStudyNotes(p,notes+'\nNuova regola');assert.ok(p.source.endsWith('Nuova regola'));assert.equal(p.source.split('INTEGRAZIONI DI STUDIO').length,2);ctx.editStudyNotes(p,'');assert.equal(p.source,p.originalSource);
const scan={source:'',schema:'',cards:[]};ctx.editStudyNotes(scan,'Appunti personali');ctx.acceptStudyOCR(scan,'Trascrizione OCR');assert.equal(scan.originalSource,'Trascrizione OCR');assert.ok(scan.source.endsWith('Appunti personali'));console.log('PASS: long notes, Unicode formulas, repeated additions, original preserved, stale preparation and OCR merge');
