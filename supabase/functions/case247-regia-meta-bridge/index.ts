import { createClient } from "npm:@supabase/supabase-js@2.78.0";

// CASE247 broker. Never exposes a token without a separate machine-to-machine secret.
// Requires current Meta authorization AND a verified, enabled territorial registry row.
const PROJECT = "qmeftxsdfeyqozwoivzo";
const BASE = "https://" + PROJECT + ".supabase.co";
const GRAPH = "https://graph.facebook.com/v26.0/";
const json=(status:number,value:unknown)=>new Response(JSON.stringify(value),{status,headers:{
  "content-type":"application/json; charset=utf-8","cache-control":"no-store","x-content-type-options":"nosniff",
  "referrer-policy":"no-referrer","vary":"authorization",
}});
const env=(key:string)=>Deno.env.get(key)||"";
const bytes=(s:string)=>new TextEncoder().encode(s);
async function authorized(req:Request):Promise<boolean>{
  const expected=env("CASE247_REGIA_BRIDGE_KEY");
  const provided=req.headers.get("x-case247-regia-key")||"";
  if(expected.length<48||provided.length!==expected.length)return false;
  const [a,b]=await Promise.all([crypto.subtle.digest("SHA-256",bytes(expected)),crypto.subtle.digest("SHA-256",bytes(provided))]);
  const left=new Uint8Array(a),right=new Uint8Array(b);
  let diff=0; for(let i=0;i<left.length;i++)diff|=left[i]^right[i];
  return diff===0;
}
function secretKey(){
  const x=env("SUPABASE_SERVICE_ROLE_KEY");
  if(!x)throw Error("BACKEND_AUTH_UNAVAILABLE");
  return x;
}
const from64=(s:string)=>Uint8Array.from(atob(s),x=>x.charCodeAt(0));
const to64=(a:Uint8Array)=>btoa(String.fromCharCode(...a));
async function metaCipherKey(mode:string){
  if(mode==="aes256-hkdf-meta-v1"){
    const secret=env("CASE247_META_APP_SECRET");
    if(!secret)throw Error("META_ENCRYPTION_KEY_MISSING");
    const material=await crypto.subtle.importKey("raw",bytes(secret),"HKDF",false,["deriveKey"]);
    return crypto.subtle.deriveKey({name:"HKDF",hash:"SHA-256",salt:bytes("case247:"+PROJECT),
      info:bytes("meta-token-encryption:v1")},material,{name:"AES-GCM",length:256},false,["decrypt","encrypt"]);
  }
  if(mode==="aes256-env-v1"){
    const hex=env("CASE247_TOKEN_ENCRYPTION_KEY");
    if(!/^[a-f0-9]{64}$/i.test(hex))throw Error("META_ENCRYPTION_KEY_MISSING");
    return crypto.subtle.importKey("raw",Uint8Array.from(hex.match(/../g)!.map(x=>parseInt(x,16))),
      {name:"AES-GCM",length:256},false,["decrypt","encrypt"]);
  }
  throw Error("TOKEN_FORMAT_UNSUPPORTED");
}
async function decrypt(stored:string){
  const [mode,iv,ct,...rest]=String(stored).split(".");
  if(rest.length||!mode||!iv||!ct)throw Error("TOKEN_FORMAT_UNSUPPORTED");
  const key=await metaCipherKey(mode);
  return new TextDecoder().decode(await crypto.subtle.decrypt({name:"AES-GCM",iv:from64(iv)},key,from64(ct)));
}
async function encrypt(value:string,original:string){
  const mode=original.split(".")[0];
  const iv=crypto.getRandomValues(new Uint8Array(12));
  const key=await metaCipherKey(mode);
  const enc=new Uint8Array(await crypto.subtle.encrypt({name:"AES-GCM",iv},key,bytes(value)));
  return [mode,to64(iv),to64(enc)].join(".");
}
async function graph(path:string,token:string,fields:string){
  const u=new URL(GRAPH+path);
  u.searchParams.set("fields",fields);
  const r=await fetch(u,{headers:{authorization:"Bearer "+token},signal:AbortSignal.timeout(14000),cache:"no-store"});
  const j=await r.json().catch(()=>({}));
  if(!r.ok||j.error)throw Error("META_GRAPH_AUTH_OR_PERMISSION_FAILED");
  return j;
}
async function pages(token:string){
  const result:any[]=[]; let cursor="";
  for(let i=0;i<12;i++){
    const u=new URL(GRAPH+"me/accounts");
    u.searchParams.set("fields","id,name,tasks,access_token,instagram_business_account{id,username}");
    u.searchParams.set("limit","100");
    if(cursor)u.searchParams.set("after",cursor);
    const r=await fetch(u,{headers:{authorization:"Bearer "+token},signal:AbortSignal.timeout(16000),cache:"no-store"});
    const j=await r.json().catch(()=>({}));
    if(!r.ok||!Array.isArray(j.data))throw Error("META_PAGES_UNAVAILABLE");
    result.push(...j.data);
    if(!j.paging?.next)return result;
    const next=String(j.paging?.cursors?.after||"");
    if(!next||next===cursor)throw Error("META_CURSOR_INVALID");
    cursor=next;
  }
  throw Error("META_PAGE_LIST_TRUNCATED");
}
async function refreshIfNeeded(service:any,record:any,token:string){
  let expiry=record.token_expires_at?Date.parse(record.token_expires_at):NaN;
  if(!Number.isFinite(expiry)){
    // Legacy OAuth may omit the expiry. Ask Meta's official debug_token endpoint:
    // never treat a missing local timestamp as proof of an unlimited token.
    const id=env("CASE247_META_APP_ID"),secret=env("CASE247_META_APP_SECRET");
    if(!id||!secret)throw Error("META_TOKEN_EXPIRY_UNKNOWN");
    try{
      const u=new URL(GRAPH+"debug_token");
      u.searchParams.set("input_token",token);
      const checked=await fetch(u,{headers:{authorization:"Bearer "+id+"|"+secret},
        signal:AbortSignal.timeout(14000),cache:"no-store"});
      const result=await checked.json().catch(()=>({}));
      const data=result.data||{};
      if(!checked.ok||data.is_valid!==true||String(data.app_id)!==id)
        throw Error("META_TOKEN_DEBUG_VALIDATION_FAILED");
      if(!Number.isFinite(Number(data.expires_at))||Number(data.expires_at)<1)
        throw Error("META_TOKEN_EXPIRY_UNVERIFIABLE");
      expiry=Number(data.expires_at)*1000;
      if(expiry<=Date.now())throw Error("META_TOKEN_EXPIRED_REAUTH_REQUIRED");
      const updated=await service.from("case247_meta_credentials").update({
        token_expires_at:new Date(expiry).toISOString(),updated_at:new Date().toISOString()
      }).eq("singleton",true).eq("encrypted_token",record.encrypted_token);
      if(updated.error)throw Error("META_EXPIRY_PERSISTENCE_FAILED");
    }catch(error){
      if(error instanceof Error&&error.message.startsWith("META_"))throw error;
      throw Error("META_TOKEN_EXPIRY_UNKNOWN");
    }
  }
  const remaining=expiry-Date.now();
  let fresh=token,notice="VALID";
  if(remaining<7*86400000){
    const id=env("CASE247_META_APP_ID"),secret=env("CASE247_META_APP_SECRET");
    if(id&&secret&&remaining>0){
      try{
        const u=new URL(GRAPH+"oauth/access_token");
        u.searchParams.set("grant_type","fb_exchange_token");
        u.searchParams.set("client_id",id);
        u.searchParams.set("client_secret",secret);
        u.searchParams.set("fb_exchange_token",token);
        const resp=await fetch(u,{signal:AbortSignal.timeout(15000),cache:"no-store"});
        const answer=await resp.json().catch(()=>({}));
        if(resp.ok&&typeof answer.access_token==="string"&&answer.access_token.length>30&&Number(answer.expires_in)>86400){
          fresh=answer.access_token;
          const nextExpiry=new Date(Date.now()+Number(answer.expires_in)*1000).toISOString();
          const crypted=await encrypt(fresh,record.encrypted_token);
          const {error}=await service.from("case247_meta_credentials").update({
            encrypted_token:crypted,token_expires_at:nextExpiry,
            updated_at:new Date().toISOString()
          }).eq("singleton",true).eq("encrypted_token",record.encrypted_token);
          if(error)throw Error("META_TOKEN_REFRESH_PERSIST_FAILED");
          notice="REFRESHED";
        }else{notice="REAUTHORIZATION_RECOMMENDED";}
      }catch{notice="REAUTHORIZATION_RECOMMENDED";}
    }else{
      notice="REAUTHORIZATION_RECOMMENDED";
    }
  }
  if(remaining<=0&&notice!=="REFRESHED")throw Error("META_TOKEN_EXPIRED_REAUTH_REQUIRED");
  return {token:fresh,notice};
}
Deno.serve(async(req:Request)=>{
  if(req.method!=="POST")return json(405,{error:"METHOD_NOT_ALLOWED"});
  if(!(await authorized(req)))return json(401,{error:"BROKER_AUTH_FAILED"});
  if(!env("SUPABASE_URL")||!env("SUPABASE_SERVICE_ROLE_KEY"))return json(503,{error:"BACKEND_UNAVAILABLE"});
  const mode=req.headers.get("x-case247-bridge-mode")||"metadata";
  if(mode==="credentials")return json(403,{error:"PUBLICATION_DISABLED",publication_allowed:false});
  if(mode!=="metadata")return json(400,{error:"INVALID_BRIDGE_MODE"});
  const service=createClient(BASE,secretKey(),{auth:{persistSession:false,autoRefreshToken:false}});
  const expected:Record<string,string>={"central":"1402024242991896","avigliana":"1369886826218533","almese":"1382063551667161","villar-dora":"1501277173066343"};
  const rows=await service.from("case247_territorial_meta_accounts").select("town_id,platform,provider_id,page_id,public_url,verified_at,verified_by,publishing_enabled,status").eq("platform","facebook");
  if(rows.error)return json(503,{error:"SUPABASE_ACCOUNT_QUERY_FAILED",publication_allowed:false});
  const accounts:Record<string,unknown>={};
  for(const row of rows.data||[]){
    if(expected[row.town_id]!==String(row.provider_id)||String(row.page_id)!==String(row.provider_id)||row.publishing_enabled!==false||!row.verified_by||!row.verified_at)continue;
    accounts[row.town_id]={facebook:{provider_id:row.provider_id,url:row.public_url,status:row.status,publishing_enabled:false}};
  }
  return json(200,{ok:true,accounts,publication_allowed:false,registry_only:true,approved_channels:0,inventory_count:Object.keys(accounts).length});
});
