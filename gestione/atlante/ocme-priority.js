/* ATLANTE 37 · priorità didattiche spiegabili, nessuna scadenza inventata. */
(()=>{
'use strict';
const text=v=>String(v??''), norm=v=>text(v).normalize('NFKC').trim().toLocaleLowerCase('it');
const day=86400000, dateKey=d=>new Intl.DateTimeFormat('sv-SE',{year:'numeric',month:'2-digit',day:'2-digit',timeZone:'Europe/Rome'}).format(d);
function subject(v){const n=norm(v);return /cantier/.test(n)?'cantiere':/lettere|italiano|storia/.test(n)?'lettere':/progett|statica/.test(n)?'progettazione':/geoped|estimo|g\.e\.e/.test(n)?'gee':/english|inglese/.test(n)?'inglese':/matemat/.test(n)?'matematica':/topograf/.test(n)?'topografia':n}
function validDate(v){if(!/^\d{4}-\d{2}-\d{2}$/.test(text(v)))return false;const t=Date.parse(v+'T00:00:00Z');return Number.isFinite(t)&&new Date(t).toISOString().slice(0,10)===v}
function daysUntil(v,today){return validDate(v)?Math.round((Date.parse(v+'T00:00:00Z')-Date.parse(today+'T00:00:00Z'))/day):null}
function lessons(schedule,now){
 const today=dateKey(now),wd=new Intl.DateTimeFormat('it-IT',{weekday:'long',timeZone:'Europe/Rome'}).format(now);
 const valid=!!(validDate(schedule?.weekStart)&&validDate(schedule?.weekEnd)&&today>=schedule.weekStart&&today<=schedule.weekEnd);
 const subjects=new Set(valid?(schedule.slots||[]).filter(r=>norm(r[0]).startsWith(norm(wd))).map(r=>subject(r[3])):[]);
 return {valid,subjects};
}
function deadlines(item,courseId){
 const by=new Map();
 for(const x of item?.files||[])for(const r of x.f.courseRefs||[]){
  if(text(r.id)!==text(courseId)||r.kind!=='courseWork'||!validDate(r.dueDate))continue;
  const id=text(r.postId||x.f.id);if(!by.has(id))by.set(id,{date:r.dueDate,title:text(r.title||x.f.name)});
 }
 return [...by.values()].sort((a,b)=>a.date.localeCompare(b.date));
}
function dateReason(date,today,label){
 const d=daysUntil(date,today);
 if(d===null)return null;
 if(d<0)return {score:label==='Obiettivo'?105:0,reason:label+' · '+date+' (data trascorsa'+(label==='Classroom'?', consegna non verificata':'')+')',days:d};
 const score=d===0?125:d===1?116:d<=3?103:d<=7?74:0;
 return {score,reason:label+' · '+date+(d===0?' (oggi)':d===1?' (domani)':' (tra '+d+' giorni)'),days:d};
}
function rank({courses,projects,schedule,review,phase,now=new Date()}){
 const today=dateKey(now),clock=now.getTime(),school=lessons(schedule,now),items=[],seen=new Set(),covered=new Set(),blocked=[];
 const projectsByUnit=new Map();for(const p of projects)if(p.bankUnit?.id)projectsByUnit.set(p.bankUnit.id,p);
 const activeGroups=new Map();for(const c of courses||[])if(c.courseState!=='ARCHIVED')for(const g of c.groups||[])for(const item of g.items||[])activeGroups.set(item.id,{c,g,item});
 const phaseNames=['Organizzazione','Prima lettura','Comprensione','Memorizzazione','Esposizione'];
 const meaningful=p=>!!(text(p.goal).trim()||p.cornell?.question||p.approved||p.cards?.length);
 function add(x){if(seen.has(x.id))return;seen.add(x.id);items.push(x)}
 for(const p of projects){
  if(!meaningful(p))continue;
  const cap=phase(p),r=p.teachReview,context=activeGroups.get(p.bankUnit?.id),course=context?.c.name||p.subject,scheduled=school.subjects.has(subject(course)),title=p.cornell?.question||p.name;
  if(p.bankUnit?.id)covered.add(p.bankUnit.id);
  const dueCard=(p.cards||[]).map(c=>({c,r:review(c)})).filter(x=>x.r&&Number.isFinite(Date.parse(x.r.due))&&Date.parse(x.r.due)<=clock).sort((a,b)=>Date.parse(a.r.due)-Date.parse(b.r.due))[0];
  const teachDue=r&&Number.isFinite(Date.parse(r.due))&&Date.parse(r.due)<=clock;
  const errors=(p.cards||[]).filter(c=>['Errore','Parziale'].includes(review(c)?.lastGrade||c.grade)).length;
  const priorError=['Errore','Parziale'].includes(r?.lastGrade);
  const goal=!p.goalDone?dateReason(p.goalDeadline,today,'Obiettivo'):null;
  const dueDates=context?deadlines(context.item,context.c.id):[];
  const taskDates=dueDates.map(d=>dateReason(d.date,today,'Classroom')).filter(Boolean);
  const urgent=taskDates.filter(d=>d.days>=0).sort((a,b)=>b.score-a.score)[0];
  const reasons=[];let score=0,kind='project',cardId='',target=Math.max(1,cap),type=phaseNames[target]||'Studio';
  if(cap>=4&&teachDue){score=175;kind='teach';type='Ripasso esposizione';reasons.push('Esposizione in scadenza · '+r.due.slice(0,10));if(priorError)reasons.push('Ultimo esito: '+r.lastGrade)}
  else if(cap>=4&&dueCard){score=170;kind='card';cardId=dueCard.c.id;type='Ripasso mirato';reasons.push('Richiamo in scadenza · '+dueCard.c.label+' · '+dueCard.r.lastGrade)}
  else if(cap>=4&&r&&Date.parse(r.due)>clock){if(!goal?.score&&!urgent?.score)continue;score=30;reasons.push('Ripasso ordinario non ancora in scadenza')}
  else if(cap>=1){score=cap===4?66:cap===3?58:cap===2?50:20;reasons.push(cap===4?'Esposizione da completare':'Percorso '+phaseNames[cap]+' da completare')}
  else {blocked.push({title,course,reason:'Materiale non ancora leggibile'});continue}
  if((errors||priorError)&&!teachDue&&!dueCard&&!(r&&Date.parse(r.due)>clock)){score=Math.max(score,88);reasons.push((errors?errors+' nodi con esito parziale/errore':'Ultima esposizione da consolidare'))}
  if(goal?.score){score=Math.max(score,goal.score);reasons.push(goal.reason)}
  if(urgent?.score){score=Math.max(score,urgent.score);reasons.push(urgent.reason+' · stato consegna non verificato')}
  if(scheduled){score+=12;reasons.push('Materia in orario oggi')}
  add({id:'project:'+p.id,projectId:p.id,kind,cardId,target,type,title,course,reasons,score,deadline:goal?.days??urgent?.days??9999});
 }
 for(const c of courses||[]){
  if(c.courseState==='ARCHIVED')continue;
  for(const g of c.groups||[]){
   const groupItems=g.items||[];if(!groupItems.length)continue;
   const pending=groupItems.filter(i=>!covered.has(i.id)&&!projectsByUnit.has(i.id));
   if(!pending.length)continue;
   // Una proposta per argomento, non una per ogni allegato. Se l'unità generale esiste, proponi il primo sottoargomento non studiato.
   const pool=pending.map(item=>({item,available:item.files.filter(x=>text(x.text).trim()).length,dates:deadlines(item,c.id).map(d=>dateReason(d.date,today,'Classroom')).filter(Boolean)}));
   const candidates=pool.filter(x=>x.available).sort((a,b)=>Math.max(0,...b.dates.map(d=>d.score))-Math.max(0,...a.dates.map(d=>d.score)));
   if(!candidates.length){blocked.push({title:g.title,course:c.name,reason:'Nessun testo leggibile · importazione, OCR o risorsa esterna'});continue}
   const x=candidates[0],urgent=x.dates.filter(d=>d.days>=0).sort((a,b)=>b.score-a.score)[0],isToday=school.subjects.has(subject(c.name));
   let score=25;const reasons=['Argomento non ancora affrontato · '+x.available+'/'+x.item.files.length+' fonti leggibili'];
   if(urgent?.score){score=Math.max(score,urgent.score);reasons.push(urgent.reason+' · stato consegna non verificato')}
   if(isToday){score+=24;reasons.push('Materia in orario oggi')}
   const latest=Math.max(0,...x.item.files.map(f=>Date.parse(f.f.modifiedTime)||0));if(latest&&clock-latest>=0&&clock-latest<7*day){score+=5;reasons.push('Materiale aggiornato negli ultimi 7 giorni')}
   add({id:'bank:'+x.item.id,itemId:x.item.id,kind:'bank',type:'Comprensione',title:x.item.title,course:c.name,reasons,score,deadline:urgent?.days??9999});
  }
 }
 items.sort((a,b)=>b.score-a.score||a.deadline-b.deadline||a.course.localeCompare(b.course,'it')||a.title.localeCompare(b.title,'it')||a.id.localeCompare(b.id));
 return {items,blocked,validSchedule:school.valid,today};
}
function catalog(){try{return JSON.parse(localStorage.getItem('atlante.cloud.catalog.v1')||'{}')}catch{return {}}}
let expanded=false,latest=new Map();
function renderPriority(){
 const host=document.getElementById('ocmePriority');if(!host||!window.atlanteBank||!window.atlanteStudy)return;
 host.hidden=project().step!==0||inverse;if(host.hidden)return;
 const cat=catalog(),courses=window.atlanteBank.groupCatalog(cat,db.projects),result=rank({courses,projects:db.projects,schedule:cat.schedule,review:window.atlanteStudy.reviewState,phase:unlocked});
 latest=new Map(result.items.map(x=>[x.id,x]));
 const list=expanded?result.items:result.items.slice(0,5),first=list[0];
 const row=(x,i)=>'<div class="priority-row"><span class="priority-no">'+(i+1)+'</span><div class="priority-body"><small>'+esc(x.course+' · '+x.type)+'</small><strong>'+esc(x.title)+'</strong><p>'+x.reasons.map(esc).join(' · ')+'</p></div><button type="button" class="'+(i===0?'primary':'')+'" data-priority-id="'+esc(x.id)+'">'+(i===0?'Inizia':'Apri')+'</button></div>';
 const excluded=host.querySelector('details[open]')?'open':'';
 host.innerHTML='<section class="card ocme-method priority-card"><div class="row"><div><div class="eyebrow">'+esc(result.today)+'</div><h2>Studia adesso</h2></div><small>'+result.items.length+' proposte</small></div><p class="note">Scelta automatica in base a ripassi, scadenze documentate, esiti e orario. '+(result.validSchedule?'Orario della settimana disponibile.':'Orario non sincronizzato: priorità calcolate senza orario.')+'</p>'+(first?'<div class="priority-list">'+list.map(row).join('')+'</div>':'<p>Nessun argomento pronto da proporre. Consulta l’agglomerato e collega le fonti.</p>')+(result.items.length>5?'<button type="button" id="priorityExpand">'+(expanded?'Mostra i primi 5':'Mostra tutte le proposte')+'</button>':'')+(result.blocked.length?'<details '+excluded+'><summary>Materiali da completare · '+result.blocked.length+'</summary>'+result.blocked.map(x=>'<div class="agenda-line"><div><b>'+esc(x.title)+'</b><small>'+esc(x.course+' · '+x.reason)+'</small></div></div>').join('')+'</details>':'')+'<p class="note">Regole di priorità locali, non giudizi del professore. Una scadenza Classroom indica una data pubblicata, non conferma un’interrogazione o una mancata consegna. L’elenco completo resta nell’Organizzazione.</p></section>';
 window.atlanteMobile?.render();
}
function start(x){
 if(!x)return notify('Aggiorna le priorità.');
 if(x.kind==='bank'){window.atlanteBank.select(x.itemId);return}
 const p=db.projects.find(q=>q.id===x.projectId);if(!p)return notify('Progetto non disponibile.');
 if(x.kind==='teach'){window.atlanteBank.openTeachReview(p.id);return}
 if(x.kind==='card'){const c=p.cards.find(c=>c.id===x.cardId);if(!c||unlocked(p)<4)return notify('Completa prima la memorizzazione.');if(p.quiz?.answer&&!p.quiz.revealed&&p.quiz.card!==c.id&&!confirm('Lasciare la risposta in corso?'))return;db.current=p.id;inverse=false;stopSpeech();p.step=4;p.filter='In scadenza';if(p.quiz?.card!==c.id||p.quiz.revealed)p.quiz={card:c.id,answer:'',revealed:false};render();return}
 stopSpeech();inverse=false;db.current=p.id;p.step=Math.min(x.target,unlocked(p));render();
}
document.addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;if(b.id==='priorityExpand'){expanded=!expanded;renderPriority()}else if(b.dataset.priorityId)start(latest.get(b.dataset.priorityId))});
window.atlantePriority={rank,lessons,deadlines,daysUntil,render:renderPriority,first:()=>latest.values().next().value,startFirst:()=>start(latest.values().next().value)};
if(document.getElementById('ocmePriority'))renderPriority();
})();
