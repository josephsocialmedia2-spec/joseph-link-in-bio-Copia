/* Preparazione locale automatica. Fonte e materiale derivato restano separati. */
(()=>{
'use strict';
let database,working=false;
const cache=new Map();
const version='prep-1';
function openDB(){if(!database)database=new Promise((ok,no)=>{const r=indexedDB.open('atlante.preparazione.v1',1);r.onupgradeneeded=()=>r.result.createObjectStore('packages');r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error)});return database}
async function load(key){const d=await openDB();return new Promise((ok,no)=>{const r=d.transaction('packages').objectStore('packages').get(key);r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error)})}
async function store(key,value){const d=await openDB();return new Promise((ok,no)=>{const t=d.transaction('packages','readwrite');t.objectStore('packages').put(value,key);t.oncomplete=()=>ok();t.onerror=()=>no(t.error)})}
async function hash(source){const b=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(source));return Array.from(new Uint8Array(b),n=>n.toString(16).padStart(2,'0')).join('')}
function validate(a,source,sha){if(!a?.integrity||a.source!==source||a.study?.sha256!==sha)throw Error('Integrità della fonte non verificata');return a}
async function get(p){
 const source=p.source,subject=p.subject;if(!source.trim())throw Error('Fonte senza testo: trascrizione necessaria.');
 const sha=await hash(source),key=version+'|'+subject+'|'+sha;
 let promise=cache.get(key);
 if(!promise){
  promise=(async()=>{let existing;try{existing=await load(key)}catch{}let a;
   if(existing)a=validate(existing,source,sha);else{a=validate(await window.atlantePython.analyze(source,subject),source,sha);await store(key,a)}
   return a})();
  cache.set(key,promise);promise.catch(()=>cache.delete(key));if(cache.size>12)cache.delete(cache.keys().next().value);
 }
 const a=await promise;
 if(p.source!==source||p.subject!==subject)throw Error('Fonte cambiata durante la preparazione.');
 const meta={version,sha256:sha,subject,status:a.study.status,blocks:a.study.blocks.length,summary:a.study.summary.length,unknown:a.unknown.length,missing:a.missing.length};
 if(JSON.stringify(meta)!==JSON.stringify(p.preparation)){p.preparation=meta;save()}
 return a;
}
function state(f,p,issues){
 if(p){if(!p.source.trim())return 'OCR necessario';if(p.preparation?.version===version&&p.preparation.subject===p.subject)return p.ocrUnverified?'OCR preparato · da verificare':'Preparato';if(p.preparation?.status?.startsWith('Errore:'))return 'Errore Python';return 'In coda Python'}
 if(f.external)return 'Risorsa esterna';
 if(issues?.[f.id]?.version===f.modifiedTime)return 'Importazione non riuscita';
 return 'Da importare';
}
function snapshot(files,projects,issues){
 const latest=new Map(projects.filter(p=>p.cloudFile).map(p=>[JSON.stringify([p.cloudFile,p.cloudVersion]),p]));
 return files.map(f=>{const p=latest.get(JSON.stringify([f.id,f.modifiedTime]));return {f,p,state:state(f,p,issues),detail:issues?.[f.id]?.version===f.modifiedTime?issues[f.id].reason:''}})
}
function status(){
 const el=document.getElementById('prepStatus');if(!el)return;
 const all=db.projects.filter(p=>p.source.trim()),ready=all.filter(p=>p.preparation?.version===version&&p.preparation?.subject===p.subject).length;
 el.textContent=ready+' / '+all.length+' documenti locali con pacchetto preparato · '+(working?'elaborazione Python in corso':'elaborazione automatica quando Atlante è aperto');
 const host=document.getElementById('prepCoverage');if(!host)return;
 let cat={};try{cat=JSON.parse(localStorage.getItem('atlante.cloud.catalog.v1')||'{}')}catch{}
 const rows=snapshot(cat.files||[],db.projects,cat.importIssues||{});const states=['Preparato','In coda Python','Da importare','OCR necessario','OCR preparato · da verificare','Errore Python','Importazione non riuscita','Risorsa esterna'];
 const groups=new Map();for(const r of rows){const key=r.f.course||'Altro';if(!groups.has(key))groups.set(key,[]);groups.get(key).push(r)}
 const counts=rs=>states.map(s=>s+': '+rs.filter(r=>r.state===s).length).join(' · ');
 const oldOpen=new Set([...host.querySelectorAll('details[open]')].map(d=>d.dataset.course));
 host.innerHTML='<h3>Copertura dell’intero archivio Classroom</h3><div class="row"><button type="button" data-prep-ocr>Riprova OCR</button><span id="ocrProgress" class="note">OCR locale automatico · trascrizioni da verificare</span></div><p class="note">'+esc((cat.classroomCourses||[]).length)+' corsi rilevati · '+rows.length+' risorse catalogate'+(cat.classroomComplete===false?' · catalogo parziale':'')+'</p><p>'+esc(counts(rows))+'</p>'+[...groups].sort(([a],[b])=>a.localeCompare(b,'it')).map(([name,rs])=>'<details data-course="'+esc(name)+'" '+(oldOpen.has(name)?'open':'')+'><summary><b>'+esc(name)+'</b> · '+rs.filter(r=>r.state==='Preparato').length+'/'+rs.length+'</summary><p class="note">'+esc(counts(rs))+'</p>'+rs.map(r=>'<div class="agenda-line"><div><b>'+esc(r.f.name)+'</b><small>'+esc(r.state)+(r.p?.preparation?.unknown?' · '+esc(r.p.preparation.unknown)+' termini senza voce':'')+'</small>'+(r.detail?'<small>'+esc(r.detail)+'</small>':'')+(r.p?.ocrError?'<small>'+esc(r.p.ocrError)+'</small>':'')+(r.state==='Errore Python'?'<small>'+esc(r.p.preparation.status)+'</small>':'')+'</div><button type="button" data-agenda-material="'+esc(r.f.id)+'">Apri</button></div>').join('')+'</details>').join('')+'<p class="note">Preparato significa pacchetto estrattivo disponibile, non comprensione verificata. Le risorse esterne, i PDF senza testo e i file bloccati non vengono conteggiati come elaborati.</p>';
}
async function scan(){if(working||!navigator.onLine)return;working=true;status();try{
 for(const p of [...db.projects]){
  if(!p.source.trim())continue;
  if(p.preparation?.version===version&&p.preparation.subject===p.subject){continue}
  try{await get(p)}catch(e){if(!p.preparation||p.preparation.version!==version){p.preparation={status:'Errore: '+String(e.message).slice(0,140)};save()}}
  status();
 }
}finally{working=false;status()}}
function schema(a){return a.study.outline.map(n=>'  '.repeat(n.depth)+a.study.blocks[n.block].text.trim()).join('\n')}
function summaryPanel(a){const s=a.study;const gloss=a.words.map(w=>'<p><b>'+esc(w.lemma)+'</b> — '+esc(w.base)+' <small>Voce d’archivio; verifica contestuale</small></p>').join('');
 const blocks=s.summary.map(i=>'<blockquote style="white-space:pre-wrap">'+esc(s.blocks[i].text)+'</blockquote>').join('');
 return '<section class="card"><h2>Riassunto estrattivo · parole originali</h2><p class="note">'+s.summary.length+' blocchi citati in ordine su '+s.blocks.length+' · '+s.omitted+' non inclusi. Il riassunto non garantisce copertura completa: il documento integrale rimane la fonte.</p>'+blocks+'<h3>Glossario separato</h3>'+ (gloss||'<p>Nessun termine riconosciuto.</p>')+'<h3>Schema a cascata · struttura documentale</h3><pre class="tree">'+esc(schema(a))+'</pre><p class="note">Solo livelli espliciti del testo. Se il PDF non conserva titoli e indentazione, l’elenco resta piatto.</p><details><summary>Integrità SHA-256 e lacune</summary><p style="overflow-wrap:anywhere">'+esc(s.sha256)+'</p><p>'+esc(a.unknown.join(', ')||'Nessuna parola senza voce')+'</p><p>Le parole sconosciute non sono sostituite. Le voci locali non equivalgono a una validazione etimologica completa.</p></details></section>'}
