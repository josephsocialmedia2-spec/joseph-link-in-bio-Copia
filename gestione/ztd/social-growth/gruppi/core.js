(function(root){
"use strict";
const towns=[{"id":"1369886826218533","name":"Avigliana","page":"https://www.facebook.com/profile.php?id=61597000709278","searches":["Sei di Avigliana se","Avigliana notizie eventi","Avigliana mercatino annunci"]},{"id":"1382063551667161","name":"Almese","page":"https://www.facebook.com/profile.php?id=61597100575007","searches":["Sei di Almese se","Almese notizie eventi","Almese mercatino annunci"]},{"id":"1501277173066343","name":"Villar Dora","page":"https://www.facebook.com/profile.php?id=61597036888260","searches":["Sei di Villar Dora se","Villar Dora notizie eventi","Villar Dora mercatino annunci"]}];
const LIMIT=3;
const statuses=["DA_VERIFICARE","IDONEO","RICHIESTA_INVIATA","ISCRITTO","NON_AMMETTE_PAGINE","NON_PERTINENTE","RIFIUTATO"];
function day(now=new Date()){return new Intl.DateTimeFormat("sv-SE",{timeZone:"Europe/Rome",year:"numeric",month:"2-digit",day:"2-digit"}).format(now)}
function groupUrl(raw){let u;try{u=new URL(raw.trim())}catch(e){return null}
if(u.protocol!=="https:"||!["facebook.com","www.facebook.com","m.facebook.com"].includes(u.hostname)||u.username||u.password||u.port)return null;
const m=u.pathname.match(/^\/groups\/([a-zA-Z0-9._-]+)\/?$/);
if(!m||["feed","discover","joins","create","search","your_groups","suggestions","member","notifications"].includes(m[1].toLowerCase()))return null;
return "https://www.facebook.com/groups/"+m[1].toLowerCase()+"/";
}
function empty(){return {groups:[],requests:[]}}
function add(state,pageId,name,url){const canonical=groupUrl(url);if(!towns.some(t=>t.id===pageId)||!canonical||!name.trim())throw Error("Inserisci nome e URL diretto del gruppo Facebook.");
if(state.groups.some(g=>g.pageId===pageId&&g.url===canonical))throw Error("Gruppo già registrato per questa pagina.");
return {...state,groups:[...state.groups,{pageId,name:name.trim().slice(0,160),url:canonical,status:"DA_VERIFICARE",rules:false,acceptsPages:false,notes:""}]}}
function used(state,pageId,date){return state.requests.filter(x=>x.pageId===pageId&&x.date===date).length}
function change(state,index,status,rules,acceptsPages,notes,date){const g=state.groups[index];if(!g||!statuses.includes(status))throw Error("Stato non valido.");
let requests=state.requests.slice();
const recorded=requests.some(x=>x.pageId===g.pageId&&x.url===g.url);
if(status==="RICHIESTA_INVIATA"&&!recorded){if(!rules||!acceptsPages)throw Error("Prima verifica le regole e che il gruppo ammetta le Pagine.");
if(used(state,g.pageId,date)>=LIMIT)throw Error("Limite operativo giornaliero raggiunto.");
requests.push({pageId:g.pageId,url:g.url,date});}
if(status==="IDONEO"&&(!rules||!acceptsPages))throw Error("Verifica entrambe le condizioni.");
const groups=state.groups.map((x,i)=>i===index?{...x,status,rules:!!rules,acceptsPages:!!acceptsPages,notes:String(notes||"").slice(0,500)}:x);
return {groups,requests};}
const api={towns,LIMIT,statuses,day,groupUrl,empty,add,used,change};if(typeof module!=="undefined")module.exports=api;else root.ZTDGroups=api;
})(typeof globalThis!=="undefined"?globalThis:this);