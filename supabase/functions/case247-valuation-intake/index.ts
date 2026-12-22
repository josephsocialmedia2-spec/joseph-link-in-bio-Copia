// Migration preview only. No production database or outbound mail writes.
const origin="https://josephsocialmedia2-spec.github.io";
const towns=new Set(["avigliana","almese","rubiana","villar-dora","caprie","condove","sant-ambrogio-di-torino","chiusa-di-san-michele","vaie","san-didero","borgone-susa","bussoleno","chianocco","susa","mompantero","san-giorio-di-susa","villar-focchiardo","venaus","giaglione","gravere","exilles","salbertrand","oulx","sauze-d-oulx","cesana-torinese","claviere","novalesa","moncenisio","pragelato","bardonecchia","chiomonte","sant-antonino-di-susa","rivoli","giaveno","grugliasco","torino","moncalieri","collegno","pianezza","borgaro-torinese","valgioie","beinasco"]);
const reply=(status:number,data:unknown)=>new Response(JSON.stringify(data),{status,headers:{"content-type":"application/json","cache-control":"no-store","access-control-allow-origin":origin,"vary":"origin"}});
const seen=new Map<string,number>();
const rates=new Map<string,{count:number,until:number}>();
const text=(v:unknown,n:number)=>typeof v==="string"&&v.trim().length<=n?v.trim():"";
const hash=async(s:string)=>Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(s)))).map(x=>x.toString(16).padStart(2,"0")).join("");
Deno.serve(async(req)=>{
 if(req.headers.get("origin")!==origin)return reply(403,{error:"ORIGIN"});
 if(req.method==="OPTIONS")return new Response(null,{status:204,headers:{"access-control-allow-origin":origin,"access-control-allow-methods":"POST, OPTIONS","access-control-allow-headers":"content-type"}});
 if(req.method!=="POST")return reply(405,{error:"METHOD"});
 const now=Date.now();
 for(const [k,v] of rates)if(v.until<=now)rates.delete(k);
 for(const [k,v] of seen)if(v<=now)seen.delete(k);
 const ip=await hash(req.headers.get("x-forwarded-for")?.split(",")[0]||"unknown");
 const rate=rates.get(ip)||{count:0,until:now+60000};
 if(rate.count>=5||rates.size>=10000||seen.size>=10000)return reply(429,{error:"RATE_LIMIT"});
 rate.count++;rates.set(ip,rate);
 let p:Record<string,unknown>;
 try{const raw=await req.text();if(raw.length>12000)return reply(413,{error:"SIZE"});p=JSON.parse(raw);if(!p||typeof p!=="object"||Array.isArray(p))throw Error();}catch{return reply(400,{error:"JSON"});}
 if(p.website)return reply(422,{error:"HONEYPOT"});
 if(p.test_mode!==true||p.dry_run!==true||p.test_marker!=="[TEST_CASE247_IGNORE]")return reply(403,{error:"TEST_ONLY"});
 const town=text(p.town_id,80),event=text(p.event_id,100),name=text(p.name,150),email=text(p.email,200),phone=text(p.phone,40),address=text(p.address,200),sqm=Number(p.sqm);
 if(!towns.has(town)||!address||!name||!/^\S+@\S+\.\S+$/.test(email)||!/^\+?[0-9 ()-]{7,30}$/.test(phone)||!Number.isFinite(sqm)||sqm<1||sqm>100000||!p.privacy||!/^[a-zA-Z0-9_-]{8,100}$/.test(event)||!["Appartamento","Villa","Casa indipendente","Altro"].includes(String(p.property_type)))return reply(422,{error:"VALIDATION"});
 const fingerprint=await hash([town,address.toLowerCase(),email.toLowerCase(),phone.replace(/\D/g,"")].join("|"));
 const eventHash=await hash(event);
 const duplicate=seen.has(fingerprint)||seen.has(eventHash);
 seen.set(fingerprint,now+900000);seen.set(eventHash,now+900000);
 return reply(duplicate?200:201,{ok:true,duplicate,event_id:event,test_mode:true,dry_run:true,publication_allowed:false,crm_written:false,email_sent:false,
 lead_preview:{id:null,organization_id:null,contact_id:null,property_id:null,created_at:null,updated_at:null,external_event_key:event,page_source_path:"/valutazione/",campaign_key:text(p.utm_campaign||p.campaign,120),inquiry_type:"VALUATION",stated_intent:"Richiesta analisi comparativa",preferred_channel:"email",sell_timeline:text(p.timeline,80),stage:"NEW",marketing_consent_inferred:false},
 owner_reply:"Gentile Cliente, La ringraziamo per la Sua richiesta. Predisporremo un'analisi comparativa basata su dati verificabili. Cordiali saluti, Immobiliare La Sacra — Joseph Malafronte e Geom. Christian Raimondi, tel. 371 370 8294.",
 internal_notification:"[TEST_CASE247_IGNORE] Richiesta valutazione simulata; nessun invio esterno."});
});
