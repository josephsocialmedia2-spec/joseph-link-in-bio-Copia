(()=>{'use strict';
let db,initial,latest,revision=0,saved=0,pending=null,timer;
const key='atlante.ocme.v1',label=t=>{const el=document.getElementById('save');if(el)el.textContent=t};
async function init(){db=await new Promise((ok,no)=>{const r=indexedDB.open('atlante.projects.v2',1);r.onupgradeneeded=()=>r.result.createObjectStore('state');r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error);r.onblocked=()=>no(Error('Archivio in uso'))});initial=await new Promise((ok,no)=>{const r=db.transaction('state').objectStore('state').get('current');r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error)})}
function write(data){return new Promise((ok,no)=>{const t=db.transaction('state','readwrite');t.objectStore('state').put(data,'current');t.oncomplete=ok;t.onerror=()=>no(t.error||Error('Scrittura fallita'));t.onabort=()=>no(t.error||Error('Scrittura annullata'))})}
async function drain(){while(saved<revision){const n=revision;await write(latest);saved=n;try{localStorage.removeItem(key)}catch{}}label('Salvato su questo dispositivo · IndexedDB')}
function flush(){clearTimeout(timer);if(!pending)pending=drain().catch(e=>{label('Archivio non salvato: '+e.message);throw e}).finally(()=>pending=null);return pending.then(()=>saved<revision?flush():undefined)}
function schedule(data){latest=data;revision++;label('Salvataggio locale…');clearTimeout(timer);timer=setTimeout(()=>flush().catch(()=>{}),250);return true}
window.atlanteProjectStore={init,schedule,flush,get initial(){return initial}};
document.addEventListener('visibilitychange',()=>{if(document.hidden)flush().catch(()=>{})});
window.addEventListener('pagehide',()=>flush().catch(()=>{}));
})();