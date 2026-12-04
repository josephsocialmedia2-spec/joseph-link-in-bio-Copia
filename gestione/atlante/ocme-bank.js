/* ATLANTE 36 - banca di risposte, fonti locali e interlocutore didattico. Nessuna chiamata a IA esterna. */
(()=>{
'use strict';
const str=v=>String(v??''), norm=v=>str(v).normalize('NFKC').trim().replace(/\s+/g,' ').toLocaleLowerCase('it');
const key=(...x)=>JSON.stringify(x.map(str));
function groupCatalog(cat,projects){
 const courses=new Map([...(cat.classroomCourses||[]),...(cat.inventoryCourses||[])].map(c=>[str(c.id),c]));
 const all=[...(cat.files||[])];
 const current=new Map(projects.filter(p=>p.cloudFile).map(p=>[key(p.cloudFile,p.cloudVersion),p]));
 // I materiali locali restano distinti dai documenti originali del docente.
 for(const p of projects){if(p.cloudFile||p.bankUnit||!str(p.source).trim()&&!p.cloudPdfKey)continue;const cid='local:'+p.subject;
  if(!courses.has(cid))courses.set(cid,{id:cid,name:p.subject+' · Materiali locali'});
  all.push({id:'local:'+p.id,name:p.name,course:p.subject,modifiedTime:'',localProject:p.id,courseRefs:[{id:cid,name:p.subject,postId:'local:'+p.id,title:p.name}]});
 }
 const local=new Map(projects.map(p=>[p.id,p]));
 const topicNames=new Map();
 for(const f of all)for(const r of f.courseRefs||[])if(r.topicId&&r.topicName)topicNames.set(key(r.id,r.topicId),r.topicName);
 const buckets=new Map();
 for(const f of all){
  let refs=f.courseRefs||[];if(!refs.length){const match=[...courses.values()].find(c=>c.name===f.course);const cid=f.courseId||match?.id||'legacy:'+str(f.course||'Altro');refs=[{id:cid,name:f.course||'Altro',postId:f.id,title:f.lesson||f.name}]}
  for(const r of refs){const cid=str(r.id);if(!courses.has(cid))courses.set(cid,{id:cid,name:r.name||f.course||'Altro'});
   const title=str(r.title||((f.lesson&&!['announcements','courseWork','courseWorkMaterials'].includes(f.lesson))?f.lesson:f.name)||'Materiale senza titolo');
   const name=str(r.topicName||topicNames.get(key(cid,r.topicId))||'').trim();
   const topic=name||(!r.topicId?title:'Argomento Classroom · '+str(r.topicId));
   const tk=key(cid,name?'topic:'+norm(name):r.topicId?'topic-id:'+r.topicId:'titolo:'+norm(title));
   let g=buckets.get(tk);if(!g){g={id:tk,courseId:cid,title:topic,files:new Map(),posts:new Map(),explicit:!!(name||r.topicId)};buckets.set(tk,g)}
   const fk=key(f.id,f.modifiedTime);
   if(!g.files.has(fk)){const p=f.localProject?local.get(f.localProject):current.get(fk);let text='';
    if(!f.external){if(p&&!p.ocrUnverified)text=str(p.source);else if(!p)text=str(f.inlineText)}
    g.files.set(fk,{f,p,text,status:f.external?'Risorsa esterna':p?.ocrUnverified?'OCR da verificare':text.trim()?'Testo disponibile':p?'Testo non estraibile':'Da importare'});
   }
   const pk=str(r.postId||f.id);let post=g.posts.get(pk);if(!post){post={id:pk,title,files:new Set()};g.posts.set(pk,post)}
   post.files.add(fk);
  }
 }
 const result=[...courses.values()].map(c=>({...c,id:str(c.id),groups:[]}));
 const byCourse=new Map(result.map(c=>[c.id,c]));
 for(const g of buckets.values()){
  const files=[...g.files.values()],posts=[...g.posts.values()];
  const items=[{id:key(g.id,'overview'),title:g.title,question:'Come spiegheresti «'+g.title+'» nel suo complesso?',files}];
  // Le domande specifiche riflettono titoli reali, non argomenti inventati.
  const seen=new Set([norm(g.title)]);
  for(const post of posts){if(!norm(post.title)||seen.has(norm(post.title)))continue;seen.add(norm(post.title));items.push({id:key(g.id,'post',post.id),title:post.title,question:'Che cosa devi saper spiegare su «'+post.title+'»?',files:files.filter(x=>post.files.has(key(x.f.id,x.f.modifiedTime)))})}
  byCourse.get(g.courseId)?.groups.push({...g,files,posts,items});
 }
 for(const c of result)c.groups.sort((a,b)=>a.title.localeCompare(b.title,'it'));
 return result.sort((a,b)=>str(a.name).localeCompare(str(b.name),'it'));
}
function excerpt(text,max=850){
 const s=str(text).trim();if(s.length<=max)return s;
 // Frammento letterale: nessuna parafrasi automatica di formule o termini tecnici.
 const end=s.lastIndexOf('\n',max);const dot=s.lastIndexOf('. ',max);
 const cut=Math.max(end,dot>=0?dot+1:0);return s.slice(0,cut>=Math.floor(max*.4)?cut:max).trim()+' …';
}
function draft(item){
 const sources=item.files.map((x,i)=>({n:i+1,id:x.f.id,version:str(x.f.modifiedTime),name:str(x.f.name),url:str(x.f.webViewLink),status:x.status,text:str(x.text)}));
 const readable=sources.filter(x=>x.text.trim());
 const rows=readable.map(x=>({cue:'Che cosa emerge dalla fonte '+x.n+' · '+x.name+'?',notes:'['+x.n+'] '+excerpt(x.text)}));
 return {sources,readable:readable.length,source:readable.map(x=>'FONTE ['+x.n+'] · '+x.name+'\n'+x.text).join('\n\n'),answer:rows.map(r=>r.notes).join('\n\n'),rows};
}
function signature(item){return key(...item.files.map(x=>key(x.f.id,x.f.modifiedTime,x.text.length,x.status)).sort())}
function catalog(){try{return JSON.parse(localStorage.getItem('atlante.cloud.catalog.v1')||'{}')}catch{return {}}}
let snapshot=[],lookup=new Map(),filter='',allCourses=false,openTopics=new Set(),openCourses=new Set();
function url(v){try{const u=new URL(v);return u.protocol==='https:'||u.protocol==='http:'?u.href:''}catch{return ''}}
function stored(id){return db.projects.filter(p=>p.bankUnit?.id===id)}
function showCourse(c){return !filter||norm(c.name).includes(norm(filter))||c.groups.some(g=>norm(g.title).includes(norm(filter))||g.files.some(x=>norm(x.f.name).includes(norm(filter))))}
function showGroup(c,g){return !filter||norm(c.name).includes(norm(filter))||norm(g.title).includes(norm(filter))||g.files.some(x=>norm(x.f.name).includes(norm(filter)))}
function renderBank(){
 const host=document.getElementById('ocmeBank');if(!host)return;host.hidden=project().step!==0||inverse;if(host.hidden)return;
 const opened=[...host.querySelectorAll('details[open]')];for(const d of host.querySelectorAll('details[data-bank-course]'))openCourses.delete(d.dataset.bankCourse);for(const d of host.querySelectorAll('details[data-bank-topic]'))openTopics.delete(d.dataset.bankTopic);
 for(const d of opened){if(d.dataset.bankCourse)openCourses.add(d.dataset.bankCourse);if(d.dataset.bankTopic)openTopics.add(d.dataset.bankTopic)}
 snapshot=groupCatalog(catalog(),db.projects);lookup=new Map();for(const c of snapshot)for(const g of c.groups)for(const item of g.items)lookup.set(item.id,{c,g,item});
 const active=snapshot.filter(c=>c.courseState!=='ARCHIVED'),archived=snapshot.filter(c=>c.courseState==='ARCHIVED'),groups=active.flatMap(c=>c.groups);
 const files=[...new Map(groups.flatMap(g=>g.files).map(x=>[key(x.f.id,x.f.modifiedTime),x])).values()];
 const units=db.projects.filter(p=>p.cornell?.question&&p.teachReview);
 const due=units.filter(p=>Date.parse(p.teachReview.due)<=Date.now());
 const dueList=due.map(p=>'<div class="agenda-line"><div><b>'+esc(p.cornell.question)+'</b><small>'+esc(p.subject+' · '+window.atlanteStudy.formatDate(p.teachReview.due))+'</small></div><button data-bank-review="'+esc(p.id)+'">Esponi</button></div>').join('');
 const itemView=item=>{const ps=stored(item.id),latest=ps.at(-1),available=item.files.filter(x=>x.text.trim()).length,changed=latest&&latest.bankUnit.signature!==signature(item);const status=changed?'new':latest?.teachReview?.lastGrade==='Corretto'?'done':latest?'working':'new';const label=changed?'Fonti aggiornate':status==='done'?'Ultima esposizione corretta':status==='working'?'In corso':'Da iniziare';
 return '<div class="bank-question"><div><span class="atlas-status '+status+'">'+label+'</span><strong>'+esc(item.question)+'</strong><small>'+available+'/'+item.files.length+' fonti con testo · '+(latest?.cornell?.confirmed?'Risposta verificata':latest?'Bozza salvata':'Bozza da ricavare')+(changed?' · Fonti aggiornate':'')+'</small></div><button type="button" data-bank-select="'+esc(item.id)+'" '+(!available&&!latest?'disabled':'')+'>'+(latest?'Riprendi':'Seleziona → C')+'</button>'+(changed&&available?'<button type="button" data-bank-revision="'+esc(item.id)+'">Nuova revisione</button>':'')+'</div>'};
 const groupView=g=>'<details class="bank-topic" data-bank-topic="'+esc(g.id)+'" '+(openTopics.has(g.id)||filter?'open':'')+'><summary><b>'+esc(g.title)+'</b> · '+g.files.length+' materiali · '+g.items.length+' domande</summary><div class="bank-sources">'+g.files.map(x=>'<div><span>'+esc(x.f.name)+'</span><small>'+esc(x.status)+'</small>'+(url(x.f.webViewLink)?'<a href="'+esc(url(x.f.webViewLink))+'" target="_blank" rel="noopener noreferrer">Originale ↗</a>':'')+'</div>').join('')+'</div><h3>Agglomerato delle risposte da 100</h3>'+g.items.map(itemView).join('')+'</details>';
 const courseView=c=>'<details class="bank-course" data-bank-course="'+esc(c.id)+'" '+(openCourses.has(c.id)||filter?'open':'')+'><summary><b>'+esc(c.name)+'</b> · '+c.groups.length+' argomenti · '+c.groups.reduce((n,g)=>n+g.files.length,0)+' risorse</summary>'+c.groups.filter(g=>showGroup(c,g)).map(groupView).join('')+(c.groups.length?'':'<p class="note">Nessun materiale catalogato.</p>')+'</details>';
 host.innerHTML='<section class="card ocme-method"><h2>O · Agglomerato di tutto il materiale</h2><p class="note">Corsi → argomenti Classroom (se disponibili) → fonti → domande. I materiali senza argomento sono raggruppati per titolo; le classificazioni non sono inferenze semantiche.</p><div class="agenda-metrics">'+[['Corsi',active.length],['Argomenti',groups.length],['Materiali distinti',files.length],['Testi disponibili',files.filter(x=>x.text.trim()).length]].map(([l,n])=>'<div><strong>'+n+'</strong><span>'+l+'</span></div>').join('')+'</div><div class="row"><label>Filtra materia, argomento, documento<input id="bankFilter" type="search" value="'+esc(filter)+'" placeholder="Cerca…"></label><button type="button" id="bankSearch">Cerca</button><button type="button" id="bankClear">Mostra tutto</button></div>'+active.filter(showCourse).map(courseView).join('')+(archived.length?'<button type="button" id="bankArchives">'+(allCourses?'Nascondi':'Mostra')+' corsi archiviati · '+archived.length+'</button>':'')+(allCourses?archived.filter(showCourse).map(courseView).join(''):'')+(!snapshot.length?'<p class="note">Collega Classroom e importa i materiali. Non sono presenti dati fittizi.</p>':'')+'<p class="note">Le bozze estrattive si creano dai testi disponibili, conservando le fonti integrali. I riferimenti a PDF non leggibili, scansioni e video restano visibili. Una bozza non è una risposta da 100 certificata.</p><h3>Ripasso delle esposizioni complete · '+due.length+'</h3>'+(dueList||'<p class="note">Nessuna esposizione completa in scadenza.</p>')+'</section>';
 window.atlantePriority?.render();
}
function selectItem(id,revision=false){
 const x=lookup.get(id);if(!x)return notify('Aggiorna l’agglomerato.');const existing=stored(id).at(-1);
 if(existing&&!revision){db.current=existing.id;inverse=false;stopSpeech();existing.step=Math.min(Math.max(2,existing.step),unlocked(existing));render();return}
 const d=draft(x.item);if(!d.readable)return notify('Nessun testo disponibile. Importa o trascrivi le fonti.');
 if(revision&&existing&&!confirm('Creare una nuova revisione separata? La precedente e i suoi ripassi restano conservati.'))return;
 const q=fresh(x.item.title,x.c.name);q.bankUnit={id:x.item.id,signature:signature(x.item),courseId:x.c.id,topic:x.g.title,sources:d.sources.map(({text,...s})=>s)};
 q.source=d.source;q.originalSource=d.source;q.filename='Agglomerato · '+x.item.title;q.index=d.sources.map(s=>'['+s.n+'] '+s.name+' · '+s.status).join('\n');q.goal='Saper rispondere e insegnare: '+x.item.question;
 q.cornell={question:x.item.question,answer:d.answer,rows:d.rows,summary:'',keywords:'',confirmed:false};
 q.step=2;db.projects.push(q);db.current=q.id;inverse=false;stopSpeech();render();notify('Bozza estrattiva preparata da '+d.readable+'/'+d.sources.length+' fonti. Verifica e completa la risposta in Cornell.');
}
function openTeachReview(id){const p=db.projects.find(x=>x.id===id);if(!p||unlocked(p)<4)return notify('Completa prima la fase M.');db.current=p.id;inverse=false;stopSpeech();p.step=4;if(!p.teachSession||p.teachSession.grade)p.teachSession=newSession(p);render();}
function sourcePanel(p){if(!p.bankUnit)return '';const s=p.bankUnit.sources||[],missing=s.filter(x=>x.status!=='Testo disponibile');return '<section class="card ocme-method"><h2>Fonti della risposta da 100</h2><p>'+esc(p.bankUnit.topic)+' · '+(s.length-missing.length)+'/'+s.length+' testi disponibili al momento della selezione</p>'+s.map(x=>'<div class="agenda-line"><div><b>['+x.n+'] '+esc(x.name)+'</b><small>'+esc(x.status)+'</small></div>'+(url(x.url)?'<a href="'+esc(url(x.url))+'" target="_blank" rel="noopener noreferrer">Originale ↗</a>':'')+'</div>').join('')+'<p class="note">La risposta precompilata è una selezione di citazioni, non una spiegazione completa. Le fonti integrali sono nella sezione di comprensione e prima lettura. Controlla eventuali fonti mancanti prima di approvare.</p><button id="bankPrompt" type="button">Copia prompt per elaborare la risposta da 100</button></section>'}
function followups(p){
 const rows=p.cornell?.rows||[];
 const cues=rows.map(r=>str(r.cue).trim()).filter(Boolean);
 return [...new Set([str(p.cornell?.question||p.goal||p.name).trim(),...cues,'Quali termini devo conoscere per capire il fenomeno?','Come funziona? Spiegami i passaggi e le relazioni, se pertinenti.','Puoi farmi un esempio concreto e verificare che io abbia capito?'].filter(Boolean))];
}
function newSession(p){return {questions:followups(p),answers:[],index:0,revealed:false,grade:'',started:new Date().toISOString()}}
function teaching(p){
 if(!p.cornell?.confirmed||!p.cornell.question.trim()||!p.cornell.answer.trim())return '';
 const s=p.teachSession||(p.teachSession=newSession(p)),i=s.index,finished=i>=s.questions.length;
 const feedback=s.revealed?'<h3>Risposta da 100 di riferimento</h3><div class="original">'+esc(p.cornell.answer)+'</div><h3>La tua spiegazione</h3>'+s.questions.map((q,j)=>'<details><summary>'+esc(q)+'</summary><div class="original">'+esc(s.answers[j]||'')+'</div></details>').join('')+'<p>Valuta i concetti mancanti, gli errori tecnici, la chiarezza e l’esempio. L’interlocutore locale non comprende semanticamente le risposte; l’esito è una tua autovalutazione.</p>'+(s.grade?'<p>Esito: <b>'+esc(s.grade)+'</b> · prossimo richiamo '+esc(window.atlanteStudy.formatDate(p.teachReview?.due))+'</p><button data-teach="restart">Nuova esposizione</button>':'<div class="actions">'+['Corretto','Parziale','Errore'].map(g=>'<button data-teach="grade" data-teach-grade="'+g+'">'+g+'</button>').join('')+'</div>'):'';
 const transcript=i>0&&!finished?'<details class="atlas-transcript"><summary>Dialogo precedente · '+i+' risposte</summary>'+s.questions.slice(0,i).map((q,j)=>'<div class="bank-listener"><b>Interlocutore</b><p>'+esc(q)+'</p></div><div class="atlas-learner"><b>Tu</b><p>'+esc(s.answers[j]||'')+'</p></div>').join('')+'</details>':'';
 return '<section class="card ocme-method atlas-teaching"><h2>E · Insegna all’interlocutore</h2><p class="note">Simulazione locale guidata, basata sulle domande Cornell. Nessun giudizio semantico automatico. Rispondi senza appunti, poi confronta.</p><progress value="'+Math.min(i,s.questions.length)+'" max="'+s.questions.length+'"></progress><p>'+Math.min(i,s.questions.length)+'/'+s.questions.length+' domande affrontate</p>'+transcript+(!finished?'<div class="bank-listener"><b>Interlocutore</b><p>'+esc(s.questions[i])+'</p></div><label>La tua spiegazione</label><textarea id="teachAnswer" rows="6">'+esc(s.answers[i]||'')+'</textarea><button data-teach="next" class="primary">Ho finito di spiegare · Continua</button>':s.revealed?feedback:'<button data-teach="reveal" class="primary">Confronta con la risposta da 100</button>')+'</section>';
}
document.addEventListener('input',e=>{const t=e.target;if(t.id==='teachAnswer'&&project().teachSession){const s=project().teachSession;if(!s.revealed)s.answers[s.index]=t.value;save()}});
document.addEventListener('keydown',e=>{if(e.target.id==='bankFilter'&&e.key==='Enter'){e.preventDefault();filter=e.target.value;renderBank()}});
document.addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;
 if(b.id==='bankSearch'){filter=document.getElementById('bankFilter').value;renderBank();return}
 if(b.id==='bankClear'){filter='';renderBank();return}
 if(b.id==='bankArchives'){allCourses=!allCourses;renderBank();return}
 if(b.dataset.bankSelect||b.dataset.bankRevision){selectItem(b.dataset.bankSelect||b.dataset.bankRevision,!!b.dataset.bankRevision);return}
 if(b.dataset.bankReview){openTeachReview(b.dataset.bankReview);return}
 if(b.id==='bankPrompt'){const p=project(),prompt='Elabora una risposta da 100 per un’interrogazione. Usa soltanto le fonti qui riportate, cita [n] per ogni concetto, segnala ciò che manca, non inventare definizioni o formule. Produci risposta discorsiva, Cornell (domande e appunti), sintesi, schema gerarchico e parole chiave. Domanda: '+p.cornell.question+'\n\n'+p.source; if(navigator.clipboard?.writeText)navigator.clipboard.writeText(prompt).then(()=>notify('Prompt e fonti copiati.')).catch(()=>notify('Appunti non accessibili al browser.'));else notify('Copia non disponibile in questo browser.');return}
 if(!b.dataset.teach)return;const p=project(),s=p.teachSession;if(!s)return;
 if(b.dataset.teach==='next'){if(!str(s.answers[s.index]).trim())return notify('Spiega prima il concetto.');s.index++}
 if(b.dataset.teach==='reveal'){if(s.index!==s.questions.length||s.questions.some((_,i)=>!str(s.answers[i]).trim()))return notify('Completa tutte le spiegazioni.');s.revealed=true}
 if(b.dataset.teach==='grade'){const g=b.dataset.teachGrade;if(!s.revealed||s.grade||!['Corretto','Parziale','Errore'].includes(g))return;s.grade=g;s.ended=new Date().toISOString();p.teachReview=window.atlanteStudy.nextReview(p.teachReview,g);(p.teachHistory??=[]).push(structuredClone(s))}
 if(b.dataset.teach==='restart'){if(!s.grade)return;p.teachSession=newSession(p)}
 save();render();
});
window.atlanteBank={groupCatalog,draft,signature,followups,render:renderBank,sourcePanel,teaching,select:selectItem,openTeachReview};
if(document.getElementById('ocmeBank'))render();
})();
