/* Atlante Cloud — read-only sources. No credentials in source or backups. */
(() => {
'use strict';
const ck='atlante.cloud.config.v1', mk='atlante.cloud.catalog.v1';
const read=(k,f)=>{try{return JSON.parse(localStorage.getItem(k))||f}catch{return f}};
let cfg=read(ck,{google:'',microsoft:'',folders:[],auto:true}), catalog=read(mk,{folders:[],files:[],schedule:null,imported:{},lastGoogle:'',lastMail:''});
if(!cfg.google&&location.origin==='https://josephsocialmedia2-spec.github.io')cfg.google="329979188953-pp3odbtatu7hen8pni86grui0bevt8dg.apps.googleusercontent.com";
const setup=new URLSearchParams(location.hash.slice(1));const account=setup.get('account'),inventory=setup.get('inventory');if(account&&/^[^\s@]+@gmail\.com$/i.test(account)&&inventory&&/^[\w-]{15,}$/.test(inventory)){cfg.account=account;cfg.inventory=inventory;localStorage.setItem(ck,JSON.stringify(cfg));history.replaceState(null,'',location.pathname+location.search)}
const schoolHint=setup.get('school');if(schoolHint&&/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(schoolHint)){cfg.schoolEmail=schoolHint.trim().toLowerCase();localStorage.setItem(ck,JSON.stringify(cfg));history.replaceState(null,'',location.pathname+location.search)}
let schoolMode=false;
let gToken=null,mToken=null,mRefresh=null,mExpiry=0, busy=false, opened=false;const failed=new Set();
const gbase='https://www.googleapis.com/drive/v3', mbase='https://graph.microsoft.com/v1.0', redirect=location.origin+location.pathname;
const safe=(v)=>esc(v), el=(s)=>document.querySelector(s);
function persist(){localStorage.setItem(ck,JSON.stringify(cfg));localStorage.setItem(mk,JSON.stringify(catalog))}
let inlineStatus='';const status=(s)=>{inlineStatus=s;const a=el('#cloudStatus');if(a)a.textContent=s;renderSourceCloud();if(!opened)notify(s)};
function report(e){status(e.message||String(e))}
async function req(url,token,raw=false){const u=new URL(url);if(!['www.googleapis.com','sheets.googleapis.com','classroom.googleapis.com','graph.microsoft.com'].includes(u.hostname)||u.protocol!=='https:')throw Error('Destinazione API non autorizzata.');const r=await fetch(url,{headers:{Authorization:'Bearer '+token},cache:'no-store'});if(r.status===401&&['www.googleapis.com','sheets.googleapis.com','classroom.googleapis.com'].includes(u.hostname))gToken=null;if(!r.ok)throw Error(`Fonte cloud: HTTP ${r.status}${r.status===401?' · riconnetti l’account':r.status===403?' · verifica i permessi':''}`);return raw?r.blob():r.json()}
async function driveList(q){let files=[],pageToken;do{const p=new URLSearchParams({q,fields:'nextPageToken,files(id,name,mimeType,modifiedTime,size,webViewLink,shortcutDetails)',pageSize:'100',orderBy:'modifiedTime desc'});if(pageToken)p.set('pageToken',pageToken);const r=await req(gbase+'/files?'+p,gToken);files.push(...(r.files||[]));pageToken=r.nextPageToken}while(pageToken);return files}
const folderType='application/vnd.google-apps.folder';
function isCurrent(name){return /2026\s*[-–/]\s*(2027|27)|2026.2027/i.test(name)}
function subject(name){if(/matemat/i.test(name))return 'Matematica';if(/topograf/i.test(name))return 'Topografia';if(/progett/i.test(name))return 'Progettazione / Statica';if(/lettere/i.test(name))return 'Lettere';if(/english|inglese/i.test(name))return 'Inglese';if(/geoped|g\.e\.e/i.test(name))return 'Geopedologia / Estimo';if(/cantiere/i.test(name))return 'Cantiere';if(/estimo/i.test(name))return 'Estimo';return name}
let connectedEmail='';
async function googleLogin(){
 if(!cfg.google)throw Error('Client ID Google non disponibile.');
 if(!cfg.account)throw Error('Imposta prima il Gmail personale nel campo Account Google qui sotto.');
 if(!window.google?.accounts?.oauth2)await new Promise((ok,no)=>{const s=document.createElement('script');s.src='https://accounts.google.com/gsi/client';s.onload=ok;s.onerror=()=>no(Error('Google Identity non raggiungibile.'));document.head.append(s)});
 gToken=null;connectedEmail='';
 const expected=cfg.account.trim().toLowerCase();
 const candidate=await new Promise((ok,no)=>{
  const client=google.accounts.oauth2.initTokenClient({client_id:cfg.google,login_hint:expected,include_granted_scopes:false,scope:'https://www.googleapis.com/auth/drive.readonly https://www.googleapis.com/auth/spreadsheets.readonly',callback:r=>{if(r.error)no(Error(r.error==='access_denied'?'Google ha negato il consenso: scegli il Gmail personale autorizzato; se compare ancora 403, verifica gli utenti di test nel progetto OAuth esistente.':r.error));else if(!r.access_token)no(Error('Google non ha restituito un token.'));else ok(r.access_token)},error_callback:e=>no(Error(e.type==='popup_closed'?'Finestra Google chiusa. Riprova scegliendo il Gmail personale.':e.type||'Autorizzazione Google interrotta'))});
  client.requestAccessToken({prompt:'select_account',login_hint:expected});
 });
 const identity=await req(gbase+'/about?fields=user(emailAddress)',candidate);
 const actual=String(identity.user?.emailAddress||'').trim().toLowerCase();
 if(actual!==expected)throw Error('Account Google diverso da quello personale configurato. Nessun materiale importato: scegli '+expected+'.');
 connectedEmail=actual;gToken=candidate;schoolMode=false;
 status('Account verificato: '+actual+'. Lettura delle fonti…');
 await syncGoogle();
}
async function pdfText(blob){const pdf=await import('./vendor/pdf.min.mjs');pdf.GlobalWorkerOptions.workerSrc=new URL('./vendor/pdf.worker.min.mjs',location.href).href;const doc=await pdf.getDocument({data:await blob.arrayBuffer(),isEvalSupported:false,useSystemFonts:true}).promise;try{const pages=[];for(let i=1;i<=doc.numPages;i++){const page=await doc.getPage(i);pages.push((await page.getTextContent()).items.map(x=>(x.str||'')+(x.hasEOL?'\n':' ')).join(''))}return pages.join('\n\n')}finally{await doc.destroy()}}
async function scheduleSlots(blob){const {parseSchedule}=await import('./schedule-parser.mjs');const pdf=await import('./vendor/pdf.min.mjs');pdf.GlobalWorkerOptions.workerSrc=new URL('./vendor/pdf.worker.min.mjs',location.href).href;const doc=await pdf.getDocument({data:await blob.arrayBuffer(),isEvalSupported:false,useSystemFonts:true}).promise;try{for(let i=1;i<=doc.numPages;i++){const page=await doc.getPage(i);const slots=parseSchedule((await page.getTextContent()).items);if(slots.length)return slots}return []}finally{await doc.destroy()}}
function supported(f){return !f.external&&(['application/pdf','text/plain','text/markdown','application/vnd.google-apps.document','application/vnd.google-apps.presentation'].includes(f.mimeType)||/\.(pdf|txt|md)$/i.test(f.name)||!!f.inlineText||f.classroomDrive===true)}
async function downloadDrive(f){if(f.mimeType==='application/vnd.google-apps.document')return req(gbase+'/files/'+encodeURIComponent(f.id)+'/export?mimeType=text%2Fplain',gToken,true);if(f.mimeType==='application/vnd.google-apps.presentation')return req(gbase+'/files/'+encodeURIComponent(f.id)+'/export?mimeType=application%2Fpdf',gToken,true);return req(gbase+'/files/'+encodeURIComponent(f.id)+'?alt=media',gToken,true)}
async function importFile(f){if(!gToken&&!f.inlineText)throw Error('Connetti Google per importare il documento.');if(!supported(f))throw Error('Formato non importabile come testo; aprilo in Drive.');if(f.classroomDrive&&f.mimeType==='unknown'){const m=await req(gbase+'/files/'+encodeURIComponent(f.id)+'?fields=id,name,mimeType,size,webViewLink',gToken);f={...f,...m,classroomDrive:false};if(!supported(f))throw Error('Formato originale non convertibile in testo: usa il collegamento Originale.');}if(Number(f.size)>20*1024*1024)throw Error('File oltre il limite di 20 MB.');if(db.projects.some(p=>p.cloudFile===f.id&&p.cloudVersion===f.modifiedTime))return false;let b;try{b=f.inlineText?new Blob([f.inlineText],{type:'text/plain'}):await downloadDrive(f)}catch(e){if(/HTTP (403|404)/.test(e.message))throw Error('Allegato non accessibile dall’account attivo. Apri Originale con l’account scolastico; i permessi del docente non vengono modificati.');throw e}if(b.size>20*1024*1024)throw Error('File oltre il limite di 20 MB.');const text=(f.mimeType==='application/pdf'||f.mimeType==='application/vnd.google-apps.presentation'||/\.pdf$/i.test(f.name))?await pdfText(b):await b.text();const scan=!text.trim();if(scan&&!(f.mimeType==='application/pdf'||/\.pdf$/i.test(f.name)))throw Error('Documento privo di testo.');const p=fresh(f.name,subject(f.course));p.source=text;p.filename=f.name;p.cloudFile=f.id;p.cloudScan=scan;if(f.mimeType==='application/pdf'||f.mimeType==='application/vnd.google-apps.presentation'||/\.pdf$/i.test(f.name)){p.cloudPdfKey='pdf:'+f.id+':'+f.modifiedTime;await pdfStore(b,p.cloudPdfKey);}p.cloudVersion=f.modifiedTime;p.cloudURL=f.webViewLink||'';db.projects.push(p);if(!save()){db.projects.pop();throw Error('Archivio locale pieno: esporta e libera spazio.')}persist();return true}
async function walk(id,course,seen){if(seen.has(id))return [];seen.add(id);const items=await driveList(`'${id.replace(/'/g,"\\'")}' in parents and trashed = false`);const out=[];for(const f of items){if(f.mimeType===folderType)out.push(...await walk(f.id,course,seen));else if(f.shortcutDetails?.targetId){const t=await req(gbase+'/files/'+encodeURIComponent(f.shortcutDetails.targetId)+'?fields=id,name,mimeType,modifiedTime,size,webViewLink',gToken);if(t.mimeType===folderType)out.push(...await walk(t.id,course,seen));else out.push({...t,course})}else out.push({...f,course})}return out}
async function lookupInventory(){if(cfg.inventory){const r=await req(gbase+'/files/'+encodeURIComponent(cfg.inventory)+'?fields=id,name,mimeType,trashed',gToken);if(r.trashed||r.mimeType!=='application/vnd.google-apps.spreadsheet'||!String(r.name).includes('Inventario OCME 2S CAT'))throw Error('Inventario scolastico non valido.');return [r]}return driveList("name contains 'Inventario OCME 2S CAT' and mimeType = 'application/vnd.google-apps.spreadsheet' and trashed = false")}
async function inventoryFiles(){const hits=await lookupInventory();if(!hits.length)return [];const base='https://sheets.googleapis.com/v4/spreadsheets/'+encodeURIComponent(hits[0].id)+'/values/';const [att,resources]=await Promise.all([req(base+encodeURIComponent('ALLEGATI!A2:J'),gToken),req(base+encodeURIComponent('RISORSE!A2:J'),gToken)]);const updated=new Map((resources.values||[]).map(r=>[r[0],r[9]||r[8]||'']));const out=[];for(const r of att.values||[]){if(r[5]!=='GOOGLE DRIVE'||!r[7]||!r[6])continue;const name=r[6],mimeType=/\.pdf$/i.test(name)?'application/pdf':/\.(md|txt)$/i.test(name)?'text/plain':/docs\.google\.com\/document/.test(r[8])?'application/vnd.google-apps.document':/docs\.google\.com\/presentation/.test(r[8])?'application/vnd.google-apps.presentation':'unknown';out.push({id:r[7],name,mimeType,course:r[2]||'Altro',modifiedTime:updated.get(r[1])||'',webViewLink:r[8]||'',lesson:r[4]||''})}return out}

async function syncScheduleFromInventory(){
 if(!gToken)throw Error('Connetti Google personale.');
 const hits=await lookupInventory();
 if(!hits.length)throw Error('Inventario scolastico non trovato.');
 const base='https://sheets.googleapis.com/v4/spreadsheets/'+encodeURIComponent(hits[0].id)+'/values/';
 const result=await req(base+encodeURIComponent('ATLANTE_ORARIO!A2:J'),gToken);
 const rows=(result.values||[]).filter(r=>r.length>=10&&r[9]==='VERIFICATO'&&/^\d{4}-\d\d-\d\d$/.test(r[4])&&/^\d{4}-\d\d-\d\d$/.test(r[5])&&/^[\w-]{10,}$/.test(r[6])&&!Number.isNaN(Date.parse(r[7])));
 if(!rows.length)throw Error('Nessuna settimana verificata nell’inventario.');
 rows.sort((a,b)=>b[7].localeCompare(a[7]));
 const first=rows[0], selected=rows.filter(r=>r[4]===first[4]&&r[5]===first[5]&&r[6]===first[6]&&r[7]===first[7]);
 const slots=selected.filter(r=>/^(Lunedì|Martedì|Mercoledì|Giovedì|Venerdì)(?:\s|$)/i.test(r[0])&&/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(r[1])&&/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(r[2])&&r[2]>r[1]&&r[3]).map(r=>r.slice(0,4));
 const unique=[...new Map(slots.map(r=>[r[0]+'|'+r[1],r])).values()];
 if(unique.length!==selected.length||unique.length<1)throw Error('Orario incompleto o incoerente: resta disponibile la versione precedente.');
 if(catalog.schedule?.sourceId!==first[6]||!await pdfGet()){
  const pdf=await req(gbase+'/files/'+encodeURIComponent(first[6])+'?alt=media',gToken,true);
  if(pdf.size<5||pdf.size>20*1024*1024||await pdf.slice(0,5).text()!=='%PDF-')throw Error('Allegato orario non valido.');
  await pdfStore(pdf);
 }
 catalog.schedule={name:'Orario 2S CAT · '+first[4]+' – '+first[5],subject:first[8],date:first[7],sourceId:first[6],weekStart:first[4],weekEnd:first[5],slots:unique};
 catalog.lastMail=new Date().toISOString();persist();drawCloud();
}

async function syncGoogle(){if(!gToken)throw Error('Connetti Google.');let roots=[],folderErrors=[];try{roots=await driveList("name = 'Classroom' and mimeType = '"+folderType+"' and trashed = false")}catch(e){folderErrors.push(e.message)}const folders=[];for(const root of roots)try{folders.push(...(await driveList(`'${root.id}' in parents and mimeType = '${folderType}' and trashed = false`)))}catch(e){folderErrors.push(e.message)}catalog.folders=folders;if(!cfg.initialized){cfg.folders=folders.filter(f=>isCurrent(f.name)||/Lettere 2S AFM|Welcome to your new English Class! 2 CAT S/i.test(f.name)).map(f=>f.id);cfg.initialized=true;}const files=[], errors=[...folderErrors];try{files.push(...await inventoryFiles())}catch(e){errors.push('Inventario: '+e.message)}for(const f of folders.filter(f=>cfg.folders.includes(f.id)))try{files.push(...await walk(f.id,f.name,new Set()))}catch(e){errors.push(f.name+': '+e.message)}const unique=new Map();for(const f of files){if(!unique.has(f.id))unique.set(f.id,f)}catalog.files=[...unique.values()].sort((a,b)=>(b.modifiedTime||'').localeCompare(a.modifiedTime||''));try{await syncScheduleFromInventory()}catch(e){errors.push('Orario: '+e.message)}catalog.lastGoogle=new Date().toISOString();persist();let count=0;if(cfg.auto){const pending=catalog.files.filter(f=>supported(f)&&!failed.has(f.id)&&!db.projects.some(p=>p.cloudFile===f.id&&p.cloudVersion===f.modifiedTime));for(const f of pending.slice(0,10)){try{if(await importFile(f))count++}catch(e){failed.add(f.id);errors.push(f.name+': '+e.message)}}}drawCloud();status(`${catalog.files.length} materiali rilevati · ${count} nuovi progetti · ${errors.length} problemi${errors.length?' · '+errors.slice(0,3).join('; '):''}`)}
const base64url=b=>btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
async function microsoftLogin(){if(!cfg.microsoft)throw Error('Inserisci l’Application (client) ID Microsoft.');const popup=window.open('about:blank','atlante-ms','popup,width=560,height=690');if(!popup)throw Error('Consenti i popup per accedere a Hotmail.');const verifier=base64url(crypto.getRandomValues(new Uint8Array(48))),state=base64url(crypto.getRandomValues(new Uint8Array(24))),challenge=base64url(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(verifier)));sessionStorage.setItem('atlante.microsoft.pkce',JSON.stringify({verifier,state,client:cfg.microsoft}));const p=new URLSearchParams({client_id:cfg.microsoft,response_type:'code',redirect_uri:redirect,response_mode:'query',scope:'https://graph.microsoft.com/Mail.Read offline_access',state,code_challenge:challenge,code_challenge_method:'S256',prompt:'select_account'});popup.location.href='https://login.microsoftonline.com/consumers/oauth2/v2.0/authorize?'+p;status('Completa l’accesso Microsoft nella finestra aperta.');}
async function tokenExchange(fields){const r=await fetch('https://login.microsoftonline.com/consumers/oauth2/v2.0/token',{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body:new URLSearchParams(fields),cache:'no-store'});const d=await r.json();if(!r.ok||!d.access_token)throw Error(d.error_description||d.error||'Accesso Microsoft non riuscito');mToken=d.access_token;mRefresh=d.refresh_token||mRefresh;mExpiry=Date.now()+Number(d.expires_in||3600)*1000}
async function oauthReturn(query){const p=new URLSearchParams(query||location.search);if(!p.has('code')&&!p.has('error'))return;if(!query&&window.opener&&p.has('state')){window.opener.postMessage({type:'atlante-ms-callback',query:location.search},location.origin);history.replaceState(null,'',redirect);window.close();return;}const raw=sessionStorage.getItem('atlante.microsoft.pkce');if(!raw)return;sessionStorage.removeItem('atlante.microsoft.pkce');history.replaceState(null,'',redirect);const saved=JSON.parse(raw);if(p.get('state')!==saved.state)throw Error('Stato OAuth non valido.');if(p.has('error'))throw Error(p.get('error_description')||p.get('error'));await tokenExchange({client_id:saved.client,grant_type:'authorization_code',code:p.get('code'),code_verifier:saved.verifier,redirect_uri:redirect,scope:'https://graph.microsoft.com/Mail.Read offline_access'});openCloud();await syncMail()}
async function mailToken(){if(mToken&&Date.now()<mExpiry-60000)return mToken;if(!mRefresh)throw Error('Connetti Hotmail.');await tokenExchange({client_id:cfg.microsoft,grant_type:'refresh_token',refresh_token:mRefresh,scope:'https://graph.microsoft.com/Mail.Read offline_access'});return mToken}
function dbOpen(){return new Promise((res,rej)=>{const r=indexedDB.open('atlante-cloud-files',1);r.onupgradeneeded=()=>r.result.createObjectStore('files');r.onsuccess=()=>res(r.result);r.onerror=()=>rej(r.error)})}
async function pdfStore(blob,key='schedule'){const d=await dbOpen();try{await new Promise((res,rej)=>{const t=d.transaction('files','readwrite');t.objectStore('files').put(blob,key);t.oncomplete=res;t.onerror=()=>rej(t.error)})}finally{d.close()}}
async function pdfGet(key='schedule'){const d=await dbOpen();try{return await new Promise((res,rej)=>{const r=d.transaction('files').objectStore('files').get(key);r.onsuccess=()=>res(r.result);r.onerror=()=>rej(r.error)})}finally{d.close()}}
async function syncMail(){const token=await mailToken();const q=new URLSearchParams({'$filter':"receivedDateTime ge "+new Date(Date.now()-60*86400000).toISOString()+" and from/emailAddress/address eq 'seralegalilei@itcgalilei.edu.it'",'$select':'id,subject,receivedDateTime,hasAttachments,from','$top':'100','$orderby':'receivedDateTime desc'});let url=mbase+'/me/messages?'+q, found=null;while(url&&!found){const r=await req(url,token);found=(r.value||[]).find(m=>m.from?.emailAddress?.address?.toLowerCase()==='seralegalilei@itcgalilei.edu.it'&&m.hasAttachments&&/orario/i.test(m.subject));url=r['@odata.nextLink']}if(!found)throw Error('Nessun orario recente trovato.');const a=await req(mbase+'/me/messages/'+encodeURIComponent(found.id)+'/attachments?$select=id,name,contentType,isInline',token);const f=(a.value||[]).find(x=>!x.isInline&&/\.pdf$/i.test(x.name)&&/orario/i.test(x.name));if(!f)throw Error('Messaggio trovato, ma allegato orario PDF assente.');if(catalog.schedule?.name===f.name&&catalog.schedule?.date===found.receivedDateTime&&await pdfGet()){catalog.lastMail=new Date().toISOString();persist();drawCloud();status('Orario già aggiornato.');return}const blob=await req(mbase+'/me/messages/'+encodeURIComponent(found.id)+'/attachments/'+encodeURIComponent(f.id)+'/$value',token,true);await pdfStore(blob);let slots=[];try{slots=await scheduleSlots(blob)}catch{}catalog.schedule={name:f.name,subject:found.subject,date:found.receivedDateTime,slots};catalog.lastMail=new Date().toISOString();persist();drawCloud();status(slots.length?'Orario 2S CAT aggiornato e salvato offline.':'Orario salvato offline. Griglia non riconosciuta: apri il PDF originale.')}
function drawCloud(){if(!opened||!el('#cloudBody'))return;const folderItems=catalog.folders.map(f=>`<label class="cloudcheck"><input type="checkbox" data-folder="${safe(f.id)}" ${cfg.folders.includes(f.id)?'checked':''}> ${safe(f.name)}</label>`).join('');const files=catalog.files.map((f,i)=>`<div class="cloudfile"><div><b>${safe(f.name)}</b><small>${safe(f.course)} · ${safe((f.modifiedTime||'').slice(0,10))}</small></div><div>${supported(f)?`<button data-cloud-import="${i}" ${db.projects.some(p=>p.cloudFile===f.id&&p.cloudVersion===f.modifiedTime)?'disabled':''}>${db.projects.some(p=>p.cloudFile===f.id&&p.cloudVersion===f.modifiedTime)?'Importato':'Importa'}</button>`:''}${f.webViewLink&&/^https:\/\/(drive|docs)\.google\.com\//.test(f.webViewLink)?` <a href="${safe(f.webViewLink)}" target="_blank" rel="noopener noreferrer">Drive</a>`:''}</div></div>`).join('');el('#cloudBody').innerHTML=`<div class="cloudgrid"><section class="card"><h3>Google Drive · account personale</h3><label>Client ID Google<input id="cloudG" value="${safe(cfg.google)}" placeholder="…apps.googleusercontent.com"></label><button data-cloud="google">${gToken?'Riconnetti':'Connetti Google'}</button> <button data-cloud="gSync" ${gToken?'':'disabled'}>Sincronizza</button><p class="note">Ultima lettura: ${safe(catalog.lastGoogle||'mai')}</p><details ${folderItems?'':'open'}><summary>Cartelle dei corsi (${catalog.folders.length}) · inventario ALLEGATI incluso</summary>${folderItems||'<p>Connetti Google per rilevare i corsi.</p>'}<button data-cloud="gSync" ${gToken?'':'disabled'}>Aggiorna corsi selezionati</button></details><label class="cloudcheck"><input type="checkbox" id="cloudAuto" ${cfg.auto?'checked':''}> Importa automaticamente fino a 10 nuovi file a ogni sincronizzazione</label></section><section class="card"><h3>Orario 2S CAT · Hotmail via inventario</h3><button data-cloud="sheetSchedule" ${gToken?'':'disabled'}>Aggiorna orario</button><p class="note">Orario scolastico letto dal foglio ATLANTE_ORARIO già collegato a Google. Nessun Client ID Microsoft richiesto.</p><p class="note">Ultima lettura: ${safe(catalog.lastMail||'mai')}</p>${catalog.schedule?`<p><b>${safe(catalog.schedule.name)}</b></p><p class="note">Ricevuto: ${safe(catalog.schedule.date||'')}</p>${Array.isArray(catalog.schedule.slots)?'<div class="cloudslots">'+catalog.schedule.slots.map(r=>'<div><b>'+safe(r[0])+'</b> · '+safe(r[1])+'–'+safe(r[2])+' · '+safe(r[3])+'</div>').join('')+'</div>':''}<button data-cloud="schedule">Apri orario PDF offline</button>`:'<p>Collega Google per importare l’orario verificato.</p>'}</section></div><section class="card"><h3>Materiali disponibili (${catalog.files.length})</h3><div class="cloudcatalog">${files||'<p>Ancora nessun materiale sincronizzato.</p>'}</div></section><p class="note">Accesso in sola lettura. I token restano in memoria; i progetti e l’orario restano sul dispositivo. I file aggiornati diventano nuove versioni, senza sovrascrivere il lavoro precedente.</p>`}
function openCloud(){opened=true;if(!el('#cloudDialog').open)el('#cloudDialog').showModal();drawCloud()}
function config(){const g=el('#cloudG'),m=el('#cloudM');if(g)cfg.google=g.value.trim();if(m)cfg.microsoft=m.value.trim();persist()}
async function run(fn){if(busy)return;busy=true;renderSourceCloud();try{config();await fn()}catch(e){report(e)}finally{busy=false;renderSourceCloud()}}
async function schedule(key='schedule'){const b=await pdfGet(key);if(!b)throw Error('Orario non disponibile offline.');const u=URL.createObjectURL(new Blob([b],{type:'application/pdf'}));const a=document.createElement('a');a.href=u;a.target='_blank';a.rel='noopener';a.click();setTimeout(()=>URL.revokeObjectURL(u),120000)}
async function tick(){if(!navigator.onLine||busy||(!gToken&&!mToken))return;await run(async()=>{if(gToken)try{await (schoolMode?syncClassroom:syncGoogle)()}catch(e){report(e)}if(mToken)try{await syncMail()}catch(e){report(e)}})}
async function seedLocal(){if(location.search||!['localhost','127.0.0.1'].includes(location.hostname)||localStorage.getItem('atlante.seed.20261201'))return;try{const r=await fetch('./privato/manifest.json',{cache:'no-store'});if(!r.ok)return;const d=await r.json();if(d.version!==1)return;if(d.schedule&&!catalog.schedule){const b=await fetch('./privato/orario.pdf').then(r=>{if(!r.ok)throw Error('Orario iniziale assente');return r.blob()});await pdfStore(b);catalog.schedule=d.schedule;catalog.lastMail=d.schedule.date;}for(const f of d.files||[]){if(db.projects.some(p=>p.cloudFile===f.id))continue;const b=await fetch('./privato/'+f.local).then(r=>{if(!r.ok)throw Error('Materiale iniziale assente');return r.blob()});const text=await pdfText(b);const p=fresh(f.name,subject(f.course));p.source=text;p.filename=f.name;p.cloudFile=f.id;p.cloudVersion=f.modifiedTime;p.cloudScan=!text.trim();p.cloudPdfKey='pdf:'+f.id+':'+f.modifiedTime;await pdfStore(b,p.cloudPdfKey);db.projects.push(p);if(!save()){db.projects.pop();throw Error('Memoria locale piena');}if(!project().source&&db.projects.length===2)db.current=p.id;}persist();localStorage.setItem('atlante.seed.20261201','1');render();drawCloud();notify('Materiale iniziale e orario scolastico disponibili offline.')}catch(e){report(e)}}
function init(){const b=document.createElement('button');b.id='cloudBtn';b.textContent='Fonti cloud';el('.tools').prepend(b);const d=document.createElement('dialog');d.id='cloudDialog';d.innerHTML='<div class="row"><h2>Sincronizzazione fonti scolastiche</h2><button id="cloudClose">Chiudi</button></div><p id="cloudStatus" role="status">Collega il Gmail personale: materiali e orario dalla stessa fonte. Aggiornamento ogni 15 minuti mentre Atlante è aperto.</p><div id="cloudBody"></div>';document.body.append(d);b.onclick=()=>{openCloud();if(navigator.onLine&&!window.google?.accounts?.oauth2&&!document.querySelector('script[data-gis]')){const s=document.createElement('script');s.dataset.gis='1';s.src='https://accounts.google.com/gsi/client';s.async=true;document.head.append(s)}};el('#cloudClose').onclick=()=>d.close();d.addEventListener('close',()=>{opened=false;render()});d.addEventListener('change',e=>{if(e.target.dataset.folder){const x=e.target.dataset.folder;cfg.folders=e.target.checked?[...new Set([...cfg.folders,x])]:cfg.folders.filter(v=>v!==x)}if(e.target.id==='cloudAuto')cfg.auto=e.target.checked;config()});d.addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;const a=b.dataset.cloud;if(b.dataset.cloudImport!==undefined)run(async()=>{const f=catalog.files[+b.dataset.cloudImport];if(await importFile(f)){drawCloud();status('Progetto creato: '+f.name)}});else if(a==='google')run(googleLogin);else if(a==='gSync')run(schoolMode?syncClassroom:syncGoogle);else if(a==='sheetSchedule')run(async()=>{await syncScheduleFromInventory();status('Orario aggiornato dall’inventario scolastico.');});else if(a==='microsoft')run(microsoftLogin);else if(a==='mSync')run(syncMail);else if(a==='schedule')run(()=>schedule())});window.addEventListener('online',tick);setInterval(tick,15*60*1000);window.addEventListener('message',e=>{if(e.origin===location.origin&&e.data?.type==='atlante-ms-callback')oauthReturn(e.data.query).catch(report)});oauthReturn().catch(report);seedLocal()}
document.addEventListener('click',e=>{if(e.target.closest('[data-cloud-pdf]'))schedule(project().cloudPdfKey).catch(report)});


