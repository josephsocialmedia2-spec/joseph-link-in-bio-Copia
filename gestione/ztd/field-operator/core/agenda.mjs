// ZTD Field Operator – pure scheduling engine, minutes since local midnight.
// One local calendar day. Preview only: caller confirms before persistence.
// Fixed and active blocks remain unchanged; no implicit compression or rollover.
export function reschedule(tasks,{from,delay=0,now=480,close=1140}={}){
 const int=Number.isInteger;
 if(!Array.isArray(tasks)||!int(delay)||delay<0||delay>1440||!int(now)||!int(close)||now<0||close>1440||now>close)throw Error("Parametri non validi");
 const ids=new Set();
 const all=tasks.map(t=>{
  if(!t||typeof t.id!=="string"||!t.id||ids.has(t.id)||!int(t.start)||!int(t.end)||t.start<0||t.end>1440||t.start>=t.end||!["fixed","flex"].includes(t.kind)||!["pending","done","active"].includes(t.status))throw Error("Attività non valida");
  ids.add(t.id);
  if((t.earliest!==undefined&&(!int(t.earliest)||t.earliest<0||t.earliest>1440))||(t.latest!==undefined&&(!int(t.latest)||t.latest<0||t.latest>1440))||(t.earliest??0)>(t.latest??1440))throw Error("Finestra non valida");
  return {...t};
 }).sort((a,b)=>a.start-b.start||a.end-b.end||a.id.localeCompare(b.id));
 const idx=all.findIndex(t=>t.id===from);
 if(idx<0||all[idx].kind!=="flex"||all[idx].status!=="pending")throw Error("Seleziona un compito flessibile non iniziato");
 const moving=all.slice(idx).filter(t=>t.kind==="flex"&&t.status==="pending");
 const movable=new Set(moving.map(t=>t.id)), kept=all.filter(t=>!movable.has(t.id)),deferred=[];
 const protectedBlocks=kept.filter(t=>t.kind==="fixed"||t.status==="active");
 for(let i=1;i<protectedBlocks.length;i++)if(protectedBlocks[i].start<protectedBlocks[i-1].end)throw Error("Vincoli fissi sovrapposti: revisione manuale");
 let cursor=Math.max(now,all[idx].start)+delay;
 for(const t of moving){
  const duration=t.end-t.start,limit=Math.min(close,t.latest??close);
  let start=Math.max(cursor,t.start,t.earliest??0,now);
  const blocks=[...kept].sort((a,b)=>a.start-b.start||a.end-b.end);
  for(const b of blocks){if(b.end<=start)continue;if(start+duration<=b.start)break;start=Math.max(start,b.end)}
  if(start+duration>limit){deferred.push({...t,reason:"Nessuna finestra disponibile; riprogrammazione da confermare"});continue}
  kept.push({...t,start,end:start+duration});cursor=start+duration;
 }
 return {scheduled:kept.sort((a,b)=>a.start-b.start||a.end-b.end),deferred};
}
