/* Atlante: ripasso adattivo e obiettivi. Dati esclusivamente nel backup locale esistente. */
(()=>{
'use strict';
const intervals=[1,3,7,14,30,60],day=86400000;
function nextReview(previous,grade,at=Date.now()){
 const old=previous&&Number.isInteger(previous.level)?Math.max(-1,Math.min(intervals.length-1,previous.level)):-1;
 if(grade==='Corretto'){const level=Math.min(old+1,intervals.length-1);return {level,due:new Date(at+intervals[level]*day).toISOString(),lastGrade:grade,at:new Date(at).toISOString()}}
 if(grade==='Parziale')return {level:Math.max(-1,old-1),due:new Date(at+day).toISOString(),lastGrade:grade,at:new Date(at).toISOString()};
 if(grade==='Errore')return {level:-1,due:new Date(at+10*60000).toISOString(),lastGrade:grade,at:new Date(at).toISOString()};
 throw Error('Esito non valido');
}
function reviewState(c){
 if(c.review&&Number.isInteger(c.review.level)&&Number.isFinite(Date.parse(c.review.due)))return c.review;
 let state=null;for(const a of c.attempts||[]){const at=Date.parse(a.date);if(Number.isFinite(at)&&['Corretto','Parziale','Errore'].includes(a.grade))state=nextReview(state,a.grade,at)}
 return state;
}
function isDue(c,now=Date.now()){const r=reviewState(c);return !r||Date.parse(r.due)<=now}
function record(c,grade,at=Date.now()){c.review=nextReview(reviewState(c),grade,at);return c.review}
function formatDate(v){if(!v||!Number.isFinite(Date.parse(v)))return '—';return new Intl.DateTimeFormat('it-IT',{dateStyle:'short',timeStyle:'short',timeZone:'Europe/Rome'}).format(new Date(v))}
function dateKey(d=new Date()){return new Intl.DateTimeFormat('sv-SE',{year:'numeric',month:'2-digit',day:'2-digit',timeZone:'Europe/Rome'}).format(d)}
function data(){try{return JSON.parse(localStorage.getItem('atlante.cloud.catalog.v1')||'{}')}catch{return {}}}
let expanded=true;
function ready(p){return unlocked(p)>=4}
function deck(){return db.projects.flatMap(p=>p.cards.map(c=>({p,c,r:reviewState(c),ready:ready(p)})))}
function openProject(p,phase){if(!p)return;stopSpeech();inverse=false;db.current=p.id;p.step=Math.min(phase,unlocked(p));render();window.scrollTo(0,0)}
function openReview(p,c){if(!p||!c||!ready(p))return notify('Completa prima comprensione, schema e schede PHOENIX.');stopSpeech();inverse=false;db.current=p.id;p.step=4;p.filter='In scadenza';p.quiz={card:c.id,answer:'',revealed:false};render();document.getElementById('work').scrollIntoView({block:'start'});}
function renderAgenda(){
 const host=document.getElementById('studyAgenda');if(!host)return;
 const active=project();host.hidden=active.step===4||inverse;if(host.hidden)return;
 const all=deck(),due=all.filter(x=>x.ready&&isDue(x.c)).sort((a,b)=>(a.r?Date.parse(a.r.due):0)-(b.r?Date.parse(b.r.due):0));
 const future=all.filter(x=>x.ready&&x.r&&!isDue(x.c)).sort((a,b)=>Date.parse(a.r.due)-Date.parse(b.r.due));
 const started=db.projects.filter(p=>p.source.trim()||p.goal.trim()||p.cards.length);
 const now=dateKey(),weekday=new Intl.DateTimeFormat('it-IT',{weekday:'long',timeZone:'Europe/Rome'}).format(new Date());
 const cloud=data(),s=cloud.schedule,valid=s?.weekStart&&s?.weekEnd&&now>=s.weekStart&&now<=s.weekEnd;
 const slots=valid?(s.slots||[]).filter(r=>String(r[0]).toLowerCase().startsWith(weekday.toLowerCase())):[];
 const recent=(cloud.files||[]).filter(f=>!db.projects.some(p=>p.cloudFile===f.id&&p.cloudVersion===f.modifiedTime)).slice(0,8);
 const assessed=all.filter(x=>x.r||x.c.grade),correct=all.filter(x=>(x.r?.lastGrade||x.c.grade)==='Corretto'),errors=all.filter(x=>['Parziale','Errore'].includes(x.r?.lastGrade||x.c.grade));
 const goals=started.slice().sort((a,b)=>(a.goalDeadline||'9999').localeCompare(b.goalDeadline||'9999'));
 const stats='<div class="agenda-metrics">'+[['Ripassi in scadenza',due.length],['Schede con esito',assessed.length+'/'+all.length],['Ultimo esito corretto',correct.length],['Da consolidare',errors.length]].map(([l,v])=>'<div><strong>'+esc(v)+'</strong><span>'+esc(l)+'</span></div>').join('')+'</div>';
 const dueList=due.length?due.map(({p,c,r})=>'<div class="agenda-line"><div><b>'+esc(c.label)+'</b><small>'+esc(p.subject+' · '+p.name)+' · '+esc(r?(r.lastGrade+' · '+formatDate(r.due)):'Primo richiamo')+'</small></div><button data-agenda-review="'+esc(c.id)+'" data-agenda-project="'+esc(p.id)+'">Ripassa</button></div>').join(''):'<p class="note">Nessun richiamo pronto in scadenza. Completa le schede PHOENIX per iniziare il ripasso.</p>';
 const goalList=goals.length?goals.map(p=>{const n=p.cards.length,ok=p.cards.filter(c=>(reviewState(c)?.lastGrade||c.grade)==='Corretto').length;const state=!p.goal.trim()?'Obiettivo da definire':p.goalDeadline&&p.goalDeadline<now?'Scadenza trascorsa · verifica obiettivo':p.goalDone?'Obiettivo verificato dall’utente':p.goalDeadline?'Scadenza '+p.goalDeadline:'Scadenza non definita';return '<div class="agenda-line"><div><b>'+esc(p.subject+' · '+p.name)+'</b><small>'+esc(p.goal||'Definisci cosa devi saper spiegare o risolvere.')+'</small><small>'+esc(state)+' · '+ok+'/'+n+' schede con ultimo esito corretto</small></div>'+(p.source.trim()?'<button data-agenda-open="'+esc(p.id)+'" data-phase="2">Comprendi</button>':'')+'<button data-agenda-open="'+esc(p.id)+'" data-phase="1">Prima lettura</button><button data-agenda-open="'+esc(p.id)+'" data-phase="'+esc(p.step)+'">Riprendi</button></div>'}).join(''):'<p class="note">Apri una lezione e definisci un obiettivo verificabile nella fase Organizza.</p>';
 host.innerHTML='<div class="row agenda-head"><div><div class="eyebrow">REGIA OCME · '+esc(now)+'</div><h2>Studio di oggi</h2></div><button type="button" id="agendaToggle" aria-expanded="'+expanded+'">'+(expanded?'Comprimi':'Espandi')+'</button></div>'+stats+(expanded?'<div class="agenda-grid"><section><h3>Orario scolastico</h3>'+(slots.length?slots.map(r=>'<p class="agenda-slot"><b>'+esc(r[1]+'–'+r[2])+'</b> '+esc(r[3])+'</p>').join(''):valid?'<p>Nessuna lezione prevista oggi.</p>':'<p class="note">Orario della settimana non sincronizzato.</p>')+'<h3>Obiettivi di studio</h3>'+goalList+'</section><section><h3>Ripetizione spaziata</h3><p class="note">Corretto: 1 · 3 · 7 · 14 · 30 · 60 giorni. Parziale: domani, con un livello in meno. Errore: fra 10 minuti, poi ripartenza.</p>'+dueList+(future.length?'<details><summary>Prossimi richiami · '+future.length+'</summary>'+future.slice(0,15).map(x=>'<div class="agenda-line"><div><b>'+esc(x.c.label)+'</b><small>'+esc(x.p.subject+' · '+formatDate(x.r.due))+'</small></div></div>').join('')+'</details>':'')+'<h3>Materiali Classroom da acquisire</h3>'+(recent.length?recent.map(f=>'<div class="agenda-line"><div><b>'+esc(f.name)+'</b><small>'+esc(f.course||'Classroom')+'</small></div><button data-agenda-material="'+esc(f.id)+'">Apri</button></div>').join(''):'<p class="note">Nessun nuovo materiale nel catalogo locale, oppure Classroom non ancora sincronizzato.</p>')+'</section></div>':'');
}
document.addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;if(b.id==='agendaToggle'){expanded=!expanded;renderAgenda();return}if(b.dataset.agendaOpen){openProject(db.projects.find(p=>p.id===b.dataset.agendaOpen),Number(b.dataset.phase));return}if(b.dataset.agendaReview){const p=db.projects.find(p=>p.id===b.dataset.agendaProject);openReview(p,p?.cards.find(c=>c.id===b.dataset.agendaReview));return}if(b.dataset.agendaMaterial){if(window.atlanteOpenMaterial)window.atlanteOpenMaterial(b.dataset.agendaMaterial);else notify('Collega Classroom dalla fase Sorgente.');return}if(b.id==='goalDone'){const p=project();if(!p.goal.trim())return notify('Definisci prima l’obiettivo.');p.goalDone=!p.goalDone;render()}});
document.addEventListener('change',e=>{if(e.target.id==='goalDeadline'){const p=project();p.goalDeadline=e.target.value;p.goalDone=false;save();renderAgenda()}});
window.atlanteStudy={nextReview,reviewState,isDue,record,formatDate,render:renderAgenda};
renderAgenda();setInterval(renderAgenda,60000);
})();
