/* Atlante Cloud — read-only sources. No credentials in source or backups. */
(() => {
'use strict';
const ck='atlante.cloud.config.v1', mk='atlante.cloud.catalog.v1';
const read=(k,f)=>{try{return JSON.parse(localStorage.getItem(k))||f}catch{return f}};
let cfg=read(ck,{google:'',microsoft:'',folders:[],auto:true}), catalog=read(mk,{folders:[],files:[],schedule:null,imported:{},lastGoogle:'',lastMail:''});
if(!cfg.google&&location.origin==='https://josephsocialmedia2-spec.github.io')cfg.google="329979188953-pp3odbtatu7hen8pni86grui0bevt8dg.apps.googleusercontent.com";
const setup=new URLSearchParams(location.hash.slice(1));const account=setup.get('account'),inventory=setup.get('inventory');if(account&&/^[^\s@]+@gmail\.com$/i.test(account)&&inventory&&/^[\w-]{15,}$/.test(inventory)){cfg.account=account;cfg.inventory=inventory;localStorage.setItem(ck,JSON.stringify(cfg));history.replaceState(null,'',location.pathname+location.search)}
const schoolHint=setup.get('school');if(schoolHint&&/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(schoolHint)){cfg.schoolEmail=schoolHint.trim().toLowerCase();localStorage.setItem(ck,JSON.stringify(cfg));history.replaceState(null,'',location.pathname+location.search)}
const schoolClientId="941671828786-a04cjvdimca8tr8a5nkg7sr76vomh8uo.apps.googleusercontent.com";
let schoolMode=false;
let gToken=null,mToken=null,mRefresh=null,mExpiry=0, busy=false, opened=false;const failed=new Set();
const gbase='https://www.googleapis.com/drive/v3', mbase='https://graph.microsoft.com/v1.0', redirect=location.origin+location.pathname;
const safe=(v)=>esc(v), el=(s)=>document.querySelector(s);
function persist(){localStorage.setItem(ck,JSON.stringify(cfg));localStorage.setItem(mk,JSON.stringify(catalog));window.atlanteStudy?.render();window.atlantePrep?.status();window.atlanteBank?.render()}
let inlineStatus='';const status=(s)=>{inlineStatus=s;const a=el('#cloudStatus');if(a)a.textContent=s;renderSourceCloud();if(!opened)notify(s)};
function report(e){status(e.message||String(e))}
async function req(url,token,raw=false){const u=new URL(url);if(!['www.googleapis.com','sheets.googleapis.com','classroom.googleapis.com','graph.microsoft.com'].includes(u.hostname)||u.protocol!=='https:')throw Error('Destinazione API non autorizzata.');const r=await fetch(url,{headers:{Authorization:'Bearer '+token},cache:'no-store',signal:AbortSignal.timeout(60000)});if(r.status===401&&['www.googleapis.com','sheets.googleapis.com','classroom.googleapis.com'].includes(u.hostname))gToken=null;if(!r.ok){let detail='';try{const e=await r.json();const reason=e?.error?.details?.find(d=>d.reason)?.reason||e?.error?.errors?.[0]?.reason||'';detail=reason==='SERVICE_DISABLED'||reason==='accessNotConfigured'?' · API non abilitata nel progetto Google Cloud':reason==='ACCESS_TOKEN_SCOPE_INSUFFICIENT'||reason==='insufficientPermissions'?' · permessi OAuth insufficienti':reason?' · '+String(reason).slice(0,100):''}catch{}throw Error(`Fonte cloud: HTTP ${r.status}${detail|| (r.status===401?' · riconnetti l’account':r.status===403?' · verifica i permessi':'')}`)}return raw?r.blob():r.json()}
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
function supported(f){return !f.external&&(['application/pdf','text/plain','text/markdown','application/vnd.google-apps.document','application/vnd.google-apps.presentation','image/png','image/jpeg','image/webp','image/tiff'].includes(f.mimeType)||/\.(pdf|txt|md)$/i.test(f.name)||!!f.inlineText||f.classroomDrive===true)}
async function downloadDrive(f){if(f.mimeType==='application/vnd.google-apps.document')return req(gbase+'/files/'+encodeURIComponent(f.id)+'/export?mimeType=text%2Fplain',gToken,true);if(f.mimeType==='application/vnd.google-apps.presentation')return req(gbase+'/files/'+encodeURIComponent(f.id)+'/export?mimeType=application%2Fpdf',gToken,true);return req(gbase+'/files/'+encodeURIComponent(f.id)+'?alt=media',gToken,true)}
async function importFile(f){if(!gToken&&!f.inlineText)throw Error('Connetti Google per importare il documento.');if(!supported(f))throw Error('Formato non importabile come testo; aprilo in Drive.');if(f.classroomDrive&&f.mimeType==='unknown'){const m=await req(gbase+'/files/'+encodeURIComponent(f.id)+'?fields=id,name,mimeType,size,webViewLink',gToken);f={...f,...m,classroomDrive:false};if(!supported(f))throw Error('Formato originale non convertibile in testo: usa il collegamento Originale.');}if(Number(f.size)>20*1024*1024)throw Error('File oltre il limite di 20 MB.');if(db.projects.some(p=>p.cloudFile===f.id&&p.cloudVersion===f.modifiedTime))return false;let b;try{b=f.inlineText?new Blob([f.inlineText],{type:'text/plain'}):await downloadDrive(f)}catch(e){if(/HTTP (403|404)/.test(e.message))throw Error('Allegato non accessibile dall’account attivo. Apri Originale con l’account scolastico; i permessi del docente non vengono modificati.');throw e}if(b.size>20*1024*1024)throw Error('File oltre il limite di 20 MB.');const image=/^image\//.test(f.mimeType);const text=image?'':(f.mimeType==='application/pdf'||f.mimeType==='application/vnd.google-apps.presentation'||/\.pdf$/i.test(f.name))?await pdfText(b):await b.text();const scan=!text.trim();if(scan&&!(image||f.mimeType==='application/pdf'||/\.pdf$/i.test(f.name)))throw Error('Documento privo di testo.');const p=fresh(f.name,subject(f.course));p.source=text;p.filename=f.name;p.cloudFile=f.id;p.cloudScan=scan;if(image||f.mimeType==='application/pdf'||f.mimeType==='application/vnd.google-apps.presentation'||/\.pdf$/i.test(f.name)){p.cloudMime=f.mimeType;p.cloudPdfKey='pdf:'+f.id+':'+f.modifiedTime;await pdfStore(b,p.cloudPdfKey);}p.cloudVersion=f.modifiedTime;p.cloudURL=f.webViewLink||'';analyzeProjectC(p,true);db.projects.push(p);try{if(!save())throw Error('Archivio locale indisponibile');await window.atlanteProjectStore?.flush()}catch(e){db.projects.pop();save();throw Error('ARCHIVIO: '+e.message)}persist();return true}
async function walk(id,course,seen){if(seen.has(id))return [];seen.add(id);const items=await driveList(`'${id.replace(/'/g,"\\'")}' in parents and trashed = false`);const out=[];for(const f of items){if(f.mimeType===folderType)out.push(...await walk(f.id,course,seen));else if(f.shortcutDetails?.targetId){const t=await req(gbase+'/files/'+encodeURIComponent(f.shortcutDetails.targetId)+'?fields=id,name,mimeType,modifiedTime,size,webViewLink',gToken);if(t.mimeType===folderType)out.push(...await walk(t.id,course,seen));else out.push({...t,course})}else out.push({...f,course})}return out}
async function lookupInventory(){if(cfg.inventory){const r=await req(gbase+'/files/'+encodeURIComponent(cfg.inventory)+'?fields=id,name,mimeType,trashed',gToken);if(r.trashed||r.mimeType!=='application/vnd.google-apps.spreadsheet'||!String(r.name).includes('Inventario OCME 2S CAT'))throw Error('Inventario scolastico non valido.');return [r]}return driveList("name contains 'Inventario OCME 2S CAT' and mimeType = 'application/vnd.google-apps.spreadsheet' and trashed = false")}
function inventoryCatalog(courseRows,resourceRows,attachmentRows){
 const kinds={MATERIALE:'courseWorkMaterials',COMPITO:'courseWork',ANNUNCIO:'announcements'};
 const courses=courseRows.filter(r=>r[0]&&r[1]).map(r=>({id:String(r[0]),name:String(r[1]),section:String(r[2]||''),courseState:String(r[4]||''),alternateLink:String(r[5]||''),inventory:true}));
 const byCourse=new Map(courses.map(c=>[c.id,c])),posts=new Map(),files=[];
 for(const r of resourceRows){const kind=kinds[r[3]],cid=String(r[2]||''),itemId=String(r[0]||'').split('|').at(-1);if(!kind||!cid||!itemId)continue;
  const course=byCourse.get(cid)||{id:cid,name:String(r[1]||'Altro'),inventory:true};if(!byCourse.has(cid)){courses.push(course);byCourse.set(cid,course)}
  const postId='classroom:'+cid+':'+kind+':'+itemId,title=String(r[4]||'Materiale Classroom'),version=String(r[9]||r[8]||''),ref={id:cid,name:course.name,kind,postId,title,topicName:String(r[6]||'')};
  posts.set(String(r[0]),{course,kind,postId,title,version,ref});
  const inlineText=[r[4],r[5]].filter(Boolean).join('\n\n');
  if(inlineText.trim())files.push({id:postId,name:title,course:course.name,courseId:cid,courseRefs:[ref],modifiedTime:version,mimeType:'text/plain',inlineText,lesson:kind,webViewLink:course.alternateLink||'',inventory:true});
 }
 for(const r of attachmentRows){const post=posts.get(String(r[1]));if(!post)continue;const {course,postId,version,ref,title}=post;const name=String(r[6]||r[4]||'Allegato'),url=String(r[8]||''),drive=r[5]==='GOOGLE DRIVE'&&r[7];
  const mimeType=drive?(/\.pdf$/i.test(name)?'application/pdf':/\.(txt|md)$/i.test(name)?'text/plain':/docs\.google\.com\/document\//.test(url)?'application/vnd.google-apps.document':/docs\.google\.com\/presentation\//.test(url)?'application/vnd.google-apps.presentation':'unknown'):'external';
  files.push({id:drive?String(r[7]):postId+':inventory:'+String(r[0]),name,course:course.name,courseId:course.id,courseRefs:[ref],modifiedTime:version,mimeType,classroomDrive:!!drive,external:!drive,lesson:title,webViewLink:url||(drive?'https://drive.google.com/open?id='+encodeURIComponent(String(r[7])):course.alternateLink||''),inventory:true});
 }
 return {courses,files,posts:[...posts.values()].map(x=>x.ref)};
}
async function inventoryFiles(){
 const hits=await lookupInventory();if(!hits.length){catalog.inventoryRead='Inventario non trovato';return []}
 const base='https://sheets.googleapis.com/v4/spreadsheets/'+encodeURIComponent(hits[0].id)+'/values/';
 const [course,resources,att]=await Promise.all(['CORSI!A2:J','RISORSE!A2:J','ALLEGATI!A2:J'].map(s=>req(base+encodeURIComponent(s),gToken)));
 const result=inventoryCatalog(course.values||[],resources.values||[],att.values||[]);
 catalog.inventoryCourses=result.courses;catalog.inventoryPosts=result.posts;catalog.inventoryRead=new Date().toISOString();
 return result.files;
}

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

async function syncGoogle(){if(!gToken)throw Error('Connetti Google.');let roots=[],folderErrors=[];try{roots=await driveList("name = 'Classroom' and mimeType = '"+folderType+"' and trashed = false")}catch(e){folderErrors.push(e.message)}const folders=[];for(const root of roots)try{folders.push(...(await driveList(`'${root.id}' in parents and mimeType = '${folderType}' and trashed = false`)))}catch(e){folderErrors.push(e.message)}catalog.folders=folders;if(!cfg.initialized){cfg.folders=folders.filter(f=>isCurrent(f.name)||/Lettere 2S AFM|Welcome to your new English Class! 2 CAT S/i.test(f.name)).map(f=>f.id);cfg.initialized=true;}const files=[], errors=[...folderErrors];try{files.push(...await inventoryFiles())}catch(e){errors.push('Inventario: '+e.message)}for(const f of folders.filter(f=>cfg.folders.includes(f.id)))try{files.push(...await walk(f.id,f.name,new Set()))}catch(e){errors.push(f.name+': '+e.message)}catalog.files=mergeClassroomFiles(files).sort((a,b)=>(b.modifiedTime||'').localeCompare(a.modifiedTime||''));try{await syncScheduleFromInventory()}catch(e){errors.push('Orario: '+e.message)}catalog.lastGoogle=new Date().toISOString();persist();let count=0;if(cfg.auto){failed.clear();const pending=catalog.files.filter(f=>supported(f)&&!failed.has(f.id)&&!db.projects.some(p=>p.cloudFile===f.id&&p.cloudVersion===f.modifiedTime));for(const f of pending){try{if(await importFile(f))count++}catch(e){failed.add(f.id);errors.push(f.name+': '+e.message)}}}drawCloud();status(`${catalog.files.length} materiali rilevati · ${count} nuovi progetti · ${errors.length} problemi${errors.length?' · '+errors.slice(0,3).join('; '):''}`)}
const base64url=b=>btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
async function microsoftLogin(){if(!cfg.microsoft)throw Error('Inserisci l’Application (client) ID Microsoft.');const popup=window.open('about:blank','atlante-ms','popup,width=560,height=690');if(!popup)throw Error('Consenti i popup per accedere a Hotmail.');const verifier=base64url(crypto.getRandomValues(new Uint8Array(48))),state=base64url(crypto.getRandomValues(new Uint8Array(24))),challenge=base64url(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(verifier)));sessionStorage.setItem('atlante.microsoft.pkce',JSON.stringify({verifier,state,client:cfg.microsoft}));const p=new URLSearchParams({client_id:cfg.microsoft,response_type:'code',redirect_uri:redirect,response_mode:'query',scope:'https://graph.microsoft.com/Mail.Read offline_access',state,code_challenge:challenge,code_challenge_method:'S256',prompt:'select_account'});popup.location.href='https://login.microsoftonline.com/consumers/oauth2/v2.0/authorize?'+p;status('Completa l’accesso Microsoft nella finestra aperta.');}
async function tokenExchange(fields){const r=await fetch('https://login.microsoftonline.com/consumers/oauth2/v2.0/token',{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body:new URLSearchParams(fields),cache:'no-store'});const d=await r.json();if(!r.ok||!d.access_token)throw Error(d.error_description||d.error||'Accesso Microsoft non riuscito');mToken=d.access_token;mRefresh=d.refresh_token||mRefresh;mExpiry=Date.now()+Number(d.expires_in||3600)*1000}
async function oauthReturn(query){const p=new URLSearchParams(query||location.search);if(!p.has('code')&&!p.has('error'))return;if(!query&&window.opener&&p.has('state')){window.opener.postMessage({type:'atlante-ms-callback',query:location.search},location.origin);history.replaceState(null,'',redirect);window.close();return;}const raw=sessionStorage.getItem('atlante.microsoft.pkce');if(!raw)return;sessionStorage.removeItem('atlante.microsoft.pkce');history.replaceState(null,'',redirect);const saved=JSON.parse(raw);if(p.get('state')!==saved.state)throw Error('Stato OAuth non valido.');if(p.has('error'))throw Error(p.get('error_description')||p.get('error'));await tokenExchange({client_id:saved.client,grant_type:'authorization_code',code:p.get('code'),code_verifier:saved.verifier,redirect_uri:redirect,scope:'https://graph.microsoft.com/Mail.Read offline_access'});openCloud();await syncMail()}
async function mailToken(){if(mToken&&Date.now()<mExpiry-60000)return mToken;if(!mRefresh)throw Error('Connetti Hotmail.');await tokenExchange({client_id:cfg.microsoft,grant_type:'refresh_token',refresh_token:mRefresh,scope:'https://graph.microsoft.com/Mail.Read offline_access'});return mToken}
function dbOpen(){return new Promise((res,rej)=>{const r=indexedDB.open('atlante-cloud-files',1);r.onupgradeneeded=()=>r.result.createObjectStore('files');r.onsuccess=()=>res(r.result);r.onerror=()=>rej(r.error)})}
async function pdfStore(blob,key='schedule'){const d=await dbOpen();try{await new Promise((res,rej)=>{const t=d.transaction('files','readwrite');t.objectStore('files').put(blob,key);t.oncomplete=res;t.onerror=()=>rej(t.error)})}finally{d.close()}}
async function pdfGet(key='schedule'){const d=await dbOpen();try{return await new Promise((res,rej)=>{const r=d.transaction('files').objectStore('files').get(key);r.onsuccess=()=>res(r.result);r.onerror=()=>rej(r.error)})}finally{d.close()}}
async function syncMail(){const token=await mailToken();const q=new URLSearchParams({'$filter':"receivedDateTime ge "+new Date(Date.now()-60*86400000).toISOString()+" and from/emailAddress/address eq 'seralegalilei@itcgalilei.edu.it'",'$select':'id,subject,receivedDateTime,hasAttachments,from','$top':'100','$orderby':'receivedDateTime desc'});let url=mbase+'/me/messages?'+q, found=null;while(url&&!found){const r=await req(url,token);found=(r.value||[]).find(m=>m.from?.emailAddress?.address?.toLowerCase()==='seralegalilei@itcgalilei.edu.it'&&m.hasAttachments&&/orario/i.test(m.subject));url=r['@odata.nextLink']}if(!found)throw Error('Nessun orario recente trovato.');const a=await req(mbase+'/me/messages/'+encodeURIComponent(found.id)+'/attachments?$select=id,name,contentType,isInline',token);const f=(a.value||[]).find(x=>!x.isInline&&/\.pdf$/i.test(x.name)&&/orario/i.test(x.name));if(!f)throw Error('Messaggio trovato, ma allegato orario PDF assente.');if(catalog.schedule?.name===f.name&&catalog.schedule?.date===found.receivedDateTime&&await pdfGet()){catalog.lastMail=new Date().toISOString();persist();drawCloud();status('Orario già aggiornato.');return}const blob=await req(mbase+'/me/messages/'+encodeURIComponent(found.id)+'/attachments/'+encodeURIComponent(f.id)+'/$value',token,true);await pdfStore(blob);let slots=[];try{slots=await scheduleSlots(blob)}catch{}catalog.schedule={name:f.name,subject:found.subject,date:found.receivedDateTime,slots};catalog.lastMail=new Date().toISOString();persist();drawCloud();status(slots.length?'Orario 2S CAT aggiornato e salvato offline.':'Orario salvato offline. Griglia non riconosciuta: apri il PDF originale.')}
function drawCloud(){if(!opened||!el('#cloudBody'))return;const folderItems=catalog.folders.map(f=>`<label class="cloudcheck"><input type="checkbox" data-folder="${safe(f.id)}" ${cfg.folders.includes(f.id)?'checked':''}> ${safe(f.name)}</label>`).join('');const files=catalog.files.map((f,i)=>`<div class="cloudfile"><div><b>${safe(f.name)}</b><small>${safe(f.course)} · ${safe((f.modifiedTime||'').slice(0,10))}</small></div><div>${supported(f)?`<button data-cloud-import="${i}" ${db.projects.some(p=>p.cloudFile===f.id&&p.cloudVersion===f.modifiedTime)?'disabled':''}>${db.projects.some(p=>p.cloudFile===f.id&&p.cloudVersion===f.modifiedTime)?'Importato':'Importa'}</button>`:''}${f.webViewLink&&/^https:\/\/(drive|docs)\.google\.com\//.test(f.webViewLink)?` <a href="${safe(f.webViewLink)}" target="_blank" rel="noopener noreferrer">Drive</a>`:''}</div></div>`).join('');el('#cloudBody').innerHTML=`<div class="cloudgrid"><section class="card"><h3>Google Drive / Classroom</h3><button data-cloud="verify">Verifica connessioni Google e Microsoft</button><p class="note">Una cache locale non è una sessione OAuth valida. La verifica interroga le API senza importare documenti.</p><label>Account Google scolastico<input id="cloudSchool" type="email" value="${safe(cfg.schoolEmail||'')}"></label><button data-cloud="school">${schoolMode&&gToken?'Riconnetti Classroom':'Connetti Classroom'}</button><label>Client ID Google<input id="cloudG" value="${safe(cfg.google)}" placeholder="…apps.googleusercontent.com"></label><button data-cloud="google">${gToken?'Riconnetti':'Connetti Google'}</button> <button data-cloud="gSync" ${gToken?'':'disabled'}>Sincronizza</button><p class="note">Ultima lettura: ${safe(catalog.lastGoogle||'mai')}</p><details ${folderItems?'':'open'}><summary>Cartelle dei corsi (${catalog.folders.length}) · inventario ALLEGATI incluso</summary>${folderItems||'<p>Connetti Google per rilevare i corsi.</p>'}<button data-cloud="gSync" ${gToken?'':'disabled'}>Aggiorna corsi selezionati</button></details><label class="cloudcheck"><input type="checkbox" id="cloudAuto" ${cfg.auto?'checked':''}> Importa automaticamente tutti i materiali testuali accessibili</label></section><section class="card"><h3>Orario 2S CAT · Hotmail via inventario</h3><details><summary>Connessione diretta Microsoft (opzionale)</summary><label>Application ID Microsoft<input id="cloudM" value="${safe(cfg.microsoft||'')}"></label><button data-cloud="microsoft">${mToken?'Riconnetti Microsoft':'Connetti Microsoft'}</button><button data-cloud="mSync" ${mToken||mRefresh?'':'disabled'}>Sincronizza Hotmail</button><a href="https://outlook.live.com/mail/" target="_blank" rel="noopener noreferrer">Apri Hotmail originale ↗</a></details><button data-cloud="sheetSchedule" ${gToken?'':'disabled'}>Aggiorna orario</button><p class="note">Orario scolastico letto dal foglio ATLANTE_ORARIO già collegato a Google. Nessun Client ID Microsoft richiesto.</p><p class="note">Ultima lettura: ${safe(catalog.lastMail||'mai')}</p>${catalog.schedule?`<p><b>${safe(catalog.schedule.name)}</b></p><p class="note">Ricevuto: ${safe(catalog.schedule.date||'')}</p>${Array.isArray(catalog.schedule.slots)?'<div class="cloudslots">'+catalog.schedule.slots.map(r=>'<div><b>'+safe(r[0])+'</b> · '+safe(r[1])+'–'+safe(r[2])+' · '+safe(r[3])+'</div>').join('')+'</div>':''}<button data-cloud="schedule">Apri orario PDF offline</button>`:'<p>Collega Google per importare l’orario verificato.</p>'}</section></div><section class="card"><h3>Materiali disponibili (${catalog.files.length})</h3><div class="cloudcatalog">${files||'<p>Ancora nessun materiale sincronizzato.</p>'}</div></section><p class="note">Accesso in sola lettura. I token restano in memoria; i progetti e l’orario restano sul dispositivo. I file aggiornati diventano nuove versioni, senza sovrascrivere il lavoro precedente.</p>`}
function openCloud(){opened=true;if(!el('#cloudDialog').open)el('#cloudDialog').showModal();drawCloud()}
function config(){const g=el('#cloudG'),m=el('#cloudM');if(g)cfg.google=g.value.trim();if(m)cfg.microsoft=m.value.trim();const school=el('#cloudSchool');if(school){const v=school.value.trim().toLowerCase();if(v!==String(cfg.schoolEmail||'')){if(schoolMode){gToken=null;connectedEmail='';schoolMode=false}cfg.schoolEmail=v}}persist()}
async function run(fn){if(busy)return;busy=true;renderSourceCloud();try{config();await fn()}catch(e){report(e)}finally{busy=false;renderSourceCloud()}}
async function schedule(key='schedule'){const b=await pdfGet(key);if(!b)throw Error('Orario non disponibile offline.');const u=URL.createObjectURL(new Blob([b],{type:'application/pdf'}));const a=document.createElement('a');a.href=u;a.target='_blank';a.rel='noopener';a.click();setTimeout(()=>URL.revokeObjectURL(u),120000)}
async function tick(){if(!navigator.onLine||busy||(!gToken&&!mToken))return;await run(async()=>{if(gToken)try{await (schoolMode?syncClassroom:syncGoogle)()}catch(e){report(e)}if(mToken)try{await syncMail()}catch(e){report(e)}})}
async function seedLocal(){if(location.search||!['localhost','127.0.0.1'].includes(location.hostname)||localStorage.getItem('atlante.seed.20261201'))return;try{const r=await fetch('./privato/manifest.json',{cache:'no-store'});if(!r.ok)return;const d=await r.json();if(d.version!==1)return;if(d.schedule&&!catalog.schedule){const b=await fetch('./privato/orario.pdf').then(r=>{if(!r.ok)throw Error('Orario iniziale assente');return r.blob()});await pdfStore(b);catalog.schedule=d.schedule;catalog.lastMail=d.schedule.date;}for(const f of d.files||[]){if(db.projects.some(p=>p.cloudFile===f.id))continue;const b=await fetch('./privato/'+f.local).then(r=>{if(!r.ok)throw Error('Materiale iniziale assente');return r.blob()});const text=await pdfText(b);const p=fresh(f.name,subject(f.course));p.source=text;p.filename=f.name;p.cloudFile=f.id;p.cloudVersion=f.modifiedTime;p.cloudScan=!text.trim();p.cloudPdfKey='pdf:'+f.id+':'+f.modifiedTime;await pdfStore(b,p.cloudPdfKey);analyzeProjectC(p,true);db.projects.push(p);if(!save()){db.projects.pop();throw Error('Memoria locale piena');}if(!project().source&&db.projects.length===2)db.current=p.id;}persist();localStorage.setItem('atlante.seed.20261201','1');render();drawCloud();notify('Materiale iniziale e orario scolastico disponibili offline.')}catch(e){report(e)}}
function init(){const b=document.createElement('button');b.id='cloudBtn';b.textContent='Fonti cloud';el('.tools').prepend(b);const d=document.createElement('dialog');d.id='cloudDialog';d.innerHTML='<div class="row"><h2>Sincronizzazione fonti scolastiche</h2><button id="cloudClose">Chiudi</button></div><p id="cloudStatus" role="status">Collega il Gmail personale: materiali e orario dalla stessa fonte. Aggiornamento ogni 15 minuti mentre Atlante è aperto.</p><div id="cloudBody"></div>';document.body.append(d);b.onclick=()=>{openCloud();if(navigator.onLine&&!window.google?.accounts?.oauth2&&!document.querySelector('script[data-gis]')){const s=document.createElement('script');s.dataset.gis='1';s.src='https://accounts.google.com/gsi/client';s.async=true;document.head.append(s)}};el('#cloudClose').onclick=()=>d.close();d.addEventListener('close',()=>{opened=false;render()});d.addEventListener('change',e=>{if(e.target.dataset.folder){const x=e.target.dataset.folder;cfg.folders=e.target.checked?[...new Set([...cfg.folders,x])]:cfg.folders.filter(v=>v!==x)}if(e.target.id==='cloudAuto')cfg.auto=e.target.checked;config()});d.addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;const a=b.dataset.cloud;if(b.dataset.cloudImport!==undefined)run(async()=>{const f=catalog.files[+b.dataset.cloudImport];await importFile(f);const q=db.projects.find(p=>p.cloudFile===f.id&&p.cloudVersion===f.modifiedTime);if(q){openSourceProject(q);d.close();status(q.source.trim()?'Prima lettura: '+f.name:'PDF senza testo: '+f.name)}});else if(a==='verify')run(verifyCloudConnections);else if(a==='school')run(schoolLogin);else if(a==='google')run(googleLogin);else if(a==='gSync')run(schoolMode?syncClassroom:syncGoogle);else if(a==='sheetSchedule')run(async()=>{await syncScheduleFromInventory();status('Orario aggiornato dall’inventario scolastico.');});else if(a==='microsoft')run(microsoftLogin);else if(a==='mSync')run(syncMail);else if(a==='schedule')run(()=>schedule())});window.addEventListener('online',tick);setInterval(tick,15*60*1000);window.addEventListener('message',e=>{if(e.origin===location.origin&&e.data?.type==='atlante-ms-callback')oauthReturn(e.data.query).catch(report)});oauthReturn().catch(report);seedLocal()}
document.addEventListener('click',e=>{if(e.target.closest('[data-cloud-pdf]'))schedule(project().cloudPdfKey).catch(report)});


const classroomBase='https://classroom.googleapis.com/v1';
const classroomScopes=['drive.readonly','spreadsheets.readonly','classroom.courses.readonly','classroom.coursework.me.readonly','classroom.courseworkmaterials.readonly','classroom.announcements.readonly'].map(x=>'https://www.googleapis.com/auth/'+x);
async function schoolLogin(){
 const expected=String(cfg.schoolEmail||'').trim().toLowerCase();
 if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(expected))throw Error('Inserisci l’indirizzo Google scolastico.');
 if(!schoolClientId)throw Error('Client ID scolastico non disponibile.');
 if(!window.google?.accounts?.oauth2)await new Promise((ok,no)=>{const script=document.createElement('script');script.src='https://accounts.google.com/gsi/client';script.onload=ok;script.onerror=()=>no(Error('Google Identity non raggiungibile.'));document.head.append(script)});
 const candidate=await new Promise((ok,no)=>{
  const client=google.accounts.oauth2.initTokenClient({client_id:schoolClientId,login_hint:expected,include_granted_scopes:false,scope:classroomScopes.join(' '),callback:r=>{if(r.error)no(Error(r.error==='access_denied'?'Google non ha autorizzato l’account scolastico: verifica gli utenti di test e le regole dell’istituto.':r.error));else if(!r.access_token)no(Error('Google non ha restituito un token.'));else ok(r.access_token)},error_callback:e=>no(Error(e.type||'Autorizzazione interrotta'))});
  client.requestAccessToken({prompt:'select_account',login_hint:expected});
 });
 const identity=await req(gbase+'/about?fields=user(emailAddress)',candidate);
 if(String(identity.user?.emailAddress||'').trim().toLowerCase()!==expected)throw Error('Account diverso da quello scolastico configurato. Nessuna importazione.');
 // Confirm a real Classroom response before replacing a working connection.
 await req(classroomBase+'/courses?pageSize=1',candidate);
 gToken=candidate;connectedEmail=expected;schoolMode=true;
 failed.clear();status('Classroom autorizzato: '+expected);
 await syncClassroom();
}
async function classroomPages(path,key,params={},partial=false){
 const rows=[],seen=new Set();let pageToken;
 do{
  try{const q=new URLSearchParams({...params,pageSize:'100'});if(pageToken){if(seen.has(pageToken))throw Error('Paginazione ripetuta');seen.add(pageToken);q.set('pageToken',pageToken)}
   const r=await req(classroomBase+path+'?'+q,gToken);rows.push(...(r[key]||[]));pageToken=r.nextPageToken;
  }catch(e){if(!partial)throw e;return {rows,complete:false,error:String(e.message||e)}}
 }while(pageToken);
 return partial?{rows,complete:true,error:''}:rows;
}
function classroomEntries(course,kind,item){
 const version=item.updateTime||item.creationTime||'',postId='classroom:'+course.id+':'+kind+':'+item.id;
 const title=item.title||(kind==='announcements'?'Annuncio Classroom':'Materiale Classroom');
 const d=item.dueDate;let dueDate='';if(kind==='courseWork'&&d&&Number.isInteger(d.year)&&Number.isInteger(d.month)&&Number.isInteger(d.day)){const v=String(d.year).padStart(4,'0')+'-'+String(d.month).padStart(2,'0')+'-'+String(d.day).padStart(2,'0');const t=Date.parse(v+'T00:00:00Z');if(Number.isFinite(t)&&new Date(t).toISOString().slice(0,10)===v)dueDate=v;}
 const out=[];
 const description=[item.title,item.description,item.text].filter(Boolean).join('\n\n');
 if(description.trim())out.push({id:postId,name:title,course:course.name,modifiedTime:version,mimeType:'text/plain',inlineText:description,lesson:kind,webViewLink:item.alternateLink||course.alternateLink||''});
 for(const [i,m] of (item.materials||[]).entries()){
  const d=m.driveFile?.driveFile;
  if(d?.id){const name=d.title||'Documento Drive';let mimeType=/\.pdf$/i.test(name)?'application/pdf':/\.(txt|md)$/i.test(name)?'text/plain':/docs\.google\.com\/document\//.test(d.alternateLink||'')?'application/vnd.google-apps.document':/docs\.google\.com\/presentation\//.test(d.alternateLink||'')?'application/vnd.google-apps.presentation':'unknown';out.push({id:d.id,name,course:course.name,modifiedTime:version,mimeType,classroomDrive:true,lesson:title,webViewLink:d.alternateLink||'https://drive.google.com/open?id='+encodeURIComponent(d.id)});continue}
  const link=m.link||m.youtubeVideo||m.form;
  if(link){const url=link.url||link.alternateLink||link.formUrl||(m.youtubeVideo?.id?'https://www.youtube.com/watch?v='+encodeURIComponent(m.youtubeVideo.id):'');out.push({id:postId+':link:'+i,name:link.title||'Risorsa esterna',course:course.name,modifiedTime:version,mimeType:'external',external:true,lesson:title,webViewLink:/^https?:\/\//i.test(url)?url:item.alternateLink||course.alternateLink||''});continue}out.push({id:postId+':attachment:'+i,name:'Allegato di tipo non riconosciuto',course:course.name,modifiedTime:version,mimeType:'unknown',lesson:title,webViewLink:item.alternateLink||course.alternateLink||''});
 }
 if(!out.length)out.push({id:postId,name:title,course:course.name,modifiedTime:version,mimeType:'external',external:true,lesson:kind,webViewLink:item.alternateLink||course.alternateLink||''});
 return out.map(f=>({...f,courseId:String(course.id),courseRefs:[{id:String(course.id),name:course.name,kind,postId,title,topicId:String(item.topicId||''),dueDate}],api:true}));
}
function mergeClassroomFiles(files){
 const unique=new Map();
 for(const f of files){if(!f?.id)continue;const old=unique.get(f.id);if(!old){unique.set(f.id,{...f,courseRefs:[...(f.courseRefs||[])]});continue}
  const prefer=(!old.api&&f.api)||((!!old.api===!!f.api)&&((f.modifiedTime||'')>(old.modifiedTime||'')||(!old.classroomDrive&&f.classroomDrive)));
  const refs=new Map();for(const r of [...(old.courseRefs||[]),...(f.courseRefs||[])]){const k=JSON.stringify([r.id,r.kind,r.postId]),prior=refs.get(k)||{};refs.set(k,{...prior,...r,topicId:r.topicId||prior.topicId||'',topicName:r.topicName||prior.topicName||'',title:r.title||prior.title||'',dueDate:typeof r.dueDate==='string'?r.dueDate:prior.dueDate||''})}
  unique.set(f.id,{...(prefer?f:old),courseRefs:[...refs.values()]});
 }
 // Un unico collegamento esterno per URL nello stesso post, anche se proviene da API e inventario.
 const links=new Map();return [...unique.values()].filter(f=>{if(!f.external||!f.webViewLink)return true;const k=JSON.stringify([f.courseRefs?.[0]?.postId||f.course,f.webViewLink]);if(!links.has(k)){links.set(k,f);return true}return false});
}
function classroomAudit(courses,files,projects,apiLog,inventoryPosts){
 const imported=new Set(projects.map(p=>JSON.stringify([p.cloudFile,p.cloudVersion]))),out=[];
 for(const course of courses){const rs=files.filter(f=>f.courseRefs?.some(r=>r.id===course.id)||(!f.courseRefs?.length&&f.course===course.name));
  const kinds={};for(const kind of ['courseWorkMaterials','courseWork','announcements']){
   const known=new Set((inventoryPosts||[]).filter(r=>r.id===course.id&&r.kind===kind).map(r=>r.postId)),downloaded=new Set(),a=apiLog?.[course.id]?.[kind];
   for(const f of rs){for(const ref of f.courseRefs||[]){if(ref.id!==course.id||ref.kind!==kind)continue;known.add(ref.postId);if(imported.has(JSON.stringify([f.id,f.modifiedTime])))downloaded.add(ref.postId)}}
   kinds[kind]={api:a?.count??null,complete:a?.complete??null,error:a?.error||'',catalog:known.size,imported:downloaded.size,inventory:(inventoryPosts||[]).filter(r=>r.id===course.id&&r.kind===kind).length};
  }out.push({course,kinds,resources:rs.length,imported:rs.filter(f=>imported.has(JSON.stringify([f.id,f.modifiedTime]))).length,external:rs.filter(f=>f.external).length});
 }return out;
}

async function syncClassroom(){
 if(!gToken||!schoolMode)throw Error('Collega prima l’account scolastico.');
 const courseResult=await classroomPages('/courses','courses',{},true);
 const files=[],errors=[];let complete=courseResult.complete;
 if(!courseResult.complete)errors.push('Elenco corsi: '+courseResult.error);
 const courses=courseResult.rows,apiLog={};
 for(const c of courses){
  apiLog[String(c.id)]={};
  for(const [kind,key] of [['courseWorkMaterials','courseWorkMaterial'],['courseWork','courseWork'],['announcements','announcements']]){
   const result=await classroomPages('/courses/'+encodeURIComponent(c.id)+'/'+kind,key,{},true);
   apiLog[String(c.id)][kind]={count:result.rows.length,complete:result.complete,error:result.error};
   for(const item of result.rows)files.push(...classroomEntries(c,kind,item));
   if(!result.complete){complete=false;errors.push(c.name+' · '+kind+': '+result.error)}
  }
 }
 // Inventario privato: recupera anche testi, link e corsi storici; non sostituisce le autorizzazioni Drive.
 try{files.push(...await inventoryFiles())}catch(e){catalog.inventoryRead='Errore: '+e.message;errors.push('Inventario: '+e.message)}
 const courseMap=new Map((catalog.inventoryCourses||[]).map(c=>[String(c.id),{...c,api:false}]));
 if(!complete)for(const c of catalog.classroomCourses||[])if(!courseMap.has(String(c.id)))courseMap.set(String(c.id),{...c,api:false});
 for(const c of courses)courseMap.set(String(c.id),{...courseMap.get(String(c.id)),id:String(c.id),name:c.name,section:c.section||'',courseState:c.courseState||'',alternateLink:c.alternateLink||'',api:true});
 catalog.files=mergeClassroomFiles([...(complete?[]:catalog.files||[]),...files]).sort((a,b)=>(b.modifiedTime||'').localeCompare(a.modifiedTime||''));
 catalog.classroomCourses=[...courseMap.values()];catalog.classroomApiLog=apiLog;catalog.classroomListError=courseResult.error;catalog.classroomComplete=complete;catalog.importIssues=catalog.importIssues||{};
 catalog.lastGoogle=new Date().toISOString();
 try{await syncScheduleFromInventory()}catch(e){errors.push('Orario: '+e.message)}
 persist();
 batchStopped=false;await processImports(false);
 drawCloud();status(catalog.classroomCourses.length+' corsi · '+catalog.files.length+' risorse · '+batchProgress+(errors.length?' · '+errors.length+' segnalazioni di catalogazione':''));
}
let batchTimer=null,batchStopped=false,batchProgress='';
function pendingImports(){return (catalog.files||[]).filter(f=>!f.external&&supported(f)&&!db.projects.some(p=>p.cloudFile===f.id&&p.cloudVersion===f.modifiedTime))}
function canRetry(f){const i=catalog.importIssues?.[f.id];return !i||i.version!==f.modifiedTime||i.retryable&&Date.now()-(i.at||0)>60000}
function wakeImports(delay=1500){clearTimeout(batchTimer);batchTimer=setTimeout(()=>{if(batchStopped)return;if(busy){wakeImports();return}if(pendingImports().some(f=>canRetry(f)&&(gToken||f.inlineText)))run(()=>processImports(false))},delay)}
async function processImports(force=false){
 if(force){batchStopped=false;for(const f of pendingImports())delete (catalog.importIssues||{})[f.id]}
 catalog.importIssues=catalog.importIssues||{};let count=0;
 const candidates=pendingImports().filter(f=>canRetry(f)&&(gToken||f.inlineText));
 for(const f of candidates.slice(0,12)){
  if(batchStopped||!navigator.onLine)break;
  if(!gToken&&!f.inlineText)continue;
  batchProgress='Importazione: '+f.name+' · '+pendingImports().length+' in attesa';renderSourceCloud();
  try{if(await importFile(f))count++;delete catalog.importIssues[f.id]}
  catch(e){const reason=String(e.message||e);if(/^ARCHIVIO:/.test(reason)){batchStopped=true;batchProgress='Coda sospesa: '+reason;break}if(!gToken&&!f.inlineText)continue;catalog.importIssues[f.id]={version:f.modifiedTime,reason:reason.slice(0,180),at:Date.now(),retryable:/HTTP (429|5\d\d)|timeout|network|fetch/i.test(reason)}}
  persist();window.atlantePrep?.scan()
 }
 for(const f of catalog.files||[])if(!f.external&&!supported(f))catalog.importIssues[f.id]={version:f.modifiedTime,reason:'Formato non supportato: originale disponibile nel catalogo',retryable:false};
 if(!batchStopped)batchProgress=pendingImports().length?(gToken?pendingImports().length+' documenti ancora da importare · '+count+' acquisiti nel ciclo':pendingImports().length+' documenti ancora da importare · riconnetti Classroom per gli allegati'):'Coda di importazione completata';
 persist();renderSourceCloud();window.atlantePrep?.scan();
 if(!batchStopped&&pendingImports().some(f=>canRetry(f)&&(gToken||f.inlineText)))wakeImports();
}
function resumeImports(){if(busy)return;batchStopped=false;if(!gToken&&pendingImports().some(f=>!f.inlineText)){run(schoolLogin);return}run(()=>processImports(true))}
window.addEventListener('online',()=>wakeImports());
setInterval(()=>{if(!busy&&!batchStopped&&pendingImports().some(f=>canRetry(f)&&(gToken||f.inlineText)))wakeImports()},60000);
window.atlanteImportQueue={resume:resumeImports,status:()=>({remaining:pendingImports().length,progress:batchProgress})};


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
let showAllSources=false,selectedCourseId='';
function auditPanel(){const data=classroomAudit(catalog.classroomCourses||catalog.inventoryCourses||[],catalog.files||[],db.projects,catalog.classroomApiLog||{},catalog.inventoryPosts||[]);if(!data.length)return '<p class="note">Registro corsi disponibile dopo la sincronizzazione.</p>';const cell=x=>'<b>'+safe(x.catalog)+'</b> / '+safe(x.imported)+'<small>API: '+safe(x.api===null?'—':x.api+(x.complete?'':' (parziale)'))+' · Inv: '+safe(x.inventory)+'</small>'+(x.error?'<small class="audit-error">'+safe(x.error)+'</small>':'');return '<section class="course-audit"><h3>Registro completo dei corsi Classroom</h3><p class="note">Per tipo: post catalogati / post con almeno un contenuto importato. API e inventario sono indicati separatamente. Un errore non equivale a zero materiali.</p>'+(catalog.classroomListError?'<p class="audit-error">'+safe(catalog.classroomListError)+'</p>':'')+'<div class="audit-scroll"><table><thead><tr><th>Corso / stato</th><th>Materiali</th><th>Compiti</th><th>Annunci</th><th>Risorse<br>importate</th></tr></thead><tbody>'+data.map(x=>'<tr><td><button type="button" data-audit-course="'+safe(x.course.id)+'">'+safe(x.course.name)+'</button><small>'+safe(x.course.section||'')+' · '+safe(x.course.courseState||'Stato non rilevato')+' · '+(x.course.api?'API':'Inventario / cache')+'</small></td><td>'+cell(x.kinds.courseWorkMaterials)+'</td><td>'+cell(x.kinds.courseWork)+'</td><td>'+cell(x.kinds.announcements)+'</td><td>'+safe(x.imported)+' / '+safe(x.resources)+'<small>'+safe(x.external)+' esterne</small></td></tr>').join('')+'</tbody></table></div></section>'}
/* Home compact: grouping only on documented Classroom post references. */
function homeGroups(files,course){
 const map=new Map();
 for(const f of files){let refs=(f.courseRefs||[]).filter(r=>r.id===course.id);
  if(!refs.length&&!f.courseRefs?.length&&(f.courseId===course.id||(!f.courseId&&course.name===f.course)))refs=[{id:course.id,postId:f.id.startsWith('classroom:')?f.id:'file:'+f.id,kind:'',name:course.name}];
  for(const ref of refs){const k=ref.postId||'file:'+f.id;let g=map.get(k);if(!g){g={id:k,kind:ref.kind||'',files:[],date:'',title:''};map.set(k,g)}
   if(!g.files.some(x=>x.id===f.id))g.files.push(f);
   if((f.modifiedTime||'')>g.date)g.date=f.modifiedTime||'';
   if(f.id===k&&f.inlineText)g.title=f.name;else if(!g.title)g.title=String(f.lesson&&!['courseWorkMaterials','courseWork','announcements'].includes(f.lesson)?f.lesson:f.name||'Materiale senza titolo');
  }
 }
 return [...map.values()].sort((a,b)=>b.date.localeCompare(a.date)||String(a.title||'').localeCompare(String(b.title||''),'it'));
}
function homeCourses(cat){
 const list=[...(cat.classroomCourses||cat.inventoryCourses||[])],ids=new Set(list.map(c=>String(c.id)));
 for(const f of cat.files||[]){for(const ref of f.courseRefs||[]){if(!ids.has(String(ref.id))){ids.add(String(ref.id));list.push({id:String(ref.id),name:ref.name||f.course,courseState:'',api:false})}}
  if(!f.courseRefs?.length&&f.course&&!list.some(c=>c.name===f.course)){const id=f.courseId||'legacy:'+f.course;if(!ids.has(id)){ids.add(id);list.push({id,name:f.course,courseState:'',api:false})}}
 }
 return list.map(c=>({...c,id:String(c.id)}));
}
function homePrimary(g,projects){const ready=f=>projects.some(p=>p.cloudFile===f.id&&p.cloudVersion===f.modifiedTime&&p.source.trim());return [...g.files].sort((a,b)=>Number(ready(b))-Number(ready(a))||Number(!b.external)-Number(!a.external)||Number(!b.inlineText)-Number(!a.inlineText))[0]}

function homeStatistics(cat,projects,review,now=Date.now()){
 const courses=homeCourses(cat),byFile=new Map(projects.filter(p=>p.cloudFile).map(p=>[JSON.stringify([p.cloudFile,p.cloudVersion]),p]));
 const key=f=>JSON.stringify([f.id,f.modifiedTime]),current=f=>byFile.get(key(f)),ready=p=>!!p?.source?.trim()&&p.preparation?.version==='prep-1'&&p.preparation.subject===p.subject&&!p.ocrUnverified;
 function counts(ps){let cards=0,correct=0,due=0,minutes=0,estimated=0;for(const p of ps){const planned=Number(p.minutes);if(p.goal?.trim()&&Number.isFinite(planned)&&planned>0){minutes+=planned;estimated++}for(const c of p.cards||[]){cards++;const r=review(c);if((r?.lastGrade||c.grade)==='Corretto')correct++;if(p.approved&&(!r||Date.parse(r.due)<=now))due++}}return{cards,correct,due,minutes,estimated}}
 const rows=courses.map(course=>{const groups=homeGroups(cat.files||[],course),files=[...new Map(groups.flatMap(g=>g.files).map(f=>[key(f),f])).values()],local=[...new Map(files.map(current).filter(Boolean).map(p=>[p.id,p])).values()];
  const topics=groups.length,prepared=groups.filter(g=>g.files.some(f=>!f.external)&&g.files.filter(f=>!f.external).every(f=>ready(current(f)))).length,externalOnly=groups.filter(g=>g.files.every(f=>f.external)).length;
  return {course,topics,prepared,remaining:topics-prepared-externalOnly,externalOnly,files:files.length,imported:files.filter(f=>current(f)).length,...counts(local),projectIds:local.map(p=>p.id)};
 });
 const active=rows.filter(r=>r.course.courseState!=='ARCHIVED'),ids=new Set(active.flatMap(r=>r.projectIds)),totals=counts(projects.filter(p=>ids.has(p.id)));
 return{rows,active,archives:rows.length-active.length,topics:active.reduce((a,r)=>a+r.topics,0),prepared:active.reduce((a,r)=>a+r.prepared,0),remaining:active.reduce((a,r)=>a+r.remaining,0),externalOnly:active.reduce((a,r)=>a+r.externalOnly,0),...totals};
}

let homeArchive=false,homeLocal=false,homeShowAll=false,homeLimit=20,statsCourseId='';
const homeLabels={lettere:'Lettere',progettazione:'Progettazione / Statica',gee:'Geopedologia / Estimo',inglese:'Inglese',cantiere:'Cantiere',matematica:'Matematica',topografia:'Topografia'};
const homeName=c=>homeLabels[subjectGroup(c.name)]||c.name;
const homeColors={lettere:'#f2a66f',progettazione:'#c99be8',gee:'#69caff',inglese:'#5fcbb0',cantiere:'#e9c777',matematica:'#92a8cf',topografia:'#6a9fff'};
function renderStatsBubble(){const host=el('#homeStats');if(!host||project().step!==0||inverse){if(host)host.hidden=true;return}host.hidden=false;
 const review=c=>window.atlanteStudy?.reviewState(c)||c.review||null,stats=homeStatistics(catalog,db.projects,review),selected=stats.rows.find(r=>r.course.id===statsCourseId);
 const ranked=stats.active.filter(r=>r.remaining>0).sort((a,b)=>b.remaining-a.remaining),heavy=ranked[0];
 const allDue=db.projects.reduce((sum,p)=>sum+(p.approved?(p.cards||[]).filter(c=>{const r=review(c);return !r||Date.parse(r.due)<=Date.now()}).length:0),0);
 const m=selected||stats;
 const school=catalog.schedule,now=new Intl.DateTimeFormat('sv-SE',{year:'numeric',month:'2-digit',day:'2-digit',timeZone:'Europe/Rome'}).format(new Date()),weekday=new Intl.DateTimeFormat('it-IT',{weekday:'long',timeZone:'Europe/Rome'}).format(new Date()),valid=school?.weekStart&&school?.weekEnd&&now>=school.weekStart&&now<=school.weekEnd;
 const today=valid?[...new Set((school.slots||[]).filter(r=>String(r[0]).toLowerCase().startsWith(weekday.toLowerCase())).map(r=>r[3]))]:[];
 const intro=selected?'<strong>'+safe(homeName(selected.course))+'</strong>'+(selected.course.courseState==='ARCHIVED'?' · corso archiviato':''):'<strong>'+stats.active.length+' corsi non archiviati</strong> · '+stats.archives+' in archivio';
 const advice=allDue?'Priorità: '+allDue+' ripassi in scadenza. ':'';const burden=heavy?'Maggiore coda di preparazione: '+homeName(heavy.course)+' ('+heavy.remaining+'). ':'';
 const time=m.estimated?m.minutes+' min di studio pianificati su '+m.estimated+' progetti con obiettivo.':'Tempo di studio non ancora definito.';
 const row=r=>{const percent=r.topics?Math.round(r.prepared/r.topics*100):0;return '<button type="button" class="stats-mini" data-stats-course="'+safe(r.course.id)+'" aria-pressed="'+(selected?.course.id===r.course.id)+'" title="Apri '+safe(homeName(r.course))+'"><span class="stats-mini-top"><b>'+safe(homeName(r.course))+'</b><strong>'+r.prepared+'/'+r.topics+'</strong></span><span class="stats-bar" role="progressbar" aria-label="Argomenti preparati" aria-valuemin="0" aria-valuemax="100" aria-valuenow="'+percent+'"><span style="width:'+percent+'%;background:'+(homeColors[subjectGroup(r.course.name)]||'#69caff')+'"></span></span><small>'+r.remaining+' da preparare · '+r.correct+'/'+r.cards+' esiti corretti</small></button>'};
 host.innerHTML='<div class="stats-avatar" aria-hidden="true">OCME</div><div class="stats-speech"><div class="row"><strong class="stats-heading">Regia · Come regolarti oggi</strong><button type="button" data-stats-reset '+(!selected?'disabled':'')+'>Vista generale</button></div><p>'+intro+' · <b>'+m.topics+' argomenti</b> · <b>'+m.prepared+' preparati</b> · '+m.remaining+' da preparare'+(m.externalOnly?' · '+m.externalOnly+' solo risorse esterne':'')+'.</p><p><b>'+m.correct+'/'+m.cards+' schede con ultimo esito corretto</b> · '+m.due+' ripassi in scadenza nella vista. '+safe(time)+'</p><p class="stats-advice">'+safe(advice+burden+(valid?(today.length?'Oggi: '+today.join(' · ')+'.':'Oggi nessuna lezione prevista.'):'Orario non sincronizzato.'))+'</p><div class="stats-minis">'+stats.active.map(row).join('')+(selected?.course.courseState==='ARCHIVED'?row(selected):'')+'</div><small class="note">Preparato = pacchetto disponibile per tutte le risorse interne dell’argomento, non padronanza. I dati dei corsi condivisi possono ricorrere in più righe; le schede totali sono deduplicate.</small></div>';
}
document.addEventListener('click',e=>{const b=e.target.closest('#homeStats button');if(!b)return;if(b.hasAttribute('data-stats-reset')){statsCourseId='';renderStatsBubble();return}if(b.dataset.statsCourse){selectHomeCourse(b.dataset.statsCourse,false)}});
window.atlanteStats={render:renderStatsBubble};

function renderHomeCourses(){const host=el('#homeCourses');if(!host||project().step!==0)return;
 const courses=homeCourses(catalog),active=courses.filter(c=>c.courseState!=='ARCHIVED'),archive=courses.filter(c=>c.courseState==='ARCHIVED');
 const selected=courses.find(c=>c.id===selectedCourseId)||courses.find(c=>subjectGroup(c.name)===subjectGroup(catalogSubject||project().subject))||active[0]||archive[0];
 if(selected){selectedCourseId=selected.id;catalogSubject=selected.name}
 const groups=selected?homeGroups(catalog.files||[],selected):[],local=db.projects.filter(p=>!p.cloudFile&&(p.source.trim()||p.cloudPdfKey||p.goal.trim()||p.cards.length));
 const proj=new Map(db.projects.filter(p=>p.cloudFile).map(p=>[JSON.stringify([p.cloudFile,p.cloudVersion]),p]));
 const lookup=f=>proj.get(JSON.stringify([f.id,f.modifiedTime]));
 const card=c=>{const gs=homeGroups(catalog.files||[],c),done=gs.filter(g=>g.files.some(f=>lookup(f)?.preparation?.version)).length;return '<button type="button" class="home-subject" data-home-course="'+safe(c.id)+'" aria-pressed="'+(c.id===selected?.id)+'"><span class="home-subject-dot" style="--course-dot:'+(homeColors[subjectGroup(c.name)]||'#91a3bd')+'"></span><strong>'+safe(homeName(c))+'</strong><small>'+safe(c.section||c.name)+'</small><small>'+gs.length+' argomenti · '+done+' con pacchetto preparato</small></button>'};
 const button=(f,main=false)=>{const q=lookup(f);if(q)return '<button type="button" '+(main?'class="primary" ':'')+'data-home-project="'+safe(q.id)+'">'+(q.source.trim()?'Comprendi':'Prima lettura')+'</button>';if(f.external||!supported(f)){const url=classroomLink(f.webViewLink);return url?'<a class="home-link" target="_blank" rel="noopener noreferrer" href="'+safe(url)+'">Originale ↗</a>':'<small>Non importabile</small>'}return '<button type="button" '+(main?'class="primary" ':'')+'data-home-file="'+safe(f.id)+'" '+(busy||(!gToken&&!f.inlineText)?'disabled':'')+'>Apri e importa</button>'};
 const lesson=g=>{const f=homePrimary(g,db.projects),others=g.files.filter(x=>x.id!==f?.id),q=f&&lookup(f);const label=q?.ocrUnverified?'OCR da verificare':q?.preparation?.version?'Preparato':q?'Importato':f?.external?'Risorsa esterna':'Da importare';
 return '<article class="home-lesson"><div class="home-lesson-top"><div><strong>'+safe(g.title)+'</strong><small>'+safe(g.date.slice(0,10))+' · '+g.files.length+' risorse · '+safe(label)+'</small>'+(q?.goal?.trim()?'<small>'+safe(q.goal)+'</small>':'')+'</div><div class="home-actions">'+(f?button(f,true):'')+'</div></div><details><summary>Materiali e azioni ('+g.files.length+')</summary>'+g.files.map(x=>'<div class="home-attachment"><span>'+safe(x.name)+'</span>'+button(x)+(classroomLink(x.webViewLink)?'<a href="'+safe(classroomLink(x.webViewLink))+'" target="_blank" rel="noopener noreferrer">Originale</a>':'')+'</div>').join('')+'<button type="button" data-home-image="'+safe(g.title)+'">Cerca immagine</button></details></article>'};
 const opened=new Set([...host.querySelectorAll('details[open][data-home-details]')].map(e=>e.dataset.homeDetails));
 host.innerHTML='<section class="home-section"><div class="row"><h2>Materie Classroom</h2><small>'+active.length+' corsi non archiviati</small></div>'+(active.length?'<div class="home-subjects">'+active.map(card).join('')+'</div>':'<p class="note">Collega Classroom per visualizzare i corsi reali.</p>')+(archive.length?'<details data-home-details="archive" '+(opened.has('archive')||selected?.courseState==='ARCHIVED'?'open':'')+'><summary>Archivio corsi · '+archive.length+'</summary><div class="home-subjects">'+archive.map(card).join('')+'</div></details>':'')+'</section>'+
 (selected?'<section class="home-section" id="homeLessons"><div class="row"><h2>'+safe(homeName(selected))+'</h2><small>'+groups.length+' argomenti</small></div><p class="note">'+safe(selected.name+(selected.section?' · '+selected.section:'')+(selected.courseState==='ARCHIVED'?' · corso archiviato':''))+'</p>'+(groups.length?groups.slice(0,homeLimit).map(lesson).join(''):'<p class="note">Nessun materiale catalogato per questo corso.</p>')+(groups.length>homeLimit?'<button type="button" data-home-more>Mostra altri '+Math.min(20,groups.length-homeLimit)+' argomenti</button>':'')+'</section>':'')+
 (local.length?'<details data-home-details="local" '+(opened.has('local')?'open':'')+'><summary>Lezioni personali e Scuola Audio già aperte · '+local.length+'</summary>'+local.map(p=>'<div class="home-attachment"><span>'+safe(p.subject+' · '+p.name)+'</span><button type="button" data-home-project="'+safe(p.id)+'">'+(p.source.trim()?'Comprendi':'Prima lettura')+'</button></div>').join('')+'</details>':'');
}
function selectHomeCourse(id,scroll=false){const q=homeCourses(catalog).find(c=>c.id===id);if(!q)return;selectedCourseId=q.id;catalogSubject=q.name;showAllSources=false;homeLimit=20;statsCourseId=q.id;renderSourceCloud();renderStatsBubble();if(scroll)el('#homeLessons')?.scrollIntoView({block:'start',behavior:'smooth'})}
window.atlanteFocusSubject=(name)=>{const group=subjectGroup(name);const courses=homeCourses(catalog);const match=courses.find(c=>c.courseState!=='ARCHIVED'&&subjectGroup(c.name)===group)||courses.find(c=>subjectGroup(c.name)===group);if(!match){notify('Nessun corso Classroom associato a '+name+'. Consulta le materie disponibili.');return}if(project().step!==0)go(0);selectHomeCourse(match.id,false)};
function openHomeProject(p){if(!p)return;openReading(p);if(p.source.trim())go(2)}
document.addEventListener('click',e=>{const b=e.target.closest('#homeCourses button');if(!b)return;if(b.dataset.homeCourse){selectHomeCourse(b.dataset.homeCourse);return}
 if(b.hasAttribute('data-home-more')){homeLimit+=20;renderHomeCourses();return}
 if(b.dataset.homeImage){if(window.atlanteVisual?.search)window.atlanteVisual.search(b.dataset.homeImage);else notify('Pannello immagini non disponibile.');return}
 if(b.dataset.homeProject){openHomeProject(db.projects.find(p=>p.id===b.dataset.homeProject));return}
 if(b.dataset.homeFile)run(async()=>{const f=(catalog.files||[]).find(x=>x.id===b.dataset.homeFile);if(!f)throw Error('Materiale non disponibile');await importFile(f);openHomeProject(db.projects.find(p=>p.cloudFile===f.id&&p.cloudVersion===f.modifiedTime))});
});

function renderSourceCloud(){
 const host=el('#sourceCloud');if(!host||project().step!==0){renderStatsBubble();return}renderHomeCourses();renderStatsBubble();const wasOpen=host.querySelector('details.home-settings')?.open;
 const p=project(),all=catalog.files||[],selector=el('#subject');const names=[...new Set([...subjects,...(catalog.classroomCourses||[]).map(c=>c.name),...all.map(f=>f.course).filter(Boolean),p.subject,catalogSubject].filter(Boolean))];if(selector){selector.innerHTML=options(names,catalogSubject||p.subject)}const chosen=catalogSubject||p.subject,group=subjectGroup(chosen);
 const matching=all.map((f,i)=>({f,i})).filter(({f})=>showAllSources||(selectedCourseId?(f.courseRefs||[]).some(r=>r.id===selectedCourseId):f.course===chosen||subjectGroup(subject(f.course))===group||(f.courseRefs||[]).some(r=>r.name===chosen||subjectGroup(subject(r.name))===group)));
 const day=new Intl.DateTimeFormat('it-IT',{weekday:'long',timeZone:'Europe/Rome'}).format(new Date());
 const dateKey=new Intl.DateTimeFormat('sv-SE',{year:'numeric',month:'2-digit',day:'2-digit',timeZone:'Europe/Rome'}).format(new Date());
 const sch=catalog.schedule,valid=sch?.weekStart&&sch?.weekEnd&&dateKey>=sch.weekStart&&dateKey<=sch.weekEnd;
 const today=valid?(sch.slots||[]).filter(r=>r[0].toLowerCase().startsWith(day.toLowerCase())):[];
 const local=db.projects.filter(q=>q.cloudFile&&subjectGroup(q.subject)===group);
 host.innerHTML='<div class="row home-sync"><div><strong>CLASSROOM</strong><small>'+safe(gToken?'Collegato · '+(batchProgress||'catalogo disponibile'):'Catalogo locale · accesso necessario per nuovi allegati')+'</small></div><button type="button" class="primary" data-source-action="resume" '+(busy?'disabled':'')+'>'+(busy?'Importazione…':gToken?'Riprendi importazione':'Collega / riprendi')+'</button></div><details class="home-settings" '+(wasOpen?'open':'')+'><summary>Fonti, sincronizzazione e diagnostica completa</summary><div class="row"><div><strong>CLASSROOM · TUTTI I MATERIALI</strong><p class="note">'+safe(gToken?(schoolMode?'Classroom scolastico collegato: ':'Google personale collegato: ')+connectedEmail:catalog.lastGoogle?'Catalogo locale · riconnetti per scaricare nuovi materiali':'Classroom scolastico non ancora collegato in questo browser')+'</p></div><button type="button" class="primary" data-source-action="connect" '+(busy?'disabled':'')+'>'+(gToken?'Aggiorna fonti':'Connetti Google Classroom')+'</button></div>'+
 '<div class="row"><label>Account Google scolastico <input id="sourceSchool" type="email" autocomplete="email" value="'+safe(cfg.schoolEmail||'')+'" placeholder="Email dell’istituto" '+(busy?'disabled':'')+'></label><button type="button" class="primary" data-source-action="school" '+(busy?'disabled':'')+'>'+(schoolMode&&gToken?'Aggiorna tutti i corsi':'Collega Google Classroom')+'</button><a href="https://classroom.google.com/" target="_blank" rel="noopener noreferrer">Apri Classroom originale</a></div>'+
 '<p class="note">Accesso diretto in sola lettura ai corsi e ai materiali consentiti dall’istituto. Se Google blocca il consenso, l’accesso deve essere autorizzato nel progetto OAuth esistente. Scuola Audio resta disponibile.</p>'+
 '<div class="row"><label>Account Google personale <input id="sourceAccount" type="email" autocomplete="email" value="'+safe(cfg.account||'')+'" placeholder="nome@gmail.com" '+(busy?'disabled':'')+'></label><button type="button" data-source-action="choose" '+(busy?'disabled':'')+'>Scegli account Google</button></div>'+
 '<div class="row"><button type="button" class="primary" data-source-action="resume" '+(busy?'disabled':'')+'>Importa tutta la coda / Riprendi</button><span class="note">'+safe(batchProgress||pendingImports().length+' allegati e testi da importare')+'</span></div>'+
 '<p class="note" role="status">'+safe(busy?(batchProgress||'Sincronizzazione in corso…'):inlineStatus||(!catalog.lastGoogle?'Accedi con il tuo account scolastico. I corsi e gli allegati sono acquisiti direttamente in sola lettura.':'Ultima lettura: '+catalog.lastGoogle))+'</p>'+
 '<div class="source-schedule"><b>Orario 2S CAT</b> '+(valid?(today.length?today.map(r=>'<span>'+safe(r[1])+'–'+safe(r[2])+' · '+safe(r[3])+'</span>').join(''):'<span>Nessuna lezione oggi.</span>'):(sch?'<span>Ultima settimana disponibile: '+safe(sch.weekStart||sch.name)+' – '+safe(sch.weekEnd||'')+' (non valida per oggi).</span>':'<span>Disponibile dopo il collegamento.</span>'))+(sch?'<button type="button" data-source-action="schedule">PDF orario</button>':'')+'</div>'+
 '<div class="row"><b>'+safe(showAllSources?'Tutte le materie':chosen)+' · '+matching.length+' materiali nel catalogo</b><label class="cloudcheck"><input type="checkbox" id="sourceAll" '+(showAllSources?'checked':'')+'> Tutte le materie</label></div>'+
 auditPanel()+(matching.length?'<div class="source-list">'+matching.map(({f,i})=>{const q=db.projects.find(q=>q.cloudFile===f.id&&q.cloudVersion===f.modifiedTime);const date=(f.modifiedTime||'').slice(0,10);return '<div class="cloudfile"><div><b>'+safe(f.name)+'</b><small>'+safe(f.lesson||f.course)+' · '+safe(date)+'</small></div><div>'+(q?'<button type="button" data-source-index="'+i+'" '+(busy?'disabled':'')+'>Apri lezione</button>':supported(f)?'<button type="button" data-source-index="'+i+'" '+((!gToken&&!f.inlineText)||busy?'disabled':'')+'>Apri e importa</button>':'<span class="note">Formato non importabile</span>')+(classroomLink(f.webViewLink)?' <a href="'+safe(classroomLink(f.webViewLink))+'" target="_blank" rel="noopener noreferrer">Originale</a>':'')+'</div></div>'}).join('')+'</div>':'<p class="note">'+safe(all.length?'Nessun allegato corrispondente alla materia selezionata.':'Il catalogo non è ancora stato sincronizzato.')+'</p>')+
 (local.length?'<details><summary>Lezioni salvate offline · '+local.length+'</summary>'+local.map(q=>'<div class="cloudfile"><b>'+safe(q.name)+'</b><button type="button" data-source-project="'+safe(q.id)+'">Apri</button></div>').join('')+'</details>':'')+
 '<p class="note">I progetti già compilati non vengono sovrascritti. Il caricamento manuale qui sotto è solo un’alternativa.</p></details>';
}
function openSourceProject(q){openReading(q)}
document.addEventListener('change',e=>{if(e.target.id==='sourceSchool'){const v=e.target.value.trim().toLowerCase();if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)){e.target.setCustomValidity('Indirizzo scolastico non valido.');e.target.reportValidity();return}e.target.setCustomValidity('');cfg.schoolEmail=v;persist()}else if(e.target.id==='sourceAccount'){const value=e.target.value.trim().toLowerCase();if(!/^[^\s@]+@gmail\.com$/i.test(value)){e.target.setCustomValidity('Inserisci un account Gmail personale.');e.target.reportValidity();return}e.target.setCustomValidity('');if(cfg.account!==value){gToken=null;connectedEmail='';cfg.account=value;persist()}}else if(e.target.id==='sourceAll'){showAllSources=e.target.checked;renderSourceCloud()}else if(e.target.id==='subject'){showAllSources=false;selectedCourseId='';renderSourceCloud()}});
document.addEventListener('click',e=>{
 const b=e.target.closest('#sourceCloud button');if(!b)return;
 if(b.dataset.auditCourse){const q=(catalog.classroomCourses||catalog.inventoryCourses||[]).find(c=>c.id===b.dataset.auditCourse);if(q){selectHomeCourse(q.id)}return}
 if(b.dataset.sourceAction==='resume'){resumeImports();return}
 if(b.dataset.sourceAction==='school'){run(schoolMode&&gToken&&connectedEmail===cfg.schoolEmail?syncClassroom:schoolLogin);return}
 if(b.dataset.sourceAction==='choose'){run(googleLogin);return}
 if(b.dataset.sourceAction==='connect'){if(gToken)run(schoolMode?syncClassroom:syncGoogle);else run(schoolLogin);return}
 if(b.dataset.sourceAction==='schedule'){schedule().catch(report);return}
 if(b.dataset.sourceProject){openSourceProject(db.projects.find(q=>q.id===b.dataset.sourceProject));return}
 if(b.dataset.sourceIndex!==undefined)run(async()=>{const f=catalog.files[Number(b.dataset.sourceIndex)];if(!f)throw Error('Materiale non disponibile.');let q=db.projects.find(q=>q.cloudFile===f.id&&q.cloudVersion===f.modifiedTime);if(!q){await importFile(f);q=db.projects.find(q=>q.cloudFile===f.id&&q.cloudVersion===f.modifiedTime)}if(!q)throw Error('Importazione non riuscita.');openSourceProject(q);status('Lezione aperta: '+f.name);});
});
window.atlanteAudioCatalog=()=>catalog;
window.atlanteSourceCloud=renderSourceCloud;
window.atlanteOriginalBlob=pdfGet;
setTimeout(()=>wakeImports(),2500);
window.atlanteOpenMaterial=(id)=>run(async()=>{const f=catalog.files.find(x=>x.id===id);if(!f)throw Error('Materiale non più presente nel catalogo.');let q=db.projects.find(x=>x.cloudFile===f.id&&x.cloudVersion===f.modifiedTime);if(!q&&supported(f)){await importFile(f);q=db.projects.find(x=>x.cloudFile===f.id&&x.cloudVersion===f.modifiedTime)}if(q){openSourceProject(q);status('Lezione aperta: '+f.name);return}const url=classroomLink(f.webViewLink);if(url){throw Error('Risorsa esterna: aprila dal collegamento Originale in Classroom, nella fase Sorgente.')}throw Error('Materiale non importabile.');});

async function verifyCloudConnections(){const results=[];if(gToken){try{await req(gbase+'/about?fields=kind',gToken);if(schoolMode)await req(classroomBase+'/courses?pageSize=1',gToken);results.push(schoolMode?'Google Drive e Classroom: accesso verificato':'Google Drive: accesso verificato')}catch(e){results.push('Google: '+e.message)}}else results.push('Google: connetti o riconnetti l’account');if(mToken||mRefresh){try{await req(mbase+'/me/mailFolders/inbox?$select=id',await mailToken());results.push('Microsoft Graph: accesso alla posta verificato')}catch(e){results.push('Microsoft: '+e.message)}}else results.push('Microsoft: non connesso (opzionale se usi ATLANTE_ORARIO)');status(results.join(' · '));drawCloud()}
init();renderSourceCloud();if(new URLSearchParams(location.search).get('fonti')==='1')openCloud();
})();
