/* Audio continuo: fonte, integrazioni, ripresa, nessuna spiegazione inventata. */
(()=>{
'use strict';
const text=v=>String(v??''),trim=v=>text(v).trim(),escape=v=>text(v).replace(/[<>&"']/g,x=>({'<':'&lt;','>':'&gt;','&':'&amp;','"':'&quot;',"'":'&#39;'}[x]));
const by=id=>document.getElementById(id);
function fingerprint(s){let h=2166136261;for(let i=0;i<s.length;i++)h=Math.imul(h^s.charCodeAt(i),16777619);return (h>>>0).toString(16)+':'+s.length}
function chunks(raw){const result=[];for(const line of text(raw).split(/\r?\n/)){const t=line.trim();if(!t)continue;let rest=t;while(rest.length>230){let at=rest.lastIndexOf(' ',230);if(at<60)at=230;result.push(rest.slice(0,at));rest=rest.slice(at).trimStart()}if(rest)result.push(rest)}return result}
function content(p,f){const notes=trim(p?.studyNotes),source=trim(p?.source),original=trim(p?.originalSource??p?.source);
 if(!source)return {ready:false,reason:p?.cloudPdfKey?'OCR o spiegazione da integrare':f?.external?'Risorsa esterna: serve trascrizione o spiegazione':'Da importare o integrare'};
 const normalized=v=>trim(v).replace(/\s+/g,' ').toLocaleLowerCase('it');
 const titleOnly=!notes&&(normalized(original)===normalized(f?.name||p.name)||normalized(original)===normalized(p.name));
 if(titleOnly)return {ready:false,reason:'Solo titolo: manca la spiegazione'};
 if(p?.ocrUnverified&&!notes)return {ready:false,reason:'OCR non verificato: integra una spiegazione o conferma la trascrizione'};
 // Do not speak an unverified OCR when the learner has supplied a distinct explanation.
 const body=p?.ocrUnverified&&notes?notes:source;
 if(!trim(body))return {ready:false,reason:'Testo non disponibile'};
 const spoken=p.name+'. '+(p.subject?'Materia: '+p.subject+'. ':'')+(p.ocrUnverified&&notes?'Spiegazione integrata dall’utente. ':'')+body;
 return {ready:true,spoken,parts:chunks(spoken),hash:fingerprint(spoken),kind:notes?'Testo integrato':'Testo disponibile'};
}
function inventory(cat,projects,library){const current=new Map(projects.filter(p=>p.cloudFile).map(p=>[JSON.stringify([p.cloudFile,p.cloudVersion]),p]));const files=cat?.files||[],seen=new Set(),out=[];
 for(const f of files){const key=JSON.stringify([f.id,f.modifiedTime]);if(seen.has(key))continue;seen.add(key);const p=current.get(key);const refs=(f.courseRefs||[]).map(x=>text(x.name||x.course||'')).filter(Boolean);out.push({id:'cloud:'+key,projectId:p?.id||'',name:p?.name||f.name,subject:p?.subject||f.course||'Altro',subjects:[...new Set([p?.subject||f.course||'Altro',...refs])],date:f.modifiedTime||'',fileId:f.id,url:f.webViewLink||'',external:!!f.external,...content(p,f)})}
 for(const p of projects){if(p.cloudFile)continue;if(!trim(p.source)&&!p.cloudPdfKey)continue;out.push({id:'local:'+p.id,projectId:p.id,name:p.name,subject:p.subject,subjects:[p.subject],date:'',...content(p)})}
 for(const course of library||[]){for(const l of course.lessons||[]){if(!trim(l.text))continue;const subject=course.name||course.subject||course.title||'Scuola Audio',p={name:l.title,subject,source:l.text};if(out.some(x=>x.name===p.name&&x.subject===subject&&x.ready))continue;out.push({id:'library:'+subject+':'+(l.id||l.title),name:p.name,subject,subjects:[subject],date:'',...content(p)})}}
 return out.sort((a,b)=>a.subject.localeCompare(b.subject,'it')||(a.date||'').localeCompare(b.date||'')||a.name.localeCompare(b.name,'it'));
}
let data=[],queue=[],filter='all',mode='all',index=0,part=0,token=0,playing=false,paused=false,rate=1,voiceURI='',message='',restorePos=null,active=null;
const storageKey='atlante.audio.session.v1';try{restorePos=JSON.parse(localStorage.getItem(storageKey)||'null');rate=Math.max(.65,Math.min(1.5,Number(restorePos?.rate)||1));voiceURI=text(restorePos?.voiceURI);filter=text(restorePos?.filter||'all');mode=restorePos?.mode==='current'?'current':'all'}catch{}
function persist(){try{localStorage.setItem(storageKey,JSON.stringify({id:active?.id||restorePos?.id||'',hash:active?.hash||restorePos?.hash||'',part,rate,voiceURI,filter,mode}))}catch{}}
function refresh(){const cat=window.atlanteAudioCatalog?.()||{};data=inventory(cat,db.projects,window.ATLANTE_SCHOOL_LIBRARY);if(filter!=='all'&&!data.some(x=>x.subjects.includes(filter)))filter='all';return data}
function scope(){return data.filter(x=>filter==='all'||x.subjects.includes(filter))}
function makeQueue(){return scope().filter(x=>x.ready)}
function speak(){if(!active||!playing)return;const s=window.speechSynthesis;if(!s){playing=false;message='Sintesi vocale non disponibile.';paint();return}if(part>=active.parts.length){advance(1);return}const run=++token,u=new SpeechSynthesisUtterance(active.parts[part]);u.lang='it-IT';u.rate=rate;const vs=s.getVoices().filter(v=>/^it\b/i.test(v.lang));const voice=vs.find(v=>v.voiceURI===voiceURI)||vs.find(v=>/google/i.test(v.name))||vs.find(v=>v.localService)||vs[0];if(voice)u.voice=voice;
 u.onend=()=>{if(run!==token||!playing)return;part++;persist();paintProgress();speak()};
 u.onerror=e=>{if(run!==token)return;playing=false;paused=true;message='Voce interrotta: '+text(e.error||'riprendi per continuare');persist();paint()};
 s.speak(u);paintProgress()}
function cancel(){token++;window.speechSynthesis?.cancel();playing=false;paused=false}
function stop(){cancel();persist();paint()}
function pause(){if(!playing)return;cancel();paused=true;message='In pausa · ripresa dal blocco corrente';persist();paint()}
function begin(entry,position=0,newQueue=null){if(!entry?.ready)return;cancel();if(newQueue)queue=newQueue;active=entry;index=Math.max(0,queue.findIndex(x=>x.id===entry.id));part=Math.max(0,Math.min(position,entry.parts.length-1));playing=true;paused=false;message='';persist();paint();speak()}
function advance(delta){const previous=active;const next=index+delta;if(next<0||next>=queue.length){cancel();if(delta>0&&previous){part=previous.parts.length;message='Coda completata.'}else message='Inizio della coda.';persist();paint();return}begin(queue[next],0)}
function playOrResume(){if(playing){pause();return}if(active&&part<active.parts.length){begin(active,part);return}refresh();queue=makeQueue();if(!queue.length){message='Nessuna lezione ascoltabile in questa selezione.';paint();return}const old=queue.find(x=>x.id===restorePos?.id&&x.hash===restorePos.hash);begin(old||queue[0],old?Number(restorePos.part)||0:0)}
function playProject(p){refresh();const row=data.find(x=>x.projectId===p.id);if(!row?.ready){notify(row?.reason||'Testo da integrare prima dell’ascolto.');return}mode='current';queue=[row];begin(row,0);open(false)}
function paintProgress(){const title=by('audioNow'),progress=by('audioProgress'),status=by('audioPlayStatus'),play=by('audioPlay');if(title)title.textContent=active?active.name:'Seleziona una lezione';if(progress){progress.max=active?.parts.length||1;progress.value=active?part:0}if(status)status.textContent=message||(active?active.subject+' · blocco '+Math.min(part+1,active.parts.length)+'/'+active.parts.length+(playing?' · in ascolto':paused?' · in pausa':''):'');if(play)play.textContent=playing?'Pausa':'Ascolta / Riprendi';const mini=by('audioMiniStatus');if(mini)mini.textContent=active?(playing?'In ascolto: ':'Audio: ')+active.name:'Ascolto continuo';const mb=by('audioMiniPlay');if(mb)mb.textContent=playing?'Pausa':'Riprendi';}
function paint(){const host=by('audioList');if(!host)return;const scoped=scope(),ready=scoped.filter(x=>x.ready),blocked=scoped.filter(x=>!x.ready);
 const sel=by('audioSubject'),subjects=[...new Set(data.flatMap(x=>x.subjects))].sort((a,b)=>a.localeCompare(b,'it'));sel.innerHTML='<option value="all">Tutte le materie</option>'+subjects.map(x=>'<option value="'+escape(x)+'" '+(x===filter?'selected':'')+'>'+escape(x)+'</option>').join('');
 const vs=window.speechSynthesis?.getVoices().filter(v=>/^it\b/i.test(v.lang))||[],voice=by('audioVoice');voice.innerHTML='<option value="">Voce italiana automatica</option>'+vs.map(v=>'<option value="'+escape(v.voiceURI)+'" '+(v.voiceURI===voiceURI?'selected':'')+'>'+escape(v.name)+(v.localService?' · locale':'')+'</option>').join('');
 by('audioRate').value=rate;by('audioRateLabel').textContent=rate.toFixed(2)+'×';by('audioCount').textContent=ready.length+' ascoltabili · '+blocked.length+' da preparare';
 host.innerHTML='<h3>Lezioni ascoltabili</h3>'+(ready.map(x=>'<article class="audio-row"><div><strong>'+escape(x.name)+'</strong><small>'+escape(x.subject)+' · '+escape(x.kind)+'</small></div><button type="button" data-audio-play="'+escape(x.id)+'">Ascolta</button></article>').join('')||'<p class="note">Nessun testo pronto.</p>')+'<details><summary>Da preparare / integrare · '+blocked.length+'</summary>'+blocked.map(x=>'<article class="audio-row"><div><strong>'+escape(x.name)+'</strong><small>'+escape(x.subject)+' · '+escape(x.reason)+'</small></div>'+(x.projectId?'<button type="button" data-audio-edit="'+escape(x.projectId)+'">Integra testo</button>':x.fileId&&!x.external?'<button type="button" data-audio-import="'+escape(x.fileId)+'">Importa</button>':x.external?'<small>Apri originale da Materie</small>':'')+'</article>').join('')+'</details>';
 paintProgress();
}
function open(rebuild=true){if(rebuild)refresh();paint();const d=by('audioDialog');if(!d.open)d.showModal()}
function rebuild(){if(by('audioDialog')?.open){refresh();paint()}}
document.addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;
 if(b.id==='audioOpen'){open();return}if(b.id==='audioClose'){by('audioDialog').close();return}if(b.id==='audioPlay'||b.id==='audioMiniPlay'){playOrResume();return}if(b.id==='audioStop'){stop();return}if(b.id==='audioNext'){advance(1);return}if(b.id==='audioPrev'){advance(-1);return}if(b.id==='audioAll'){refresh();mode='all';queue=makeQueue();if(queue.length)begin(queue[0]);else{message='Nessun testo pronto.';paint()}return}if(b.id==='audioRefresh'){refresh();paint();return}
 if(b.dataset.audioPlay){refresh();const x=data.find(x=>x.id===b.dataset.audioPlay);mode='all';begin(x,0,makeQueue());return}
 if(b.dataset.audioEdit){stop();by('audioDialog').close();openReading(db.projects.find(p=>p.id===b.dataset.audioEdit));return}
 if(b.dataset.audioImport){stop();by('audioDialog').close();window.atlanteOpenMaterial?.(b.dataset.audioImport)}
});
document.addEventListener('change',e=>{const t=e.target;if(t.id==='audioSubject'){filter=t.value;mode='all';persist();paint()}if(t.id==='audioVoice'){voiceURI=t.value;const was=playing;cancel();persist();if(was&&active){playing=true;speak()}paint()}});
document.addEventListener('input',e=>{if(e.target.id!=='audioRate')return;rate=Number(e.target.value);by('audioRateLabel').textContent=rate.toFixed(2)+'×';persist()});
document.addEventListener('change',e=>{if(e.target.id==='audioRate'&&playing&&active){cancel();playing=true;speak();paint()}});
window.speechSynthesis?.addEventListener('voiceschanged',()=>{if(by('audioDialog')?.open)paint()});
window.addEventListener('pagehide',persist);
window.atlanteAudio={open,playProject,stop,refresh:rebuild,inventory,content,chunks,fingerprint};
})();
