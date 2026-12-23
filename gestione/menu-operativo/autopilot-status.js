/* Public production ledger, read-only. Independent of OAuth/CRM journal. */
(function(root){
  'use strict';
  const REPO='josephsocialmedia2-spec/joseph-link-in-bio-Copia';
  const BASE='https://raw.githubusercontent.com/'+REPO+'/main/';
  const IDS={'1402024242991896':'Facebook Centrale','1369886826218533':'Facebook Avigliana','1382063551667161':'Facebook Almese','1501277173066343':'Facebook Villar Dora','17841415827906266':'Instagram'};
  function localDay(now=new Date()) {return new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Rome',year:'numeric',month:'2-digit',day:'2-digit'}).format(now);}
  function linkAllowed(value,channel){try{const u=new URL(value);return u.protocol==='https:'&&(channel==='17841415827906266'?['www.instagram.com','instagram.com']:['www.facebook.com','facebook.com']).includes(u.hostname)&&u.pathname!=='/';}catch{return false;}}
  function summarize(ledger,config,now=new Date()) {
    const day=localDay(now), channels=Object.fromEntries(Object.entries(IDS).map(([id,name])=>[id,{name,count:0,links:[]} ])), seen=new Set(), links=new Set(), errors=[];
    const slots=(config.slots||[]).map(s=>({slot:s.hour,hour:s.scheduled_from&&day>=s.scheduled_from?s.scheduled_hour:s.hour,ok:0}));
    for(const [key,camp] of Object.entries(ledger.campaigns||{})){
      if(!key.startsWith(day+'-'))continue;
      const slot=slots.find(s=>Number(key.slice(-2))===s.slot);
      for(const [id,r] of Object.entries(camp.rows||{})){
        if(!IDS[id])continue;
        if(r.errore||['INTENT','ESITO_INCERTO','ERRORE','DA_VERIFICARE','REMOTE_MATCH_REQUIRES_REVIEW'].includes(r.stato))errors.push({slot:key,channel:IDS[id],status:r.stato});
        if(r.stato!=='PUBBLICATO'||r.errore||!/^\d+(?:_\d+)?$/.test(r.post_id||'')||!linkAllowed(r.permalink,id)||seen.has(r.post_id)||links.has(r.permalink))continue;
        seen.add(r.post_id);links.add(r.permalink);channels[id].count++;channels[id].links.push({slot:key,url:r.permalink});if(slot)slot.ok++;
      }
    }
    const currentHour=Number(new Intl.DateTimeFormat('en-GB',{timeZone:'Europe/Rome',hour:'2-digit',hourCycle:'h23'}).format(now));
    const currentMin=Number(new Intl.DateTimeFormat('en-GB',{timeZone:'Europe/Rome',minute:'2-digit'}).format(now));
    const pending=slots.filter(s=>s.ok<5&&((currentHour*60+currentMin)>=s.hour*60+7));
    const next=slots.find(s=>s.ok<5&&s.hour*60+7>currentHour*60+currentMin);
    const stamp=Date.parse(ledger.checked_at_utc||'');
    return {day,total:seen.size,channels:Object.values(channels),errors,slots,pending,next,checked:ledger.checked_at_utc||null,stale:!Number.isFinite(stamp)||localDay(new Date(stamp))!==day,run:/^\d+$/.test(ledger.run_id||'')?String(ledger.run_id):null,canary:ledger.autopilot_canary?.status==='VERIFIED'?'Ricevuta registrata, certificazione separata':'Non certificato',reels:'Pubblicazione automatica Reel non certificata'};
  }
  function summarizeReels(ledger,day){
    const queue=Object.entries((ledger?.days?.[day]||{}).queue||{}),ids=new Set(),urls=new Set();let completed=0,rendered=0;const items=[];
    for(const [slot,q] of queue){if(q.qa_asset?.status==='PASS'&&q.sha256===q.qa_asset.sha256)rendered++;let ok=0;for(const [id,r] of Object.entries(q.rows||{})){if(IDS[id]&&r.stato==='PUBBLICATO'&&r.format==='reel'&&!r.errore&&/^\d+(?:_\d+)?$/.test(r.post_id||'')&&linkAllowed(r.permalink,id)&&!ids.has(r.post_id)&&!urls.has(r.permalink)){ids.add(r.post_id);urls.add(r.permalink);ok++;}}if(ok===5)completed++;items.push({slot,title:q.title||'Reel',ok});}
    return {rendered,completed,receipts:ids.size,items,checked:ledger?.checked_at_utc||null,run:/^\d+$/.test(ledger?.run_id||'')?String(ledger.run_id):null};
  }
  async function load(){const opts={cache:'no-store',credentials:'omit',redirect:'error'};const [a,b,r]=await Promise.all([fetch(BASE+'campagne/case247/auto-feed/eight-slot-ledger.json',opts),fetch(BASE+'config/case247-eight-slots.json',opts),fetch(BASE+'campagne/case247/auto-feed/reel-publish-ledger.json',opts).catch(()=>null)]);if(!a.ok||!b.ok)throw Error('Registro non raggiungibile');const s=summarize(await a.json(),await b.json());s.reelData=r?.ok?summarizeReels(await r.json(),s.day):null;return s;}
  function mount(host){
    const make=(tag,txt)=>{const e=document.createElement(tag);if(txt!==undefined)e.textContent=txt;return e;};
    const line=make('p','Caricamento del registro produttivo…');line.setAttribute('role','status');host.append(line);
    load().then(s=>{if(!host.isConnected)return;line.textContent=s.day+' · '+s.total+' ricevute uniche Meta / '+(s.slots.length*5)+' · '+(s.stale?'ultimo aggiornamento non odierno':'dati del registro odierno');
      const list=make('ul');for(const ch of s.channels){const li=make('li',ch.name+': '+ch.count);const last=ch.links.at(-1);if(last){const a=make('a',' · ultimo post');a.href=last.url;a.target='_blank';a.rel='noopener noreferrer';li.append(a);}list.append(li);}host.append(list);
      host.append(make('p',s.pending.length?'Slot scaduti da recuperare: '+s.pending.map(x=>String(x.hour).padStart(2,'0')+':00').join(', '):'Nessuno slot scaduto incompleto nel registro.'));
      host.append(make('p',s.next?'Prossimo slot previsto: '+String(s.next.hour).padStart(2,'0')+':00 Europe/Rome':'Nessun altro slot previsto oggi'));
      host.append(make('p','Anomalie/INTENT da verificare: '+s.errors.length+' · Canary: '+s.canary+' · '+(s.reelData?'Reel cloud: '+s.reelData.rendered+'/3 render verificati; '+s.reelData.completed+'/3 completati su 5 canali; '+s.reelData.receipts+' ricevute':s.reels)));
      if(s.reelData){const ul=make('ul');for(const r of s.reelData.items)ul.append(make('li',r.slot+' · '+r.title+' · '+r.ok+'/5 ricevute'));host.append(ul);if(s.reelData.run){const l=make('a','Apri run Reel');l.href='https://github.com/'+REPO+'/actions/runs/'+s.reelData.run;l.target='_blank';l.rel='noopener noreferrer';host.append(l);}}
      if(s.checked)host.append(make('p','Ultima lettura del motore: '+s.checked));
      if(s.run){const link=make('a','Apri ultimo run GitHub Actions');link.href='https://github.com/'+REPO+'/actions/runs/'+s.run;link.target='_blank';link.rel='noopener noreferrer';host.append(link);}
      host.append(make('p','Le ricevute non equivalgono a verifica pubblica di tutte le bacheche; lo stato effettivo della pianificazione Actions richiede il report del programma. Nessuna scrittura CRM.'));
    }).catch(()=>{if(host.isConnected)line.textContent='Registro produttivo non verificabile: non posso confermare pubblicazioni o pianificazione.'});
  }
  const api={summarize,summarizeReels,localDay,mount};if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.Case247AutopilotStatus=api;
})(typeof window!=='undefined'?window:globalThis);
