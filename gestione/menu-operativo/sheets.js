/* Direct official Google Sheets API. OAuth token is held in memory only. */
(function(root){
"use strict";
const TAB="CASE247_Operazioni",HEADER=["event_id","tipo","timestamp","payload_json"];
class Sheets{
 constructor(id,token,request=fetch){if(!/^[A-Za-z0-9_-]{20,}$/.test(id))throw Error("ID foglio non valido");this.id=id;this.token=token;this.request=request;this.base="https://sheets.googleapis.com/v4/spreadsheets/"+id;this.refs=new Map()}
 async call(path,method="GET",body){const response=await this.request(this.base+path,{method,headers:{Authorization:"Bearer "+this.token,"Content-Type":"application/json"},...(body?{body:JSON.stringify(body)}:{})});if(!response.ok){if(response.status===401||response.status===403)throw Error("Accesso Google scaduto o non autorizzato");throw Error("Google Sheets: HTTP "+response.status)}return response.json()}
 valuePath(range){return "/values/"+encodeURIComponent(range)}
 async init(){let meta=await this.call("?fields=properties(title),sheets(properties(sheetId,title))");const names=meta.sheets.map(s=>s.properties.title);if(!names.includes("Rubrica")||!names.includes("Farming")||!names.includes("Passaparola"))throw Error("Non è il CRM ZTD atteso. Nessuna modifica.");if(names.includes(TAB))return this.events();
  // Only after deliberate operator confirmation. No contact rows copied.
  const existing=new Set(meta.sheets.map(s=>s.properties.sheetId));let id=24700001;while(existing.has(id))id++;
  try {await this.call(":batchUpdate","POST",{requests:[
    {addSheet:{properties:{sheetId:id,title:TAB,gridProperties:{rowCount:1000,columnCount:4,frozenRowCount:1}}}},
    {updateCells:{start:{sheetId:id,rowIndex:0,columnIndex:0},rows:[{values:HEADER.map(v=>({userEnteredValue:{stringValue:v}}))}],fields:"userEnteredValue"}}
  ]})}catch(e){throw Error("Creazione non confermata: verifica il foglio, non ripetere alla cieca. "+e.message)}
  return this.events()

 }
 async events(){let r=await this.call(this.valuePath(TAB+"!A1:D"));return root.Case247.parseRows(r.values||[])}
 async inspect(){const m=await this.call("?fields=properties(title),sheets(properties(sheetId,title))");const tabs=m.sheets.map(s=>s.properties.title);if(!["Rubrica","Farming","Passaparola"].every(t=>tabs.includes(t)))throw Error("Il foglio non corrisponde al CRM ZTD.");return {title:m.properties.title,ready:tabs.includes(TAB)}}
 async contacts(){const ranges=["Rubrica!W12:W","Rubrica!N12:N","Rubrica!G12:G"].map(x=>"ranges="+encodeURIComponent(x)).join("&");let r=await this.call("/values:batchGet?"+ranges);let [ids,towns,states]=r.valueRanges.map(x=>(x.values||[]).map(row=>row[0]||""));this.refs=new Map();ids.forEach((raw,i)=>{const id=String(raw||"").trim();if(id&&!this.refs.has(id))this.refs.set(id,{zone:root.Case247.zoneFor(towns[i]),town:towns[i],blocked:/non ricontattare|no agenzie|opposizion/i.test(states[i])});else if(id)this.refs.set(id,{blocked:true,ambiguous:true})});return this.refs}
 async append(event){return this.call(this.valuePath(TAB+"!A:D")+":append?valueInputOption=RAW&insertDataOption=INSERT_ROWS","POST",{values:[root.Case247.toRow(event)]})}
}
// Tokens never leave this page or enter persistent browser storage.
Sheets.authorize=async function(cfg,onAuthorized,onError){
 const u=new URL(cfg.url),m=u.pathname.match(/^\/spreadsheets\/d\/([A-Za-z0-9_-]{20,})(?:\/|$)/);if(u.origin!=="https://docs.google.com"||!m||!(/^[A-Za-z0-9_.-]+\.apps\.googleusercontent\.com$/.test(cfg.client)))throw Error("Configurazione Google non valida");
 if(!root.google?.accounts?.oauth2)await new Promise((ok,no)=>{const s=document.createElement('script');s.src='https://accounts.google.com/gsi/client';s.onload=ok;s.onerror=()=>no(Error('Google Identity non raggiungibile'));document.head.append(s)});
 const client=root.google.accounts.oauth2.initTokenClient({client_id:cfg.client,scope:'https://www.googleapis.com/auth/spreadsheets',callback:r=>{if(r.error||!r.access_token)return onError(Error('Accesso non concesso'));onAuthorized(new Sheets(m[1],r.access_token));},error_callback:()=>onError(Error('Autorizzazione Google interrotta'))});client.requestAccessToken({prompt:'consent'});
};
root.Case247Sheets=Sheets;
})(window);
