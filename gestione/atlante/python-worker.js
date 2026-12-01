'use strict';
let runtime,queue=Promise.resolve();
async function init(){
 const base="https://cdn.jsdelivr.net/pyodide/v0.27.7/full/";
 importScripts(base+"pyodide.js");
 const py=await loadPyodide({indexURL:base});
 const r=await fetch("./comprensione.py?v=20261201-16");
 if(!r.ok)throw Error("Motore Python: HTTP "+r.status);
 py.runPython(await r.text());return py;
}
self.onmessage=({data})=>{queue=queue.then(async()=>{try{runtime=runtime||init().catch(e=>{runtime=null;throw e});const py=await runtime;py.globals.set("atlante_payload",JSON.stringify(data.payload));const result=py.runPython("analyze_json(atlante_payload)");py.globals.delete("atlante_payload");self.postMessage({id:data.id,result:JSON.parse(result)})}catch(e){self.postMessage({id:data.id,error:String(e.message||e)})}})};
