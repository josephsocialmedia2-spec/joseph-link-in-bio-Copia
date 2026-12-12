const assert=require('node:assert/strict');const C=require('../gestione/ztd/social-growth/gruppi/core.js');const page=C.towns[0].id,date='2026-12-12';let s=C.empty();
assert.equal(C.towns.length,3);assert.equal(C.groupUrl('https://m.facebook.com/groups/Test/?ref=x'),'https://www.facebook.com/groups/test/');assert.equal(C.groupUrl('https://evil.example/groups/test'),null);assert.equal(C.groupUrl('https://www.facebook.com/groups/discover/'),null);assert.equal(C.groupUrl('https://www.facebook.com/groups/test/posts/1'),null);
for(let i=0;i<4;i++)s=C.add(s,page,'Gruppo '+i,'https://www.facebook.com/groups/test'+i);
assert.throws(()=>C.add(s,page,'Duplicate','https://m.facebook.com/groups/test0/?ref=x'));
assert.throws(()=>C.change(s,0,'RICHIESTA_INVIATA',false,true,'',date));
for(let i=0;i<3;i++)s=C.change(s,i,'RICHIESTA_INVIATA',true,true,'',date);
assert.equal(C.used(s,page,date),3);assert.throws(()=>C.change(s,3,'RICHIESTA_INVIATA',true,true,'',date));
s=C.change(s,0,'ISCRITTO',true,true,'',date);s=C.change(s,0,'RICHIESTA_INVIATA',true,true,'',date);assert.equal(C.used(s,page,date),3);
assert.equal(C.used(s,C.towns[1].id,date),0);assert.equal(C.used(s,page,'2026-12-13'),0);s=C.change(s,3,'RICHIESTA_INVIATA',true,true,'','2026-12-13');assert.equal(C.used(s,page,'2026-12-13'),1);console.log('PASS: territorial registry, URL validation, duplicates, rules, daily limit and per-page counts');