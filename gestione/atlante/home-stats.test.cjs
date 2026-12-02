const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const s=fs.readFileSync(__dirname+'/cloud.js','utf8'),ctx={};vm.createContext(ctx);vm.runInContext(s.slice(s.indexOf('function homeGroups('),s.indexOf('let homeArchive=')),ctx);
const course={id:'a',name:'Matematica',courseState:'ACTIVE'},archive={id:'b',name:'Cantiere',courseState:'ARCHIVED'},r={id:'a',postId:'classroom:a:1'};
const cat={classroomCourses:[course,archive],files:[{id:'classroom:a:1',modifiedTime:'1',inlineText:'Fonte',courseRefs:[r]},{id:'pdf',modifiedTime:'1',courseRefs:[r]},{id:'link',external:true,modifiedTime:'1',courseRefs:[{...r,postId:'ext'}]},{id:'old',modifiedTime:'1',courseRefs:[{id:'b',postId:'arch'}]}]};
const p={id:'p',cloudFile:'classroom:a:1',cloudVersion:'1',source:'testo',subject:'Matematica',preparation:{version:'prep-1',subject:'Matematica'},goal:'Spiegare',minutes:'30',approved:true,cards:[{grade:'Corretto'}]};
const compute=ps=>ctx.homeStatistics(cat,ps,c=>c.review||null,0);
let out=compute([p]);assert.equal(out.active.length,1);assert.equal(out.archives,1);assert.equal(out.topics,2);assert.equal(out.prepared,0);assert.equal(out.remaining,1);assert.equal(out.externalOnly,1);assert.equal(out.correct,1);assert.equal(out.minutes,30);
const pdf={...p,id:'q',cloudFile:'pdf',goal:'',cards:[]};
assert.equal(compute([p,pdf]).prepared,1);assert.equal(compute([p,{...pdf,ocrUnverified:true}]).prepared,0);assert.equal(compute([p,{...pdf,cloudVersion:'0'}]).prepared,0);assert.equal(compute([]).cards,0);console.log('PASS: real topic grouping, incomplete attachments, OCR flag, archived course, actual card outcomes and planned time');
