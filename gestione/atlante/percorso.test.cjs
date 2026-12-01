const assert=require('node:assert/strict');
function unlocked(p){if(!p.source.trim()&&!p.cloudPdfKey)return 0;if(!p.source.trim())return 1;return p.approved&&p.cards.length?4:2}
function reading(p){return p.source.trim()||p.cloudPdfKey?1:0}
function sourceChunks(source){return source.split(/\n+|(?<=[.!?])\s+/).map(s=>s.trim()).filter(Boolean)}
assert.equal(unlocked({source:'',cards:[]}),0);assert.equal(unlocked({source:'',cloudPdfKey:'x',cards:[]}),1);assert.equal(unlocked({source:'magma',cards:[]}),2);assert.equal(reading({source:'magma'}),1);assert.deepEqual(sourceChunks('A. B!\n\nC.'),['A.','B!','C.']);console.log('Percorso OK');