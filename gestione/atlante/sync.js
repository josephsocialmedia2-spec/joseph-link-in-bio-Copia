/* ATLANTE sync v1: opt-in, local-first, revision checked, no automatic overwrite. */
(()=>{'use strict';
const API='https://nqnmlsmeiynxbdojeyjt.supabase.co', KEY="sb_publishable_Clz5qPTkTtvwV0rqWTcfMQ_sCDSRgnu";
const tokenKey='atlante.sync.session.v1', queueKey='atlante.sync.pending.v1', revKey='atlante.sync.revision.v1';
let session=null, pending=null, running=false;
const get=(k,f=null)=>{try{return JSON.parse(localStorage.getItem(k))??f}catch{return f}};
const put=(k,v)=>localStorage.setItem(k,JSON.stringify(v));
const status=s=>{const el=document.getElementById('atlanteSyncStatus');if(el)el.textContent=s};
async function request(path,method='GET',body,token){
 const headers={'apikey':KEY,'Content-Type':'application/json'};if(token)headers.Authorization='Bearer '+token;
 const r=await fetch(API+path,{method,headers,body:body===undefined?undefined:JSON.stringify(body),cache:'no-store'});
 const data=await r.json().catch(()=>({}));if(!r.ok)throw Error(data.message||data.error_description||data.error||('HTTP '+r.status));return data;
}
async function refresh(){if(!session?.refresh_token)throw Error('Accedi nuovamente');const v=await request('/auth/v1/token?grant_type=refresh_token','POST',{refresh_token:session.refresh_token});session=v;put(tokenKey,v);return v}
async function access(){if(!session)throw Error('Accesso richiesto');if(Date.now()/1000>(session.expires_at||0)-90)await refresh();return session.access_token}
async function login(email,password){const v=await request('/auth/v1/token?grant_type=password','POST',{email,password});session=v;put(tokenKey,v);status('Connesso · sincronizzazione disponibile');await pullIfEmpty();await sync();return true}
async function logout(){session=null;localStorage.removeItem(tokenKey);status('Cloud disconnesso · dati locali conservati')}
function enqueue(snapshot){pending={snapshot,at:Date.now()};put(queueKey,pending);status(session?'Modifiche locali da sincronizzare':'Salvato localmente · cloud disconnesso');if(session&&navigator.onLine)sync().catch(e=>status('Sincronizzazione sospesa: '+e.message))}
async function remote(){const t=await access();const x=await request('/rest/v1/atlante_records?entity_type=eq.session&entity_id=eq.main&select=payload,revision&limit=1','GET',undefined,t);return x[0]||null}
async function pullIfEmpty(){if(pending)return;const x=await remote();if(x){put(revKey,x.revision);status('Cloud disponibile · dati remoti presenti; importazione manuale necessaria per evitare sovrascritture')}}
async function sync(){if(running||!session||!navigator.onLine||!pending)return;running=true;try{
 const local=pending;const x=await remote();const known=Number(get(revKey,0));
 if((x?.revision||0)!==known){status('Conflitto: dati cloud diversi. Nessuna sovrascrittura; conserva backup locale.');return}
 const t=await access();const next=await request('/rest/v1/rpc/atlante_put_record','POST',{p_entity_type:'session',p_entity_id:'main',p_payload:{format:'atlante.ocme.v1',state:local.snapshot},p_expected_revision:known},t);
 put(revKey,next);if(pending===local){pending=null;localStorage.removeItem(queueKey)}status(pending?'Nuove modifiche in attesa':'Sincronizzato con il cloud');
 }catch(e){status('Sincronizzazione sospesa: '+e.message)}finally{running=false}}
session=get(tokenKey);pending=get(queueKey);
function ui(){const parent=document.querySelector('header .tools');if(!parent)return;const b=document.createElement('button');b.type='button';b.textContent='Sincronizzazione';b.onclick=async()=>{if(session){if(confirm('Disconnettere il cloud? I dati locali restano sul dispositivo.'))await logout();return}const email=prompt('Email account Supabase ATLANTE');if(!email)return;const password=prompt('Password account ATLANTE (non viene salvata)');if(!password)return;try{await login(email,password)}catch(e){status('Accesso fallito: '+e.message)}};parent.append(b);const s=document.createElement('span');s.id='atlanteSyncStatus';s.setAttribute('role','status');s.style.cssText='font-size:12px;max-width:230px';parent.append(s);status(session?'Cloud connesso · verifica stato':'Cloud disconnesso · dati locali conservati')}
window.atlanteSync={enqueue,sync,login,logout,status:()=>({authenticated:!!session,pending:!!pending})};
window.addEventListener('online',()=>sync());document.addEventListener('visibilitychange',()=>{if(!document.hidden)sync()});if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',ui);else ui();if(session&&pending)sync();
})();