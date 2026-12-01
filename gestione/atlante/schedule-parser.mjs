/* Conservative parser for the Galilei weekly timetable. Returns [] on layout mismatch. */
const days=['Lunedì','Martedì','Mercoledì','Giovedì','Venerdì'];
const times=/^\d{1,2}[.,:]\d{2}$/;
const clock=s=>s.replace(/[.,]/,':').padStart(5,'0');
function lesson(s){s=s.trim().toUpperCase().replace(/[*\.\s]+$/g,'');if(/^TOPOGRAFIA$|^TOPOGR$/.test(s))return 'Topografia';if(/^PROG$|^PROGETT$|^PROGETTAZIONE$/.test(s))return 'Progettazione';if(/^MAT$|^MATEM$|^MATEMATICA$/.test(s))return 'Matematica';if(/^LETT$|^LETTERE$/.test(s))return 'Lettere';if(/^INGL$|^INGLESE$/.test(s))return 'Inglese';if(/^ESTIMO$/.test(s))return 'Estimo';if(/^CANT$|^CANTIERE$/.test(s))return 'Cantiere';if(/^G\.E\.E$|^GEE$/.test(s))return 'G.E.E.';return ''}
export function parseSchedule(items){
 const points=items.filter(v=>v.str?.trim()&&v.transform).map(v=>({s:v.str.trim(),x:v.transform[4]+(v.width||0)/2,y:v.transform[5]}));
 const heading=points.find(v=>/\b2\s*S\s+CAT\b/i.test(v.s)&&points.some(w=>Math.abs(w.y-v.y)<3&&/ORARIO/i.test(w.s)));if(!heading)return [];
 const next=points.filter(v=>v.y<heading.y-15&&/ORARIO/i.test(v.s)).sort((a,b)=>b.y-a.y)[0]?.y??-Infinity;
 const zone=points.filter(v=>v.y<heading.y-10&&v.y>next+3);
 const dateHead=days.map(day=>zone.find(v=>v.s.toLocaleLowerCase('it').startsWith(day.toLocaleLowerCase('it'))));if(dateHead.some(x=>!x))return [];
 const timeRows=[];for(const p of zone.filter(v=>times.test(v.s)).sort((a,b)=>b.y-a.y)){const row=timeRows.find(r=>Math.abs(r.y-p.y)<2.5);if(row)row.p.push(p);else timeRows.push({y:p.y,p:[p]})}
 const rows=timeRows.filter(r=>r.p.length>=5);if(rows.length!==2||rows[0].p.length!==rows[1].p.length)return [];
 const top=rows[0].p.sort((a,b)=>a.x-b.x),bottom=rows[1].p.sort((a,b)=>a.x-b.x), candidates=zone.filter(v=>v.y<rows[1].y-8&&v.y>rows[1].y-42&&lesson(v.s));
 let day=-1;const out=[],used=new Set();for(let i=0;i<top.length;i++){const a=top[i],b=bottom[i],start=clock(a.s),end=clock(b.s);if(Math.abs(a.x-b.x)>12||end<=start)return [];if(start==='17:00')day++;if(day<0||day>4)return [];const maxDistance=Math.min(i?Math.abs(a.x-top[i-1].x):Infinity,i+1<top.length?Math.abs(a.x-top[i+1].x):Infinity)/2;const near=candidates.filter(v=>!used.has(v)&&Math.abs(v.x-a.x)<maxDistance).sort((a,b)=>b.y-a.y);if(!near.length)return [];const chosen=near[0];used.add(chosen);const date=dateHead[day].s.replace(new RegExp('^'+days[day],'i'),'').trim();out.push([days[day]+(date?' '+date:''),start,end,lesson(chosen.s)])}return day===4?out:[];
}
