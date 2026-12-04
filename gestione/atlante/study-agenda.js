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
 const active=project();host.hidden=active.step!==0||inverse;window.atlanteStats?.render();window.atlantePriority?.render();if(host.hidden)return;
 const all=deck(),due=all.filter(x=>x.ready&&isDue(x.c)).sort((a,b)=>(a.r?Date.parse(a.r.due):0)-(b.r?Date.parse(b.r.due):0));
 const future=all.filter(x=>x.ready&&x.r&&!isDue(x.c)).sort((a,b)=>Date.parse(a.r.due)-Date.parse(b.r.due));
 const started=db.projects.filter(p=>p.source.trim()||p.goal.trim()||p.cards.length);
 const now=dateKey(),weekday=new Intl.DateTimeFormat('it-IT',{weekday:'long',timeZone:'Europe/Rome'}).format(new Date());
 const cloud=data(),s=cloud.schedule,valid=s?.weekStart&&s?.weekEnd&&now>=s.weekStart&&now<=s.weekEnd;
 const slots=valid?(s.slots||[]).filter(r=>String(r[0]).toLowerCase().startsWith(weekday.toLowerCase())):[];
 const assessed=all.filter(x=>x.r||x.c.grade),correct=all.filter(x=>(x.r?.lastGrade||x.c.grade)==='Corretto'),errors=all.filter(x=>['Parziale','Errore'].includes(x.r?.lastGrade||x.c.grade));
 const opened=new Set([...host.querySelectorAll('details[open]')].map(x=>x.dataset.agendaDetail));
 const fmt=new Intl.DateTimeFormat('it-IT',{hour:'2-digit',minute:'2-digit',hourCycle:'h23',timeZone:'Europe/Rome'}).format(new Date());
 const group=v=>{v=String(v||'').toLowerCase();return /cantier/.test(v)?'cantiere':/lettere|italiano|storia/.test(v)?'lettere':/progett|statica/.test(v)?'progettazione':/geoped|estimo|g\.e\.e/.test(v)?'gee':/english|inglese/.test(v)?'inglese':/matemat/.test(v)?'matematica':/topograf/.test(v)?'topografia':v};
 const courses=cloud.classroomCourses||[];
 const focus=slots.map(r=>{const gs=group(r[3]),matching=courses.filter(c=>group(c.name)===gs),course=matching.find(c=>c.courseState!=='ARCHIVED')||matching[0];const files=(cloud.files||[]).filter(f=>(f.courseRefs||[]).some(ref=>ref.id===course?.id)||(!f.courseRefs?.length&&course?.name===f.course));const newest=files.slice().sort((a,b)=>(b.modifiedTime||'').localeCompare(a.modifiedTime||'')).find(f=>!f.external);const state=fmt>=r[2]?'Conclusa':fmt>=r[1]?'In corso':'Prossima';return '<button type="button" class="focus-card" data-focus-subject="'+esc(r[3])+'" '+(!course?'disabled':'')+'><small>'+esc(r[1]+'–'+r[2]+' · '+state)+'</small><strong>'+esc(r[3])+'</strong><small>'+esc(course?(course.courseState==='ARCHIVED'?'Archivio · ':'')+(newest?.name||'Nessuna lezione catalogata'):'Corso non associato')+'</small></button>'});
 const goals=started.filter(p=>p.goal.trim()).sort((a,b)=>(a.goalDeadline||'9999').localeCompare(b.goalDeadline||'9999'));
 const stats='<div class="agenda-metrics">'+[['Ripassi oggi',due.length],['Schede con esito',assessed.length+'/'+all.length],['Ultimo esito corretto',correct.length],['Da consolidare',errors.length]].map(([l,v])=>'<div><strong>'+esc(v)+'</strong><span>'+esc(l)+'</span></div>').join('')+'</div>';
 const dueList=due.map(({p,c,r})=>'<div class="agenda-line"><div><b>'+esc(c.label)+'</b><small>'+esc(p.subject+' · '+p.name)+' · '+esc(r?(r.lastGrade+' · '+formatDate(r.due)):'Primo richiamo')+'</small></div><button data-agenda-review="'+esc(c.id)+'" data-agenda-project="'+esc(p.id)+'">Ripassa</button></div>').join('');
 const goalList=goals.map(p=>'<div class="agenda-line"><div><b>'+esc(p.subject+' · '+p.name)+'</b><small>'+esc(p.goal)+'</small><small>'+esc(p.goalDone?'Verificato':p.goalDeadline||'Senza scadenza')+'</small></div><button data-agenda-open="'+esc(p.id)+'" data-phase="1">Apri</button></div>').join('');
 host.innerHTML='<div class="row agenda-head"><div><div class="eyebrow">'+esc(now)+'</div><h2>Focus di oggi</h2></div></div>'+(slots.length?'<div class="focus-grid">'+focus.join('')+'</div>':'<p class="note">'+(valid?'Nessuna lezione prevista oggi.':'Orario della settimana non sincronizzato.')+'</p>')+stats+
 '<details data-agenda-detail="due" '+(opened.has('due')?'open':'')+'><summary>Ripassi in scadenza · '+due.length+'</summary>'+(dueList||'<p class="note">Nessun richiamo pronto.</p>')+'</details>'+
 '<details data-agenda-detail="goals" '+(opened.has('goals')?'open':'')+'><summary>Obiettivi definiti · '+goals.length+'</summary>'+(goalList||'<p class="note">Gli obiettivi si impostano nella prima lettura di ogni lezione.</p>')+'</details>'+
 (future.length?'<details data-agenda-detail="future" '+(opened.has('future')?'open':'')+'><summary>Prossimi richiami · '+future.length+'</summary>'+future.map(x=>'<div class="agenda-line"><div><b>'+esc(x.c.label)+'</b><small>'+esc(x.p.subject+' · '+formatDate(x.r.due))+'</small></div></div>').join('')+'</details>':'');

}
document.addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;if(b.dataset.focusSubject){window.atlanteFocusSubject?.(b.dataset.focusSubject);return}if(b.id==='agendaToggle'){expanded=!expanded;renderAgenda();return}if(b.dataset.agendaOpen){openProject(db.projects.find(p=>p.id===b.dataset.agendaOpen),Number(b.dataset.phase));return}if(b.dataset.agendaReview){const p=db.projects.find(p=>p.id===b.dataset.agendaProject);openReview(p,p?.cards.find(c=>c.id===b.dataset.agendaReview));return}if(b.dataset.agendaMaterial){if(window.atlanteOpenMaterial)window.atlanteOpenMaterial(b.dataset.agendaMaterial);else notify('Collega Classroom dalla fase Sorgente.');return}if(b.id==='goalDone'){const p=project();if(!p.goal.trim())return notify('Definisci prima l’obiettivo.');p.goalDone=!p.goalDone;render()}});
document.addEventListener('change',e=>{if(e.target.id==='goalDeadline'){const p=project();p.goalDeadline=e.target.value;p.goalDone=false;save();renderAgenda()}});
window.atlanteStudy={nextReview,reviewState,isDue,record,formatDate,render:renderAgenda};
renderAgenda();setInterval(renderAgenda,60000);
})();