function memoryPanel(a,c){const s=a.study,label=(c.label+' '+c.meaning).toLocaleLowerCase('it');const hints=s.hints.filter(h=>label.includes(h.term.toLocaleLowerCase('it')));const nums=s.numbers.filter(n=>label.includes(n.text));return '<div class="card"><h3>Preparazione PHOENIX</h3><p class="note">Suggerimenti deterministici, da validare dopo la comprensione. Nessuna associazione modifica le spiegazioni.</p>'+(hints.length?hints.map(h=>'<div class="track"><span style="font-size:2rem" role="img" aria-label="'+esc(h.hook)+'">'+esc(h.image)+'</span><span>'+esc(h.term)+' → '+esc(h.hook)+'<br><small>Lettere in ordine: '+esc(h.match)+'</small></span></div>').join(''):'<p>Nessuna immagine/gancio corrispondente nell’archivio locale.</p>')+(nums.length?'<h4>Conversione numerica</h4>'+nums.map(n=>'<p>'+esc(n.text)+' → '+esc(n.groups.join(' · '))+'<br><small>Major convenzionale non ancora confermato come tuo schedario.</small></p>').join(''):'')+'</div>'}
function renderMemory(p){const target=document.getElementById('preparedPhoenix'),c=card();if(!target||!c||p.step!==3||!p.approved)return;get(p).then(a=>{if(project()===p&&card()===c&&target.isConnected)target.innerHTML=memoryPanel(a,c)}).catch(e=>{if(target.isConnected)target.textContent=e.message})}
document.addEventListener('click',e=>{if(e.target.closest('[data-prep-ocr]'))window.atlanteOCR?.scan(true)});
window.atlantePrep={get,scan,status,schema,summaryPanel,renderMemory,snapshot};status();setTimeout(scan,1500);setInterval(scan,60000);window.addEventListener('online',scan);
})();
