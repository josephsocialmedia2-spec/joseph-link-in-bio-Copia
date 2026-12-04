/* ATLANTE 39 — a single compact OCME workspace on phones. */
(()=>{
'use strict';
const by=id=>document.getElementById(id);
const media=window.matchMedia('(max-width: 760px), (max-width: 1000px) and (pointer: coarse)');
const dateKey=d=>new Intl.DateTimeFormat('sv-SE',{year:'numeric',month:'2-digit',day:'2-digit',timeZone:'Europe/Rome'}).format(d);
const phaseTab=step=>step===0?'home':step===1?'org':step===2?'c':step===3?'m':'e';
const icons={org:'<path d="M3 7h7l2 2h9v12H3zM3 7V4h7l2 3h7"/>',c:'<path d="M4 19V5c3-1 6-1 8 1 2-2 5-2 8-1v14c-3-1-6-1-8 1-2-2-5-2-8-1zm8-13v14"/>',m:'<path d="M12 3v18M3 12h18M5.6 5.6l12.8 12.8M18.4 5.6 5.6 18.4"/><circle cx="12" cy="12" r="5"/>',e:'<path d="M3 4h18v13H9l-5 4v-4H3zM7 9h10M7 13h7"/>',cascade:'<path d="M5 4v15m0-12h11M5 13h11M5 19h11"/>',palace:'<path d="M3 10 12 3l9 7v11H3zM9 21v-7h6v7"/>',arrow:'<path d="m9 6 6 6-6 6"/>',lock:'<rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/>'};
const icon=n=>'<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+icons[n]+'</svg>';
let view='',menu=false,panel='',folds=new Map(),courseId='',itemId='',stamp='',lastPhase=-1,lastProject='',courses=[],selection=null;
function catalog(){try{return JSON.parse(localStorage.getItem('atlante.cloud.catalog.v1')||'{}')}catch{return {}}}
function stats(projects,cap,review,now=Date.now()){const eligible=projects.filter(p=>p.bankUnit||p.cornell?.question||p.approved||p.cards?.length),totals={units:eligible.length,c:0,m:0,e:0,due:0,correct:0,assessed:0};for(const p of eligible){const max=cap(p);if(p.approved)totals.c++;if(max>=4)totals.m++;if(p.teachReview?.lastGrade==='Corretto')totals.e++;if(max>=4&&p.teachReview&&Date.parse(p.teachReview.due)<=now)totals.due++;for(const c of p.cards||[]){const r=review(c);if(r?.lastGrade||c.grade){totals.assessed++;if((r?.lastGrade||c.grade)==='Corretto')totals.correct++}if(max>=4&&(!r||Date.parse(r.due)<=now))totals.due++}}return totals}
function scheduleSlots(s,now=new Date()){const today=dateKey(now),wd=new Intl.DateTimeFormat('it-IT',{weekday:'long',timeZone:'Europe/Rome'}).format(now);if(!s?.weekStart||!s?.weekEnd||today<s.weekStart||today>s.weekEnd)return null;return (s.slots||[]).filter(r=>String(r[0]).toLocaleLowerCase('it').startsWith(wd.toLocaleLowerCase('it')))}
function entries(c){return (c?.groups||[]).flatMap(g=>g.items.map((item,i)=>({c,g,item,overview:i===0})))}
function fromProject(p){if(!p)return null;const xs=courses.flatMap(entries);return xs.find(x=>p.bankUnit?.id===x.item.id)||xs.find(x=>x.overview&&x.item.files.some(f=>f.f.localProject===p.id||f.p?.id===p.id))||null}
function matching(x){if(!x)return null;const existing=db.projects.filter(p=>p.bankUnit?.id===x.item.id);if(existing.length)return existing.at(-1);const local=x.item.files.length===1&&x.item.files[0].f.localProject;return local?db.projects.find(p=>p.id===local):null}
function refreshSelection(p){
 courses=window.atlanteBank?.groupCatalog(catalog(),db.projects)||[];
 if(p.step>0&&(lastProject!==p.id||lastPhase===0||!selection)){const match=fromProject(p);if(match){courseId=match.c.id;itemId=match.item.id}}
 let c=courses.find(c=>c.id===courseId);
 if(!c){const rec=window.atlantePriority?.first?.();const x=courses.flatMap(entries).find(x=>x.item.id===rec?.itemId)||fromProject(db.projects.find(p=>p.id===rec?.projectId))||fromProject(p);c=x?.c||courses.find(c=>c.courseState!=='ARCHIVED'&&c.groups.length)||courses[0];courseId=c?.id||'';itemId=x?.item.id||''}
 const items=entries(c);selection=items.find(x=>x.item.id===itemId)||items[0]||null;itemId=selection?.item.id||'';
}
function option(v,t,sel){return '<option value="'+esc(v)+'" '+(v===sel?'selected':'')+'>'+esc(t)+'</option>'}
function renderDesk(){
 const host=by('mobileHome'),p=project();if(!host||!media.matches)return;
 refreshSelection(p);const c=courses.find(c=>c.id===courseId),x=selection,active=p.step>0?p:matching(x),cap=active?unlocked(active):0,readable=x?.item.files.some(f=>f.text.trim()),max=active?cap:readable?2:0;
 const stage=p.step===0?(view==='org'?'org':''):phaseTab(p.step);
 const status=active?.teachReview?.lastGrade==='Corretto'?'Esposizione verificata':max>=4?'Memorizzazione verificata':max>=3?'Comprensione approvata':active?'In studio':readable?'Da iniziare':x?'Materiale da acquisire':'';
 const nextStamp=JSON.stringify([courses.map(c=>[c.id,c.name,c.groups.map(g=>[g.title,g.items.map(i=>[i.id,i.title])])]),courseId,itemId,status,max,stage,view,panel,p.id,p.step]);
 if(nextStamp===stamp&&host.innerHTML)return;stamp=nextStamp;
 const tile=(key,label,subtitle,locked=false)=>'<button type="button" class="ocme-square square-'+key+'" data-simple-phase="'+key+'" aria-current="'+(stage===key?'step':'false')+'" aria-disabled="'+locked+'"><span class="square-icon">'+icon(key)+'</span><span class="square-letter">'+key.toUpperCase().replace('ORG','O')+'</span><strong>'+label+'</strong><small>'+subtitle+'</small></button>';
 const shortcut=(key,label,desc,locked)=>'<button type="button" class="ocme-shortcut shortcut-'+key+'" data-simple-tool="'+key+'" aria-disabled="'+locked+'"><span class="shortcut-icon">'+icon(key)+'</span><span><b>'+label+'</b><small>'+desc+'</small></span>'+icon(locked?'lock':'arrow')+'</button>';
 host.innerHTML='<section class="simple-selector"><label for="simpleCourse">Materia</label><select id="simpleCourse" '+(!courses.length?'disabled':'')+'>'+(!courses.length?'<option>Nessuna materia disponibile</option>':courses.map(c=>option(c.id,c.name+(c.courseState==='ARCHIVED'?' · archivio':''),courseId)).join(''))+'</select><label for="simpleTopic">Argomento</label><select id="simpleTopic" '+(!x?'disabled':'')+'>'+(!x?'<option>Seleziona una materia con materiali</option>':c.groups.map(g=>'<optgroup label="'+esc(g.title)+'">'+g.items.map((i,j)=>option(i.id,j===0?g.title:i.title,itemId)).join('')+'</optgroup>').join(''))+'</select>'+(status?'<small class="simple-status">'+esc(status)+'</small>':'')+'</section>'+
 '<div class="ocme-square-grid" aria-label="Le quattro fasi OCME">'+tile('org','Organizzazione','Materiali e tempo')+tile('c','Comprensione','Capire',max<2)+tile('m','Memorizzazione','Ricordare',max<3)+tile('e','Esposizione','Spiegare',max<4)+'</div>'+
 '<div class="ocme-shortcuts" aria-label="Strumenti in sequenza">'+shortcut('c','1. Cornell','Domande e risposta da 100',max<2)+shortcut('cascade','2. Cascata','Schema e parole chiave',max<2)+shortcut('palace','3. Palazzo della memoria','Immagini, scene e loci',max<3)+'</div>';
}
/* v40: button navigation, preserving the existing OCME phase gates. */
let flowFilter='',flowSort='original';
function flowButtons(){
 const host=by('mobileHome'),course=by('simpleCourse'),topic=by('simpleTopic');
 if(!host||!course||!topic||host.querySelector('.atlas-flow-picker'))return;
 const root=document.createElement('section');root.className='atlas-flow-picker';
 const style=document.createElement('style');style.textContent='.atlas-flow-picker{display:grid;gap:10px;margin:12px 0}.atlas-flow-picker button{min-height:44px;text-align:left;white-space:normal}.atlas-flow-picker button[aria-pressed=true]{outline:2px solid #60a5fa}.atlas-flow-list{display:grid;gap:6px;max-height:45vh;overflow:auto}.atlas-flow-picker input,.atlas-flow-picker select{width:100%;min-height:44px}.atlas-mobile #mobileHome .ocme-square-grid{display:grid;grid-template-columns:1fr;gap:18px}.atlas-mobile #mobileHome .ocme-square{position:relative;min-height:76px}.atlas-mobile #mobileHome .ocme-square:not(:last-child):after{content:"↓";position:absolute;bottom:-19px;left:50%;font-size:16px;line-height:18px}';root.append(style);
 const label=document.createElement('strong');label.textContent='01 · Materia';root.append(label);
 const make=(select,options)=>{const list=document.createElement('div');list.className='atlas-flow-list';for(const o of options){if(!o.value||o.disabled)continue;const b=document.createElement('button');b.type='button';b.textContent=o.textContent;b.setAttribute('aria-pressed',String(o.value===select.value));b.addEventListener('click',()=>{select.value=o.value;select.dispatchEvent(new Event('change',{bubbles:true}))});list.append(b)}return list};
 root.append(make(course,[...course.options]));
 const arrow=document.createElement('strong');arrow.textContent='↓ 02 · Argomento';root.append(arrow);
 const filter=document.createElement('input');filter.type='search';filter.placeholder='Filtra argomenti';filter.value=flowFilter;filter.setAttribute('aria-label','Filtra argomenti');root.append(filter);
 const sort=document.createElement('select');sort.setAttribute('aria-label','Ordine argomenti');for(const [v,t] of [['original','Ordine originale delle fonti'],['az','Alfabetico A–Z']]){const o=document.createElement('option');o.value=v;o.textContent=t;sort.append(o)}sort.value=flowSort;root.append(sort);
 const slot=document.createElement('div');root.append(slot);
 const refresh=()=>{flowFilter=filter.value;flowSort=sort.value;let opts=[...topic.options].filter(o=>o.textContent.toLocaleLowerCase('it').includes(flowFilter.toLocaleLowerCase('it')));if(flowSort==='az')opts.sort((a,b)=>a.textContent.localeCompare(b.textContent,'it'));slot.replaceChildren(make(topic,opts));if(!slot.querySelector('button'))slot.textContent='Nessun argomento corrispondente.'};filter.addEventListener('input',refresh);sort.addEventListener('change',refresh);refresh();
 const end=document.createElement('strong');end.textContent='↓ 03 · Percorso OCME';root.append(end);host.querySelector('.simple-selector').after(root);
}
function wrapCard(id,key,title){const el=by(id),card=el?.closest('.card');if(!card||card.querySelector(':scope > details[data-mobile-fold]'))return;const detail=document.createElement('details');detail.dataset.mobileFold=key;detail.className='atlas-fold';const summary=document.createElement('summary');summary.textContent=title;detail.append(summary);const h=card.firstElementChild;if(h?.tagName==='H2')h.classList.add('atlas-fold-heading');for(const child of [...card.childNodes])detail.append(child);card.append(detail)}
function syncFolds(p){if(p.step!==2)return;wrapCard('pythonC','analysis','Analisi delle parole e del fenomeno');wrapCard('schema','cascade','Schema a cascata');for(const d of document.querySelectorAll('#work details[data-mobile-fold]')){const k=p.id+':'+d.dataset.mobileFold;if(!d.dataset.atlasApplied){d.open=folds.has(k)?folds.get(k):['question','answer','verify'].includes(d.dataset.mobileFold);d.dataset.atlasApplied='1';d.addEventListener('toggle',()=>{if(media.matches&&project().id===p.id)folds.set(k,d.open)})}}}
function renderMobile(){
 const on=media.matches;document.body.classList.toggle('atlas-mobile',on);document.body.classList.toggle('atlas-simple',on);
 if(!on){document.body.removeAttribute('data-atlas-view');document.body.removeAttribute('data-atlas-panel');return}
 const p=project(),changed=p.step!==lastPhase||p.id!==lastProject;
 if(changed&&p.step>0){panel='';view='';menu=false;document.body.classList.remove('atlas-menu');by('mobileMenu').setAttribute('aria-expanded','false')}
 document.body.dataset.atlasView=p.step===0?(view==='org'?'org':'home'):phaseTab(p.step);document.body.dataset.atlasPanel=panel;document.body.classList.toggle('atlas-blind',!!inverse);
 renderDesk();flowButtons();syncFolds(p);lastPhase=p.step;lastProject=p.id;
 by('mobileFab').hidden=true;by('mobileCascade').hidden=true;by('mobileFocus').hidden=true;
 const tools=by('mobileStudyTools');tools.hidden=p.step===0||p.step===4||inverse;
 if(!tools.hidden){tools.innerHTML=(p.step!==1?'<button type="button" data-simple-action="reading">Fonti originali</button>':'')+(p.step===1&&unlocked(p)>=2?'<button type="button" data-simple-phase="c">Apri Cornell</button>':'')+(p.step===2?'<button type="button" data-simple-action="unitplan">Tempo di studio</button>':'')+(p.step===3?'<button type="button" data-simple-action="images">Immagini</button>':'')}
 const plan=by('ocmeOrganization');if(plan)plan.classList.toggle('atlas-plan-open',p.step===2&&panel==='unitplan');
}
function jump(id){by(id)?.scrollIntoView({block:'start',behavior:'smooth'})}
function closeMenu(){menu=false;document.body.classList.remove('atlas-menu');by('mobileMenu').setAttribute('aria-expanded','false')}
function home(nextView='',nextPanel=''){view=nextView;panel=nextPanel;if(project().step!==0)go(0);else renderMobile()}
function openOrg(){home('org','org');const x=selection;if(x){const c=[...document.querySelectorAll('#ocmeBank details[data-bank-course]')].find(d=>d.dataset.bankCourse===x.c.id);const t=[...document.querySelectorAll('#ocmeBank details[data-bank-topic]')].find(d=>d.dataset.bankTopic===x.g.id);if(c)c.open=true;if(t)t.open=true;}jump('ocmeOrganization')}
function activeForPhase(n){const p=project();if(p.step>0)return p;const existing=matching(selection);if(existing)return existing;if(n===2&&selection?.item.files.some(x=>x.text.trim())){window.atlanteBank.select(selection.item.id);return project().bankUnit?.id===selection.item.id?project():null}return null}
function enter(n,target=''){
 const p=activeForPhase(n);if(!p){notify(!selection?'Seleziona prima materia e argomento.':n===2?'Il materiale non è ancora leggibile. Apri Organizzazione.':n===3?'Completa prima Cornell e cascata.':'Completa prima PHOENIX.');return}
 if(unlocked(p)<n){notify(n===2?'Acquisisci prima il testo.':n===3?'Completa Cornell e cascata.':'Completa PHOENIX e le verifiche di Cicerone.');return}
 if(project().id!==p.id)db.current=p.id;go(n);
 if(target==='cascade'){const field=by('schema');const d=field?.closest('details');if(d)d.open=true;field?.closest('.card')?.scrollIntoView({block:'start',behavior:'smooth'})}
 else if(target==='palace'){const btn=document.querySelector('#work .m-gears [data-m-index="4"]');if(btn&&!btn.disabled){btn.click();const title=[...document.querySelectorAll('#work h2')].find(e=>e.textContent.includes('Architettura spaziale'));title?.scrollIntoView({block:'start',behavior:'smooth'})}else{notify('Completa prima parole chiave, immagini e scene.');jump('work')}}
 else if(target==='c')document.querySelector('.cornell-card')?.scrollIntoView({block:'start',behavior:'smooth'});
 else jump('work')
}
function extra(k){home(k==='org'?'org':'',k);if(k==='agenda'){const d=by('studyAgenda')?.querySelector('[data-agenda-detail="due"]');if(d)d.open=true}jump({agenda:'studyAgenda',progress:'homeStats',priorities:'ocmePriority',sources:'work',org:'ocmeOrganization'}[k])}
document.addEventListener('change',e=>{if(!media.matches)return;const t=e.target;if(t.id==='simpleCourse'||t.id==='simpleTopic'){if(t.id==='simpleCourse'){courseId=t.value;itemId=''}else itemId=t.value;stamp='';home();renderMobile();window.scrollTo(0,0)}});
document.addEventListener('click',e=>{const b=e.target.closest('button');if(!b||!media.matches)return;
 if(b.id==='mobileMenu'){menu=!menu;document.body.classList.toggle('atlas-menu',menu);b.setAttribute('aria-expanded',String(menu));return}
 if(b.dataset.simplePhase){closeMenu();const k=b.dataset.simplePhase;if(k==='org')openOrg();else enter({c:2,m:3,e:4}[k]);return}
 if(b.dataset.simpleTool){const k=b.dataset.simpleTool;enter(k==='palace'?3:2,k);return}
 if(b.dataset.simplePanel){closeMenu();extra(b.dataset.simplePanel);return}
 if(b.dataset.simpleAction){const a=b.dataset.simpleAction;if(a==='reading')go(1);if(a==='images'&&by('visualPanel').hidden)by('visualToggle').click();if(a==='unitplan'){panel=panel==='unitplan'?'':'unitplan';renderMobile();if(panel)jump('ocmeOrganization')}return}
 if(menu&&b.closest('header .tools'))closeMenu();
});
media.addEventListener('change',()=>{stamp='';renderMobile()});
window.atlanteMobile={render:renderMobile,nav:()=>{if(media.matches&&by('mobileHome'))renderDesk();flowButtons()},home:()=>{renderDesk();flowButtons()},stats,scheduleSlots,phaseTab};
if(by('mobileHome')){if(media.matches&&project().step>0)go(0);renderMobile()}
})();
