'use strict';
(()=>{let worker,seq=0;const pending=new Map(),cache=new Map();
function analyze(source,subject){
 const key=subject+"\u0000"+source;if(cache.has(key))return cache.get(key);
 const promise=new Promise((resolve,reject)=>{try{
 if(!worker){worker=new Worker("./python-worker.js?v=20261202-20");worker.onmessage=({data})=>{const job=pending.get(data.id);if(!job)return;pending.delete(data.id);clearTimeout(job.timer);data.error?job.reject(Error(data.error)):job.resolve(data.result)};worker.onerror=e=>{for(const job of pending.values()){clearTimeout(job.timer);job.reject(Error(e.message||"Errore Python"))}pending.clear();worker.terminate();worker=null}}
 const id=++seq,timer=setTimeout(()=>{if(!pending.has(id))return;pending.delete(id);reject(Error("Runtime Python non raggiungibile"))},180000);pending.set(id,{resolve,reject,timer});worker.postMessage({id,payload:{source,subject,rows:atlanteCRows,sheets:atlanteCSheets}});
 }catch(e){reject(e)}});
 cache.set(key,promise);promise.catch(()=>cache.delete(key));if(cache.size>12)cache.delete(cache.keys().next().value);return promise;
}window.atlantePython={analyze};})();