const classroomBase='https://classroom.googleapis.com/v1';
const classroomScopes=['drive.readonly','spreadsheets.readonly','classroom.courses.readonly','classroom.coursework.me.readonly','classroom.courseworkmaterials.readonly','classroom.announcements.readonly'].map(x=>'https://www.googleapis.com/auth/'+x);
async function schoolLogin(){
 const expected=String(cfg.schoolEmail||'').trim().toLowerCase();
 if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(expected))throw Error('Inserisci l’indirizzo Google scolastico.');
 if(!cfg.google)throw Error('Client ID Google non disponibile.');
 if(!window.google?.accounts?.oauth2)await new Promise((ok,no)=>{const script=document.createElement('script');script.src='https://accounts.google.com/gsi/client';script.onload=ok;script.onerror=()=>no(Error('Google Identity non raggiungibile.'));document.head.append(script)});
 const candidate=await new Promise((ok,no)=>{
  const client=google.accounts.oauth2.initTokenClient({client_id:cfg.google,login_hint:expected,include_granted_scopes:false,scope:classroomScopes.join(' '),callback:r=>{if(r.error)no(Error(r.error==='access_denied'?'Google non ha autorizzato l’account scolastico: verifica gli utenti di test e le regole dell’istituto.':r.error));else if(!r.access_token)no(Error('Google non ha restituito un token.'));else ok(r.access_token)},error_callback:e=>no(Error(e.type||'Autorizzazione interrotta'))});
  client.requestAccessToken({prompt:'select_account',login_hint:expected});
 });
 const identity=await req(gbase+'/about?fields=user(emailAddress)',candidate);
 if(String(identity.user?.emailAddress||'').trim().toLowerCase()!==expected)throw Error('Account diverso da quello scolastico configurato. Nessuna importazione.');
 // Confirm a real Classroom response before replacing a working connection.
 await req(classroomBase+'/courses?studentId=me&pageSize=1',candidate);
 gToken=candidate;connectedEmail=expected;schoolMode=true;
 failed.clear();status('Classroom autorizzato: '+expected);
 await syncClassroom();
}
async function classroomPages(path,key,params={}){
 const rows=[];let pageToken;
 do{const q=new URLSearchParams(params);if(pageToken)q.set('pageToken',pageToken);
 const r=await req(classroomBase+path+'?'+q,gToken);rows.push(...(r[key]||[]));pageToken=r.nextPageToken}while(pageToken);
 return rows;
}
function classroomEntries(course,kind,item){
 const version=item.updateTime||item.creationTime||'',postId='classroom:'+course.id+':'+kind+':'+item.id;
 const title=item.title||(kind==='announcements'?'Annuncio Classroom':'Materiale Classroom');
 const out=[];
 const description=[item.title,item.description,item.text].filter(Boolean).join('\n\n');
 if(description.trim())out.push({id:postId,name:title,course:course.name,modifiedTime:version,mimeType:'text/plain',inlineText:description,lesson:kind,webViewLink:item.alternateLink||course.alternateLink||''});
 for(const [i,m] of (item.materials||[]).entries()){
  const d=m.driveFile?.driveFile;
  if(d?.id){const name=d.title||'Documento Drive';let mimeType=/\.pdf$/i.test(name)?'application/pdf':/\.(txt|md)$/i.test(name)?'text/plain':/docs\.google\.com\/document\//.test(d.alternateLink||'')?'application/vnd.google-apps.document':/docs\.google\.com\/presentation\//.test(d.alternateLink||'')?'application/vnd.google-apps.presentation':'unknown';out.push({id:d.id,name,course:course.name,modifiedTime:version,mimeType,classroomDrive:true,lesson:title,webViewLink:d.alternateLink||'https://drive.google.com/open?id='+encodeURIComponent(d.id)});continue}
  const link=m.link||m.youtubeVideo||m.form;
  if(link){const url=link.url||link.alternateLink||link.formUrl||'';if(/^https?:\/\//i.test(url))out.push({id:postId+':link:'+i,name:link.title||'Risorsa esterna',course:course.name,modifiedTime:version,mimeType:'external',external:true,lesson:title,webViewLink:url})}
 }
 if(!out.length&&item.alternateLink)out.push({id:postId,name:title,course:course.name,modifiedTime:version,mimeType:'external',external:true,lesson:kind,webViewLink:item.alternateLink});
 return out;
}
async function syncClassroom(){
 if(!gToken||!schoolMode)throw Error('Collega prima l’account scolastico.');
 const courses=await classroomPages('/courses','courses',{studentId:'me',pageSize:'100'});
 const files=[],errors=[];let complete=true;
 for(const c of courses){
  for(const [kind,key] of [['courseWorkMaterials','courseWorkMaterial'],['courseWork','courseWork'],['announcements','announcements']]){
   try{const items=await classroomPages('/courses/'+encodeURIComponent(c.id)+'/'+kind,key,{pageSize:'100'});for(const item of items)files.push(...classroomEntries(c,kind,item))}
   catch(e){complete=false;errors.push(c.name+' · '+kind+': '+e.message)}
  }
 }
 // The existing private inventory is complementary, never a substitute for inaccessible originals.
 try{files.push(...await inventoryFiles())}catch(e){errors.push('Inventario: '+e.message)}
 const unique=new Map();if(!complete)for(const f of catalog.files||[])unique.set(f.id,f);
 for(const f of files){const old=unique.get(f.id);if(!old||(!old.classroomDrive&&f.classroomDrive)||(f.modifiedTime||'')>(old.modifiedTime||''))unique.set(f.id,f)}
 catalog.files=[...unique.values()].sort((a,b)=>(b.modifiedTime||'').localeCompare(a.modifiedTime||''));
 catalog.classroomCourses=courses.map(c=>({id:c.id,name:c.name,alternateLink:c.alternateLink||''}));
 catalog.lastGoogle=new Date().toISOString();
 try{await syncScheduleFromInventory()}catch(e){errors.push('Orario: '+e.message)}
 persist();
 let count=0;if(cfg.auto){const pending=catalog.files.filter(f=>supported(f)&&!failed.has(f.id)&&!db.projects.some(p=>p.cloudFile===f.id&&p.cloudVersion===f.modifiedTime));for(const f of pending.slice(0,10)){try{if(await importFile(f))count++}catch(e){failed.add(f.id);errors.push(f.name+': '+e.message)}}}
 drawCloud();status(courses.length+' corsi · '+catalog.files.length+' materiali e risorse · '+count+' nuovi progetti · '+errors.length+' segnalazioni'+(errors.length?' · '+errors.slice(0,3).join('; '):''));
}
function classroomLink(v){try{const u=new URL(v);return u.protocol==='https:'||u.protocol==='http:'?u.href:''}catch{return ''}}

function subjectGroup(v){
 const n=String(v||'').toLowerCase();
 if(/lettere|italiano|storia/.test(n))return 'lettere';
 if(/progett|statica/.test(n))return 'progettazione';
 if(/geoped|estimo|g\.e\.e/.test(n))return 'gee';
 if(/english|inglese/.test(n))return 'inglese';
 if(/cantier/.test(n))return 'cantiere';
 if(/matemat/.test(n))return 'matematica';
 if(/topograf/.test(n))return 'topografia';
 return n;
}
let showAllSources=false;
function renderSourceCloud(){
 const host=el('#sourceCloud');if(!host||project().step!==0)return;
 const p=project(),group=subjectGroup(p.subject),all=catalog.files||[];
 const matching=all.map((f,i)=>({f,i})).filter(({f})=>showAllSources||subjectGroup(subject(f.course))===group);
 const day=new Intl.DateTimeFormat('it-IT',{weekday:'long',timeZone:'Europe/Rome'}).format(new Date());
 const dateKey=new Intl.DateTimeFormat('sv-SE',{year:'numeric',month:'2-digit',day:'2-digit',timeZone:'Europe/Rome'}).format(new Date());
 const sch=catalog.schedule,valid=sch?.weekStart&&sch?.weekEnd&&dateKey>=sch.weekStart&&dateKey<=sch.weekEnd;
 const today=valid?(sch.slots||[]).filter(r=>r[0].toLowerCase().startsWith(day.toLowerCase())):[];
 const local=db.projects.filter(q=>q.cloudFile&&subjectGroup(q.subject)===group);
 host.innerHTML='<div class="row"><div><strong>CLASSROOM · TUTTI I MATERIALI</strong><p class="note">'+safe(gToken?(schoolMode?'Classroom scolastico collegato: ':'Google personale collegato: ')+connectedEmail:catalog.lastGoogle?'Catalogo locale · riconnetti per scaricare nuovi materiali':'Google personale non ancora collegato in questo browser')+'</p></div><button type="button" class="primary" data-source-action="connect" '+(busy?'disabled':'')+'>'+(gToken?'Aggiorna fonti':'Connetti Google personale')+'</button></div>'+
 '<div class="row"><label>Account Google scolastico <input id="sourceSchool" type="email" autocomplete="email" value="'+safe(cfg.schoolEmail||'')+'" placeholder="Email dell’istituto" '+(busy?'disabled':'')+'></label><button type="button" class="primary" data-source-action="school" '+(busy?'disabled':'')+'>'+(schoolMode&&gToken?'Aggiorna tutti i corsi':'Collega Google Classroom')+'</button><a href="https://classroom.google.com/" target="_blank" rel="noopener noreferrer">Apri Classroom originale</a></div>'+
 '<p class="note">Accesso diretto in sola lettura ai corsi e ai materiali consentiti dall’istituto. Se Google blocca il consenso, l’accesso deve essere autorizzato nel progetto OAuth esistente. Scuola Audio resta disponibile.</p>'+
 '<div class="row"><label>Account Google personale <input id="sourceAccount" type="email" autocomplete="email" value="'+safe(cfg.account||'')+'" placeholder="nome@gmail.com" '+(busy?'disabled':'')+'></label><button type="button" data-source-action="choose" '+(busy?'disabled':'')+'>Scegli account Google</button></div>'+
 '<p class="note" role="status">'+safe(busy?'Sincronizzazione in corso…':inlineStatus||(!catalog.lastGoogle?'Accedi con il tuo account Google personale già autorizzato. L’inventario è condiviso in sola lettura.':'Ultima lettura: '+catalog.lastGoogle))+'</p>'+
 '<div class="source-schedule"><b>Orario 2S CAT</b> '+(valid?(today.length?today.map(r=>'<span>'+safe(r[1])+'–'+safe(r[2])+' · '+safe(r[3])+'</span>').join(''):'<span>Nessuna lezione oggi.</span>'):(sch?'<span>Ultima settimana disponibile: '+safe(sch.weekStart||sch.name)+' – '+safe(sch.weekEnd||'')+' (non valida per oggi).</span>':'<span>Disponibile dopo il collegamento.</span>'))+(sch?'<button type="button" data-source-action="schedule">PDF orario</button>':'')+'</div>'+
 '<div class="row"><b>'+safe(showAllSources?'Tutte le materie':p.subject)+' · '+matching.length+' materiali nel catalogo</b><label class="cloudcheck"><input type="checkbox" id="sourceAll" '+(showAllSources?'checked':'')+'> Tutte le materie</label></div>'+
 (matching.length?'<div class="source-list">'+matching.map(({f,i})=>{const q=db.projects.find(q=>q.cloudFile===f.id&&q.cloudVersion===f.modifiedTime);const date=(f.modifiedTime||'').slice(0,10);return '<div class="cloudfile"><div><b>'+safe(f.name)+'</b><small>'+safe(f.lesson||f.course)+' · '+safe(date)+'</small></div><div>'+(q?'<button type="button" data-source-index="'+i+'" '+(busy?'disabled':'')+'>Apri lezione</button>':supported(f)?'<button type="button" data-source-index="'+i+'" '+((!gToken&&!f.inlineText)||busy?'disabled':'')+'>Apri e importa</button>':'<span class="note">Formato non importabile</span>')+(classroomLink(f.webViewLink)?' <a href="'+safe(classroomLink(f.webViewLink))+'" target="_blank" rel="noopener noreferrer">Originale</a>':'')+'</div></div>'}).join('')+'</div>':'<p class="note">'+safe(all.length?'Nessun allegato corrispondente alla materia selezionata.':'Il catalogo non è ancora stato sincronizzato.')+'</p>')+
 (local.length?'<details><summary>Lezioni salvate offline · '+local.length+'</summary>'+local.map(q=>'<div class="cloudfile"><b>'+safe(q.name)+'</b><button type="button" data-source-project="'+safe(q.id)+'">Apri</button></div>').join('')+'</details>':'')+
 '<p class="note">I progetti già compilati non vengono sovrascritti. Il caricamento manuale qui sotto è solo un’alternativa.</p>';
}
function openSourceProject(q){if(!q)return;stopSpeech();inverse=false;db.current=q.id;render();}
document.addEventListener('change',e=>{if(e.target.id==='sourceSchool'){const v=e.target.value.trim().toLowerCase();if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)){e.target.setCustomValidity('Indirizzo scolastico non valido.');e.target.reportValidity();return}e.target.setCustomValidity('');cfg.schoolEmail=v;persist()}else if(e.target.id==='sourceAccount'){const value=e.target.value.trim().toLowerCase();if(!/^[^\s@]+@gmail\.com$/i.test(value)){e.target.setCustomValidity('Inserisci un account Gmail personale.');e.target.reportValidity();return}e.target.setCustomValidity('');if(cfg.account!==value){gToken=null;connectedEmail='';cfg.account=value;persist()}}else if(e.target.id==='sourceAll'){showAllSources=e.target.checked;renderSourceCloud()}else if(e.target.id==='subject'){showAllSources=false;renderSourceCloud()}});
document.addEventListener('click',e=>{
 const b=e.target.closest('#sourceCloud button');if(!b)return;
 if(b.dataset.sourceAction==='school'){run(schoolMode&&gToken&&connectedEmail===cfg.schoolEmail?syncClassroom:schoolLogin);return}
 if(b.dataset.sourceAction==='choose'){run(googleLogin);return}
 if(b.dataset.sourceAction==='connect'){if(gToken)run(schoolMode?syncClassroom:syncGoogle);else run(googleLogin);return}
 if(b.dataset.sourceAction==='schedule'){schedule().catch(report);return}
 if(b.dataset.sourceProject){openSourceProject(db.projects.find(q=>q.id===b.dataset.sourceProject));return}
 if(b.dataset.sourceIndex!==undefined)run(async()=>{const f=catalog.files[Number(b.dataset.sourceIndex)];if(!f)throw Error('Materiale non disponibile.');let q=db.projects.find(q=>q.cloudFile===f.id&&q.cloudVersion===f.modifiedTime);if(!q){await importFile(f);q=db.projects.find(q=>q.cloudFile===f.id&&q.cloudVersion===f.modifiedTime)}if(!q)throw Error('Importazione non riuscita.');openSourceProject(q);status('Lezione aperta: '+f.name);});
});
window.atlanteSourceCloud=renderSourceCloud;

init();renderSourceCloud();
})();
