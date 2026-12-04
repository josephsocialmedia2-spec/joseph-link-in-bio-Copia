const prefix = 'atlante-' + self.registration.scope + '-';
const cacheName = prefix + '42';
const shell = ['./','./index.html','./mobile.js?v=20261204-40','./mobile.css?v=20261204-39','./ocme-priority.js?v=20261204-38','./ocme-priority.css?v=20261204-37','./ocme-bank.js?v=20261204-38','./ocme-bank.css?v=20261204-36','./ocme-method.js?v=20261204-38','./ocme-method.css?v=20261204-35','./oral.js?v=20261203-34b','./oral-library.js?v=20261203-34','./audio.js?v=20261203-34b','./audio.css?v=20261203-33','./m-chain.js?v=20261204-38','./m-chain.css?v=20261202-32b','./study-notes.css?v=20261202-31','./phoenix-search.js?v=20261202-32','./phoenix-search.css?v=20261202-30','./home.css?v=20261202-29','./dark.css?v=20261202-27','./style.css?v=20261202-24','./app.js?v=20261204-42','./comprensione.js?v=20261201-16','./python-client.js?v=20261202-20','./python-worker.js?v=20261202-20','./comprensione.py?v=20261202-20','./preparazione.js?v=20261202-26','./cloud.js?v=20261204-37','./study-agenda.js?v=20261204-37','./school-library-data.js?v=20261201-12','./school-library.js?v=20261201-15','./rullino.js?v=20261204-38','./boot.js?v=20261204-42','./sync.js?v=20261204-42','./training41.js?v=20261204-41','./project-storage.js?v=20261202-25','./ocr.js?v=20261202-31','./schedule-parser.mjs','./vendor/pdf.min.mjs','./vendor/pdf.worker.min.mjs'];
const allowed = new Set(shell.map(p=>new URL(p,self.registration.scope).pathname));
self.addEventListener('install', event => {
 event.waitUntil(caches.open(cacheName).then(cache=>cache.addAll(shell.map(p=>new Request(new URL(p,self.registration.scope),{cache:'reload'})))).then(()=>self.skipWaiting()));
});
self.addEventListener('activate', event => {
 event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith(prefix)&&k!==cacheName).map(k=>caches.delete(k)))).then(()=>self.clients.claim()));
});
self.addEventListener('fetch', event => {
 const r=event.request,u=new URL(r.url);
 if(r.method!=='GET'||!r.url.startsWith(self.registration.scope)||(!allowed.has(u.pathname)&&r.mode!=='navigate'))return;
 event.respondWith((async()=>{
 const cache=await caches.open(cacheName);
 try{const response=await fetch(r,{cache:'no-cache'});if(response.ok){if(r.mode==='navigate')await cache.put(new URL('./index.html',self.registration.scope),response.clone());else await cache.put(r,response.clone());return response;}throw Error('HTTP '+response.status);}
 catch(err){const saved=await cache.match(r)||await cache.match(r,{ignoreSearch:true})||(r.mode==='navigate'?await cache.match('./index.html'):null);if(saved)return saved;throw err;}
 })());
});
