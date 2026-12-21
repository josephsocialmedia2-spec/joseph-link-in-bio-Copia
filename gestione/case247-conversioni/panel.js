(function(){
 'use strict';
 const C=window.CASE247Conversion,host=document.querySelector('[data-case247-conversioni]');
 if(!C||!host)return;
 const qa=new URLSearchParams(location.search).get('case247qa')==='1';
 const store=C.journal(window,{qa}),view=host.dataset.case247Conversioni;
 host.className='case247-conv';
 const node=(tag,text,cls)=>{const e=document.createElement(tag);if(text!==undefined)e.textContent=text;if(cls)e.className=cls;return e};
 const add=(parent,...nodes)=>{parent.append(...nodes);return parent};
 const el=(tag,attrs={})=>{const e=node(tag);for(const [k,v] of Object.entries(attrs)){if(k==='text')e.textContent=v;else e.setAttribute(k,v)}return e};
 const label=(title,input)=>add(node('label',title),input);
 const field=(name,type='text',extra={})=>el('input',{name,type,...extra});
 const select=(name)=>el('select',{name});
 function choices(e,list,placeholder){const previous=e.value;e.replaceChildren(...(placeholder?[el('option',{value:'',text:placeholder})]:[]),...list.map(x=>el('option',{value:Array.isArray(x)?x[0]:x,text:Array.isArray(x)?x[1]:x})));if([...e.options].some(o=>o.value===previous))e.value=previous;}
 function form(title){const f=el('form');f.className='cv-row';const box=node('div',undefined,'cv-box');box.append(node('h3',title),f);return {box,f}}
 const status=el('p',{'role':'status','aria-live':'polite'});status.className='cv-note';
 const report=node('div'),metricsBox=node('div',undefined,'cv-grid'),funnel=node('div',undefined,'cv-funnel'),listing=node('div',undefined,'cv-list');
 const day=field('filterDate','date'),zone=select('filterZone');choices(zone,['Tutte',...C.ZONES]);
 const filters=add(node('div',undefined,'cv-row'),label('Giornata dei Reel',day),label('Territorio',zone));
 const nav=node('div',undefined,'cv-row'),base=new URL('../',document.currentScript.src),q=qa?'?case247qa=1':'';
 for(const [name,path] of [['Control Center','menu-operativo/'],['Dashboard','regia-2-3/'],['Distribuzione','ztd-social-growth/'],['CRM','acquisizione-farming/crm/']]){
  const a=el('a',{href:new URL(path,base).href+q+'#case247-conversioni',text:name});a.className='cv-link';nav.append(a);
 }
 const roleTitle={dashboard:'Regia · Reel → acquisizione',distribution:'Distribuzione · Reel e risultati',crm:'CRM · Attribuzione delle acquisizioni'};
 host.id='case247-conversioni';host.append(node('h2',roleTitle[view]||'Reel → acquisizione'));
 if(qa)host.append(node('div','COLLAUDO ISOLATO · Nessun dato reale', 'cv-qa'));
 else{
  const connect=el('button',{type:'button',text:'Collega CRM Google esistente'}),info=node('p','CRM non collegato · nessun dato operativo disponibile. Accedi al medesimo registro CASE247_Operazioni.','cv-note');
  host.append(info,connect);let timer=null;
  connect.onclick=async()=>{try{const cfg=JSON.parse(localStorage.getItem('case247-control-google-config-v1')||'null');if(!cfg)throw Error('Configura prima il collegamento nel Control Center mobile.');await window.Case247Sheets.authorize(cfg,async(adapter)=>{try{if(!(await adapter.inspect()).ready)throw Error('Inizializza il registro dal Control Center mobile.');store.setAdapter(adapter);await store.refresh();info.textContent='CRM cloud collegato · aggiornamento automatico ogni 20 secondi.';render();clearInterval(timer);timer=setInterval(async()=>{try{await store.refresh();render()}catch(e){clearInterval(timer);info.textContent=e.message;render()}},20000)}catch(e){info.textContent=e.message;store.setAdapter(null);render()}},e=>{info.textContent=e.message});}catch(e){info.textContent=e.message}};
  host.append(el('a',{href:new URL('menu-operativo/',base).href,text:'Apri Control Center mobile'}));
 }
 host.append(nav,filters,metricsBox,funnel,status,report);
 async function send(type,data,form){
  const b=form?.querySelector('button[type=submit]');if(b)b.disabled=true;
  status.classList.remove('cv-error');status.textContent='Salvataggio…';
  try{await store.dispatch({type,data});status.textContent=qa?'Salvato · viste di collaudo sincronizzate.':'Salvato e riletto dal CRM Google.';return true}
  catch(e){status.classList.add('cv-error');status.textContent=e.message||'Errore: nessun salvataggio confermato.';return false}
  finally{if(b)b.disabled=type==='reel'&&(()=>{try{return C.metrics(store.get()).allCount>=3}catch{return false}})()}
 }
 function submit(f,type,transform,reset){f.addEventListener('submit',async e=>{e.preventDefault();const p=Object.fromEntries(new FormData(f));if(await send(type,transform?transform(p):p,f)){if(reset)reset();}})}
 function button(text){return el('button',{type:'submit',text})}
 function checked(name,text){const l=node('label',text,'cv-check');l.prepend(el('input',{type:'checkbox',name,required:'required'}));return l}
 day.addEventListener('change',()=>send('filter',{date:day.value,zone:zone.value}));
 zone.addEventListener('change',()=>send('filter',{date:day.value,zone:zone.value}));
 const production=form('1 · Crea il Reel'),title=field('title','text',{maxlength:'100',required:'required'}),rz=select('zone');
 choices(rz,C.ZONES);production.f.append(label('Titolo (senza dati personali)',title),label('Territorio',rz),button('Crea Reel'));
 submit(production.f,'reel',p=>({...p,date:day.value}),()=>{title.value=''});
 const dist=form('2 · Pianifica distribuzione'),dr=select('reelId'),ch=select('channel'),landing=field('landing','url',{required:'required',placeholder:'https://… landing pubblica'});
 choices(ch,C.CHANNELS);dist.f.append(label('Reel prodotto',dr),label('Canale',ch),label('Landing autorizzata',landing),button('Crea link UTM'));
 submit(dist.f,'distribution');
 const pub=form('3 · Conferma pubblicazione'),pd=select('distributionId'),url=field('link','url',{required:'required',placeholder:'https://… permalink'}),pubDate=field('date','date',{required:'required'});
 pubDate.value=C.today();pub.f.append(label('Distribuzione pianificata',pd),label('Permalink effettivo',url),label('Data pubblicazione',pubDate),checked('confirm','Ho verificato che il post è pubblicato.'),button('Conferma pubblicazione'));
 submit(pub.f,'publish',p=>({...p,confirm:p.confirm==='on'}),()=>{url.value='';pub.f.elements.confirm.checked=false});
 const conv=form('4 · Attribuisci esito CRM'),cd=select('distributionId'),cs=select('stage'),crm=field('crmRef','text',{required:'required',maxlength:'80',placeholder:'CRM-ID-opaco'}),evidence=field('evidenceRef','text',{required:'required',maxlength:'80',placeholder:'EVID-ID-opaco'}),resultDate=field('date','date',{required:'required'});
 choices(cs,C.STAGES);resultDate.value=C.today();conv.f.append(label('Pubblicazione di origine',cd),label('ID scheda esistente nel CRM',crm),label('Esito raggiunto',cs),label('ID evidenza nel CRM',evidence),label('Data esito reale',resultDate),checked('confirm','Ho verificato interesse del proprietario, incontro svolto o incarico effettivo nel CRM. Nessun esito presunto.'),button('Registra attribuzione'));
 submit(conv.f,'conversion',p=>({...p,confirm:p.confirm==='on'}),()=>{evidence.value='';conv.f.elements.confirm.checked=false});
 const operations=node('div',undefined,'cv-list');
 const ordered=view==='crm'?[conv,production,dist,pub]:view==='distribution'?[dist,pub,production,conv]:[production,dist,pub,conv];
 for(const x of ordered)operations.append(x.box);
 host.append(operations,node('h3','Reel, canali ed esiti della giornata'),listing);
 const exportBtn=el('button',{type:'button',text:'Esporta report KPI (CSV)'});report.append(exportBtn);
 exportBtn.addEventListener('click',()=>{
  try{const s=store.get(),m=C.metrics(s),csv=['data;zona;reel_pianificati;reel_prodotti;reel_pubblicati;pubblicazioni;proprietari;appuntamenti_svolti;incarichi;percentuale_reel_con_incarico',[s.filter.date,s.filter.zone,m.planned,m.produced,m.publishedReels,m.pubs,m.leads,m.appointments,m.mandates,m.conversion===null?'':m.conversion.toFixed(2)].join(';')].join('\n');
  const u=URL.createObjectURL(new Blob(['\ufeff'+csv],{type:'text/csv;charset=utf-8'})),a=el('a',{href:u,download:(qa?'QA_':'')+'CASE247_KPI_'+s.filter.date+'.csv'});a.click();setTimeout(()=>URL.revokeObjectURL(u),1500)}
  catch(e){status.textContent=e.message;status.classList.add('cv-error')}
 });
 function tile(k,v,group){const x=node('div',undefined,'cv-box cv-kpi');x.dataset.metric=k;return add(x,node('small',group),node('b',String(v)),node('span',k))}
 function render(){
  let s,m;try{s=store.get();m=C.metrics(s)}catch(e){status.textContent=e.message;status.classList.add('cv-error');return}
  day.value=s.filter.date;zone.value=s.filter.zone;if(zone.value!=='Tutte')rz.value=zone.value;
  metricsBox.replaceChildren(tile('Budget Reel della giornata',m.allCount+'/3','Volume · tutte le zone'),tile('Reel prodotti',m.produced,'Volume'),tile('Reel pubblicati',m.publishedReels,'Volume'),tile('Pubblicazioni confermate',m.pubs,'Volume'),tile('Proprietari interessati',m.leads,'Esiti attribuiti'),tile('Appuntamenti svolti',m.appointments,'Esiti attribuiti'),tile('Incarichi acquisiti',m.mandates,'Esiti attribuiti'),tile('Reel con incarico',m.conversion===null?'—':m.conversion.toLocaleString('it-IT',{maximumFractionDigits:1})+'%','Conversione · Reel pubblicati'));
  const max=Math.max(1,m.pubs,m.leads,m.appointments,m.mandates);
  funnel.replaceChildren(node('p','Funnel per coorte del giorno del Reel · gli esiti successivi restano attribuiti alla coorte.','cv-note'));
  if(view==='crm'&&window.CASE247CRMLogic){const all=window.CASE247CRMLogic.operationalProjection(store.getEvents(),s.filter.zone,s.filter.date);funnel.append(node('p',`Funnel CRM complessivo della zona: ${all.kpi.interessati} interessati · ${all.kpi.appuntamenti} appuntamenti · ${all.kpi.incarichi} incarichi`,'cv-note'));}
  for(const [k,v] of [['Pubblicazioni',m.pubs],['Proprietari',m.leads],['Appuntamenti svolti',m.appointments],['Incarichi',m.mandates]]){
   const b=node('div',undefined,'cv-bar'),span=node('span');span.style.width=(100*v/max)+'%';b.append(span);funnel.append(node('small',k+' · '+v),b)
  }
  choices(dr,m.r.filter(x=>x.status!=='Da produrre').map(x=>[x.id,x.title+' · '+x.zone]),'Seleziona Reel');
  const desc=d=>{const r=s.reels.find(x=>x.id===d.reelId);return r.title+' · '+d.channel+' · '+r.zone};
  choices(pd,m.d.filter(x=>x.status==='Pianificata').map(x=>[x.id,desc(x)]),'Seleziona distribuzione');
  choices(cd,m.p.map(x=>[x.id,desc(x)]),'Seleziona pubblicazione');
  for(const e of [dr,pd,cd])e.required=true;
  listing.replaceChildren();
  if(!m.r.length)listing.append(node('p','Nessun Reel registrato per la selezione.'));
  for(const r of m.r){
   const card=node('div',undefined,'cv-box');card.append(node('h3',r.title),node('p',r.zone+' · '+r.status,'cv-note'));
   const next={'Da produrre':'Prodotto','Prodotto':'Programmato'}[r.status];
   if(next){const b=el('button',{type:'button',text:'Segna '+next});b.onclick=async()=>{b.disabled=true;await send('production',{reelId:r.id,status:next});b.disabled=false};card.append(b)}
   for(const d of m.d.filter(x=>x.reelId===r.id)){
    const row=node('p',d.channel+' · '+d.status+' · ');row.append(el('a',{href:d.utm,target:'_blank',rel:'noopener noreferrer',text:'Link UTM'}));
    if(d.permalink){row.append(document.createTextNode(' · '),el('a',{href:d.permalink,target:'_blank',rel:'noopener noreferrer',text:'Post confermato'}));}
    card.append(row);
    for(const c of m.c.filter(x=>x.distributionId===d.id))card.append(node('p',c.stage+' · '+c.date+' · '+c.crmRef,'cv-note cv-wrap'));
   }listing.append(card);
  }
  production.f.querySelector('button').disabled=m.allCount>=3||!store.connected();for(const f of [dist.f,pub.f,conv.f])f.querySelector('button').disabled=!store.connected();
 }
 store.subscribe(render);render();
})();
