/* ATLANTE 38 — mobile interface adapter. The OCME model, gates and storage stay unchanged. */
(()=>{
'use strict';
const by=id=>document.getElementById(id);
const query='(max-width: 760px), (max-width: 1000px) and (pointer: coarse)';
const media=window.matchMedia(query);
const dateKey=d=>new Intl.DateTimeFormat('sv-SE',{year:'numeric',month:'2-digit',day:'2-digit',timeZone:'Europe/Rome'}).format(d);
const phaseTab=step=>step===0?'home':step===1?'org':step===2?'c':step===3?'m':'e';
const icons={
 home:'<path d="M3 10.5 12 3l9 7.5V21h-6v-7H9v7H3z"/>',
 org:'<path d="M3 7h7l2 2h9v12H3zM3 7V4h7l2 3h7"/>',
 c:'<path d="M4 19V5c3-1 6-1 8 1 2-2 5-2 8-1v14c-3-1-6-1-8 1-2-2-5-2-8-1zm8-13v14"/>',
 m:'<path d="M12 3v18M3 12h18M5.6 5.6l12.8 12.8M18.4 5.6 5.6 18.4"/><circle cx="12" cy="12" r="5"/>',
 e:'<path d="M3 4h18v13H9l-5 4v-4H3zM7 9h10M7 13h7"/>',
 clock:'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
 progress:'<path d="M4 20V12h4v8zm6 0V7h4v13zm6 0V3h4v17z"/>',
 play:'<path d="m8 5 12 7-12 7z"/>',
 arrow:'<path d="m9 6 6 6-6 6"/>',
 focus:'<path d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5"/>'
};
const icon=n=>'<svg width="23" height="23" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+icons[n]+'</svg>';
let view='home',panel='',menu=false,focus=false,initialized=false,folds=new Map(),homeStamp='',lastPhase=-1;
function catalog(){try{return JSON.parse(localStorage.getItem('atlante.cloud.catalog.v1')||'{}')}catch{return {}}}
function getDaily(){const date=dateKey(new Date()),d=db.atlasDaily;if(d?.date===date&&Number.isFinite(d.minutes)&&d.minutes>0)return d.minutes;return ''}
function dailyPlan(){const t=db.ocmeTime,n=Number(t?.minutes),d=Number(t?.days);return n>0&&d>0?Math.round(n/d):null}
function stats(projects,cap,review,now=Date.now()){
 const eligible=projects.filter(p=>p.bankUnit||p.cornell?.question||p.approved||p.cards?.length);
 const totals={units:eligible.length,c:0,m:0,e:0,due:0,correct:0,assessed:0};
 for(const p of eligible){const max=cap(p);if(p.approved)totals.c++;if(max>=4)totals.m++;if(p.teachReview?.lastGrade==='Corretto')totals.e++;
  if(max>=4&&p.teachReview&&Date.parse(p.teachReview.due)<=now)totals.due++;
  for(const c of p.cards||[]){const r=review(c);if(r?.lastGrade||c.grade){totals.assessed++;if((r?.lastGrade||c.grade)==='Corretto')totals.correct++}if(max>=4&&(!r||Date.parse(r.due)<=now))totals.due++}
 }return totals
}
function scheduleSlots(s,now=new Date()){const today=dateKey(now),wd=new Intl.DateTimeFormat('it-IT',{weekday:'long',timeZone:'Europe/Rome'}).format(now);if(!s?.weekStart||!s?.weekEnd||today<s.weekStart||today>s.weekEnd)return null;return (s.slots||[]).filter(r=>String(r[0]).toLocaleLowerCase('it').startsWith(wd.toLocaleLowerCase('it')))}
function resumeInfo(){const r=db.atlasResume,p=r&&db.projects.find(p=>p.id===r.id);return p&&r.phase>=1&&unlocked(p)>=r.phase?{p,phase:r.phase}:null}
function remember(p){if(p.step>0&&(!db.atlasResume||db.atlasResume.id!==p.id||db.atlasResume.phase!==p.step)){db.atlasResume={id:p.id,phase:p.step};save()}}
function showHome(){
 const host=by('mobileHome');if(!host||!media.matches||project().step!==0||view!=='home')return;
 const first=window.atlantePriority?.first?.(),s=stats(db.projects,unlocked,window.atlanteStudy?.reviewState||(()=>null)),slots=scheduleSlots(catalog().schedule),names=slots?[...new Set(slots.map(r=>r[3]))]:[];
 const daily=getDaily(),planned=dailyPlan(),r=resumeInfo(),today=new Intl.DateTimeFormat('it-IT',{weekday:'long',day:'numeric',month:'long',timeZone:'Europe/Rome'}).format(new Date());
 // Don't replace a control while the user is editing it during an asynchronous cloud refresh.
 if(host.contains(document.activeElement)&&document.activeElement?.id==='atlasDailyMinutes')return;
 const stamp=JSON.stringify([first,s,names,slots===null,daily,planned,r?.p.id,r?.phase,today,panel]);if(stamp===homeStamp&&host.innerHTML)return;homeStamp=stamp;
 const progress=(label,n,cl)=>'<div class="atlas-meter"><div><span>'+label+'</span><b>'+n+'/'+s.units+'</b></div><progress class="'+cl+'" max="'+Math.max(1,s.units)+'" value="'+n+'"></progress></div>';
 host.innerHTML='<div class="atlas-welcome"><div class="atlas-date">'+esc(today)+'</div><h1>Il tuo studio.<br>Il tuo percorso.</h1><p>Un argomento alla volta, dalla comprensione all’esposizione.</p></div>'+
 '<section class="atlas-hero"><div class="atlas-hero-top"><span class="atlas-overline">STUDIA ADESSO</span>'+icon('play')+'</div>'+
 (first?'<small>'+esc(first.course+' · '+first.type)+'</small><h2>'+esc(first.title)+'</h2><p>'+esc(first.reasons.join(' · '))+'</p><button class="atlas-start primary" type="button" data-mobile-action="start">'+icon('play')+' Inizia ora</button>':'<h2>Prepara il tuo prossimo argomento</h2><p>Nessun argomento pronto da suggerire. Consulta le fonti e collega Classroom.</p><button class="atlas-start primary" type="button" data-mobile-tab="org">Organizza i materiali '+icon('arrow')+'</button>')+
 '<div class="atlas-budget"><label for="atlasDailyMinutes">Tempo disponibile oggi · minuti</label><input id="atlasDailyMinutes" type="number" min="1" max="1440" inputmode="numeric" placeholder="'+(planned?'Pianificati: '+planned:'Imposta minuti')+'" value="'+esc(daily)+'"><small>'+(daily?'Disponibilità indicata da te':planned?'Budget medio della griglia, non tempo libero verificato':'Tempo non ancora impostato')+'</small></div></section>'+
 (r?'<button class="atlas-resume" type="button" data-mobile-action="resume"><span>'+icon(phaseTab(r.phase)==='org'?'org':phaseTab(r.phase))+'</span><span><b>Riprendi l’ultima sessione</b><small>'+esc(r.p.name)+'</small></span>'+icon('arrow')+'</button>':'')+
 '<div class="atlas-home-grid"><button class="atlas-tile atlas-review" type="button" data-mobile-panel="agenda"><span>'+icon('clock')+' RIPASSI</span><strong>'+s.due+'</strong><small>richiami pronti e in scadenza</small><span class="atlas-tile-action">Apri agenda '+icon('arrow')+'</span></button>'+
 '<button class="atlas-tile atlas-subjects" type="button" data-mobile-panel="agenda"><span>'+icon('org')+' MATERIE DI OGGI</span><strong>'+esc(slots===null?'Orario da aggiornare':names.length?names.join(' · '):'Nessuna lezione')+'</strong><small>'+esc(slots===null?'Sincronizza Classroom':slots.length+' lezioni in orario')+'</small><span class="atlas-tile-action">Vedi materie '+icon('arrow')+'</span></button></div>'+
 '<section class="atlas-progress card"><div class="row"><h2>'+icon('progress')+' I tuoi progressi</h2><button type="button" data-mobile-panel="progress">Dettaglio</button></div>'+progress('Comprensione approvata',s.c,'atlas-c')+progress('Memorizzazione verificata',s.m,'atlas-m')+progress('Esposizione · ultimo esito corretto',s.e,'atlas-e')+'<p class="note">'+s.units+' unità avviate · '+s.correct+'/'+s.assessed+' nodi con esito corretto. Progressi registrati, non voti scolastici.</p></section>'+
 '<div class="atlas-home-links"><button type="button" data-mobile-panel="priorities">Tutte le priorità '+icon('arrow')+'</button><button type="button" data-mobile-tab="org">Tutte le materie '+icon('arrow')+'</button></div>';
}
function wrapCard(id,key,title){const el=by(id),card=el?.closest('.card');if(!card||card.querySelector(':scope > details[data-mobile-fold]'))return;const detail=document.createElement('details');detail.dataset.mobileFold=key;detail.className='atlas-fold';const summary=document.createElement('summary');summary.textContent=title;detail.append(summary);const h=card.firstElementChild;if(h?.tagName==='H2')h.classList.add('atlas-fold-heading');const children=[...card.childNodes];for(const child of children)detail.append(child);card.append(detail)}
function syncFolds(p){
 if(p.step!==2)return;wrapCard('pythonC','analysis','Analisi delle parole e del fenomeno');wrapCard('schema','cascade','Schema a cascata');
 for(const d of document.querySelectorAll('#work details[data-mobile-fold]')){const k=p.id+':'+d.dataset.mobileFold;const initial=['question','answer','verify'].includes(d.dataset.mobileFold);if(!d.dataset.atlasApplied){d.open=folds.has(k)?folds.get(k):initial;d.dataset.atlasApplied='1';d.addEventListener('toggle',()=>{if(media.matches&&project().id===p.id)folds.set(k,d.open)})}}
}
function updateNav(){if(!media.matches)return;const p=project(),max=unlocked(p);const active=p.step===0?view:phaseTab(p.step);for(const b of by('mobileNav').querySelectorAll('button[data-mobile-tab]')){const t=b.dataset.mobileTab,n={c:2,m:3,e:4}[t];b.setAttribute('aria-current',t===active?'page':'false');b.setAttribute('aria-disabled',String(n!==undefined&&n>max));}}
function renderMobile(){
 const on=media.matches;document.body.classList.toggle('atlas-mobile',on);if(!on){document.body.removeAttribute('data-atlas-view');document.body.removeAttribute('data-atlas-panel');document.body.classList.remove('atlas-focus');return}
 const p=project();if(p.step>0){remember(p);view='home';if(p.step!==lastPhase)panel=''}
 const active=p.step===0?view:phaseTab(p.step);
 if(p.step!==lastPhase){menu=false;by('mobileMenu').setAttribute('aria-expanded','false');document.body.classList.remove('atlas-menu');lastPhase=p.step;}
 document.body.dataset.atlasView=active;document.body.dataset.atlasPanel=panel;document.body.classList.toggle('atlas-focus',focus&&p.step>0);
 updateNav();showHome();syncFolds(p);
 const tools=by('mobileStudyTools');tools.hidden=p.step===0||p.step===4||inverse;
 if(!tools.hidden){tools.innerHTML=(p.step!==1?'<button type="button" data-mobile-action="reading">Prima lettura · Fonti</button>':'')+(p.step===1&&unlocked(p)>=2?'<button type="button" data-mobile-tab="c">Apri Cornell</button>':'')+(p.step===2?'<button type="button" data-mobile-action="unitplan">Pianifica unità</button>':'')+(p.step===3?'<button type="button" data-mobile-action="images">Apri immagini</button>':'');}
 if(p.step===2){const plan=by('ocmeOrganization');if(plan&&!plan.hidden)plan.classList.toggle('atlas-plan-open',panel==='unitplan');}

 const fab=by('mobileFab'),cascade=by('mobileCascade');
 fab.hidden=!(p.step===0&&!!window.atlantePriority?.first?.());cascade.hidden=p.step!==2||inverse;
 by('mobileFocus').hidden=p.step===0;by('mobileFocus').setAttribute('aria-pressed',String(focus));by('mobileFocus').textContent=focus?'Esci dal focus':'Focus';
}
function navigate(t){
 if(t==='home'||t==='org'){if(project().step>0)remember(project());view=t;panel='';if(project().step!==0)go(0);else renderMobile();window.scrollTo(0,0);return}
 const i={c:2,m:3,e:4}[t];if(i===undefined)return;const max=unlocked(project());
 if(i>max){notify(i===2?'Seleziona prima una risposta dall’Organizzazione.':i===3?'Completa Cornell e lo schema a cascata.':'Completa PHOENIX e le verifiche di Cicerone.');if(i===2&&max<2)navigate('org');return}
 go(i)
}
function jumpPanel(k){if(project().step!==0||view!=='home')navigate('home');panel=k;renderMobile();const id={agenda:'studyAgenda',progress:'homeStats',priorities:'ocmePriority'}[k];const el=by(id);if(k==='agenda'){const d=el?.querySelector('[data-agenda-detail="due"]');if(d)d.open=true}el?.scrollIntoView({block:'start',behavior:'smooth'})}
function showCascade(){const field=by('schema');if(!field)return notify('Schema non disponibile.');if(!save())return notify('Archivio non salvato. Esporta il backup.');const finish=()=>{const d=field.closest('details');if(d){d.open=true;d.querySelector('summary')?.focus({preventScroll:true})}field.closest('.card')?.scrollIntoView({block:'start',behavior:'smooth'});notify('Cornell salvato. Completa ora la cascata.')};Promise.resolve(window.atlanteProjectStore?.flush()).then(finish).catch(()=>notify('Salvataggio non riuscito. Esporta il backup.'))}
document.addEventListener('click',e=>{const b=e.target.closest('button');if(!b||!media.matches)return;
 if(b.dataset.mobileTab){navigate(b.dataset.mobileTab);return}if(b.dataset.mobilePanel){jumpPanel(b.dataset.mobilePanel);return}
 const a=b.dataset.mobileAction;if(a==='start'){window.atlantePriority?.startFirst();if(project().step>0)window.scrollTo(0,0);return}
 if(a==='resume'){const r=resumeInfo();if(!r)return;db.current=r.p.id;go(r.phase);return}
 if(a==='cascade'){showCascade();return}
 if(a==='reading'){go(1);return}
 if(a==='images'){if(by('visualPanel').hidden)by('visualToggle').click();return}
 if(a==='unitplan'){panel=panel==='unitplan'?'':'unitplan';renderMobile();if(panel)by('ocmeOrganization')?.scrollIntoView({block:'start',behavior:'smooth'});return}
 if(b.id==='mobileMenu'){menu=!menu;document.body.classList.toggle('atlas-menu',menu);b.setAttribute('aria-expanded',String(menu));return}
 if(b.id==='mobileFocus'){focus=!focus;renderMobile();return}
 if(menu&&b.closest('header .tools')){menu=false;document.body.classList.remove('atlas-menu');by('mobileMenu').setAttribute('aria-expanded','false')}
});
document.addEventListener('input',e=>{if(e.target.id!=='atlasDailyMinutes')return;const v=Number(e.target.value);if(Number.isInteger(v)&&v>=1&&v<=1440){db.atlasDaily={date:dateKey(new Date()),minutes:v};save()}else if(e.target.value===''){delete db.atlasDaily;save()}});
document.addEventListener('change',e=>{if(e.target.id==='atlasDailyMinutes'){const v=Number(e.target.value);if(e.target.value&&(!Number.isInteger(v)||v<1||v>1440)){e.target.value=getDaily();notify('Inserisci da 1 a 1440 minuti.')}homeStamp='';showHome()}});
document.addEventListener('focusin',e=>{if(media.matches&&e.target.matches('textarea,input:not([type=checkbox]):not([type=radio]):not([type=button])'))document.body.classList.add('atlas-editing')});
document.addEventListener('focusout',()=>requestAnimationFrame(()=>{if(!document.activeElement?.matches('textarea,input:not([type=checkbox]):not([type=radio]):not([type=button])'))document.body.classList.remove('atlas-editing')}));
media.addEventListener('change',()=>{homeStamp='';renderMobile()});
window.atlanteMobile={render:renderMobile,nav:updateNav,home:showHome,stats,scheduleSlots,phaseTab};
if(by('mobileNav')){if(media.matches&&project().step>0){remember(project());go(0)}renderMobile()}
})();
