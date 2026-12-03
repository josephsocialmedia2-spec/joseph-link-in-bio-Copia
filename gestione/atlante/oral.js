(()=>{
'use strict';
const small='zero uno due tre quattro cinque sei sette otto nove dieci undici dodici tredici quattordici quindici sedici diciassette diciotto diciannove'.split(' '),tens=['','','venti','trenta','quaranta','cinquanta','sessanta','settanta','ottanta','novanta'];
function integer(n){if(n<20)return small[n];if(n<100){const u=n%10;let t=tens[Math.floor(n/10)];if(u===1||u===8)t=t.slice(0,-1);return t+(u?(u===3?'tré':small[u]):'')}if(n<1000){const r=n%100,k=Math.floor(n/100);let prefix=(k===1?'':small[k])+'cento';if(r>=80&&r<90)prefix=prefix.slice(0,-1);return prefix+(r?integer(r):'')}if(n<1000000){const k=Math.floor(n/1000),r=n%1000;return(k===1?'mille':integer(k)+'mila')+(r?integer(r):'')}return String(n).split('').map(d=>small[Number(d)]).join(' ')}
function number(v){const [a,b]=v.split(',');return (a.length>1&&a[0]==='0'?a.split('').map(d=>small[+d]).join(' '):integer(+a))+(b?' virgola '+b.split('').map(d=>small[+d]).join(' '):'')}
const letters={x:'ics',y:'ipsilon',z:'zeta',m:'emme',q:'cu',n:'enne',a:'a',b:'bi',c:'ci'};
const ops={'=':'uguale','≠':'diverso da','>':'maggiore di','<':'minore di','≥':'maggiore o uguale a','≤':'minore o uguale a','+':'più','−':'meno','-':'meno','×':'per','*':'per','⋅':'per','÷':'diviso','/':'diviso'};
function convert(raw){let s=String(raw??'').replace(/\r\n/g,'\n').trim(),issues=[];
 if(/https?:\/\/|www\./i.test(s))issues.push('collegamenti web');
 if(/(^|\n)\s*\|.*\||(?:\t[^\n]*){2,}/.test(s))issues.push('tabelle o colonne');
 if(/\\|[{}\[\]∑∫√∞±∓]/u.test(s))issues.push('formule composte da esplicitare');
 if(/\d+\s*-\s*\d+(?![\d-])/.test(s)&&!/[=+−×÷]/.test(s)&&!/\b\d{4}-\d{2}-\d{2}\b/.test(s))issues.push('intervallo o sottrazione ambigua');
 if(/\d+\.\d+/.test(s)||/\d+\s*\/\s*\d+\s*\/\s*\d+/.test(s))issues.push('notazione numerica ambigua');
 if(/(?:come (?:vedi|si vede|mostrato)|\bguarda (?:lo|la|il|qui)|qui sopra|qui sotto|nel grafico|nella figura|nella tabella|(?:vedi|vedere) (?:figura|tabella|schema))/i.test(s))issues.push('riferimenti visivi');
 s=s.replace(/^\s{0,3}#{1,6}\s+/gm,'').replace(/\*\*([^*\n]+)\*\*/g,'$1').replace(/__([^_\n]+)__/g,'$1').replace(/^\s*(?:[-•▪●]|\d+[.)])\s+/gm,'').replace(/^\s*[-–—]{3,}\s*$/gm,'').replace(/^\s*>\s+/gm,'');
 for(const [re,val] of [[/\bad es\./gi,'ad esempio'],[/\bes\./gi,'ad esempio'],[/\becc\./gi,'eccetera'],[/\bpag(?:g)?\.\s*/gi,'pagina '],[/\bpp\.\s*/gi,'pagine '],[/\bfig\.\s*/gi,'figura '],[/\bIMU\b/g,'imposta municipale propria'],[/\bPOS\b/g,'piano operativo di sicurezza'],[/\bPSC\b/g,'piano di sicurezza e coordinamento'],[/\bDPI\b/g,'dispositivi di protezione individuale'],[/\bDPC\b/g,'dispositivi di protezione collettiva'],[/\bPDF\b/g,'documento digitale'],[/\bpH\b/g,'pi acca'],[/\bkN\b/g,'chilonewton'],[/\bkg\b/g,'chilogrammi'],[/\bkm\b/g,'chilometri'],[/\bcm\b/g,'centimetri'],[/\bmm\b/g,'millimetri'],[/\bmq\b/g,'metri quadrati']])s=s.replace(re,val);
 s=s.replace(/\b(?:PCI|ITA|STO|EST|ING|GEO)\s+\d+\s*[—–-]\s*/g,'');
 s=s.replace(/\b(\d{4})-(\d{2})-(\d{2})\b/g,(all,y,m,d)=>{const months=['','gennaio','febbraio','marzo','aprile','maggio','giugno','luglio','agosto','settembre','ottobre','novembre','dicembre'];return +m>=1&&+m<=12&&+d>=1&&+d<=31?integer(+d)+' '+months[+m]+' '+integer(+y):all});
 s=s.replace(/(\d+(?:,\d+)?)\s*%/g,(_,v)=>number(v)+' per cento').replace(/(\d+(?:,\d+)?)\s*°/g,(_,v)=>number(v)+' gradi').replace(/(\d+(?:,\d+)?)\s*€/g,(_,v)=>number(v)+' euro');
 s=s.replace(/\b([xyzmnqabc])\s*\^\s*([23])\b/gi,(_,v,n)=>letters[v.toLowerCase()]+(n==='2'?' al quadrato':' al cubo')).replace(/\b([xyzmnqabc])([²³])/gi,(_,v,n)=>letters[v.toLowerCase()]+(n==='²'?' al quadrato':' al cubo'));
 s=s.replace(/\b(\d+)\s*\/\s*(\d+)\b/g,(_,n,d)=>number(n)+' diviso '+number(d));
 if(/[\\/]/.test(s))issues.push('divisione non disambiguata');
 s=s.replace(/\b([xyzmnqk])['′](?=\s|[=+−*<>.,;)]|$)/gi,(_,v)=>(letters[v.toLowerCase()]||'cappa')+' primo');
 s=s.replace(/\b(mx|xy|yx|ax|bx)\b/g,v=>[...v].map(x=>letters[x]).join(' per '));
 s=s.replace(/(?<![\p{L}\d])-(?=\s*\d)/gu,' meno ').replace(/(?<=[\dxyzmnqk])\s*-\s*(?=[\dxyzmnqk]\b|\d)/g,' meno ');
 s=s.replace(/\b(\d+(?:,\d+)?)\s*([xyzmnqabc])\b/gi,(_,v,l)=>number(v)+' '+letters[l.toLowerCase()]);
 s=s.replace(/\b([xyzmnqabc])\s*([=≠<>≤≥+−×÷⋅*/-])\s*/gi,(_,v,o)=>letters[v.toLowerCase()]+' '+ops[o]+' ');
 s=s.replace(/([=≠<>≤≥+−×÷⋅*/])\s*([xyzmnqabc])\b/gi,(_,o,v)=>' '+ops[o]+' '+letters[v.toLowerCase()]+' ');
 s=s.replace(/(?<![\p{L}\d])-(?=\s*\d)/gu,' meno ').replace(/(?<=\d)\s*-\s*(?=\d)/g,' meno ');
 s=s.replace(/[=≠<>≤≥+−×÷⋅*]/g,o=>' '+ops[o]+' ').replace(/\b\d+(?:,\d+)?\b/g,number);
 s=s.replace(/\b(?:AC|BC|AB|CD|AD|BD)\b/g,v=>[...v].map(l=>({A:'a',B:'bi',C:'ci',D:'di'}[l])).join(' ')).replace(/\b[xyzmnqk]\b/g,v=>letters[v]||'cappa').replace(/π/g,'pi greco').replace(/[—–]/g,', ').replace(/\s*;\s*/g,'. ').replace(/[ \t]+/g,' ').replace(/ +\n/g,'\n').trim();
 if(/[\d=≠<>≤≥+−×÷⋅*/^%°€$#_|\x60\\{}[\]√∑∫∞±∓²³⁰¹⁴⁵⁶⁷⁸⁹₀₁₂₃₄₅₆₇₈₉]/u.test(s)||/[\p{Sm}\p{Sc}]/u.test(s))issues.push('simboli non convertiti');
 if(/\b[A-Z]{2,}\b/.test(s)||/\b(?:prof|dott|sig|art|cap|n|num)\./i.test(s))issues.push('sigle o abbreviazioni non riconosciute');
 if(/\b(?:mx|xy|yx|ax|bx|sin|cos|tan)\b/.test(s)||/(?:\b(?:ics|ipsilon|emme|cu|zeta|cappa)\s*-|-\s*(?:uno|due|tre|quattro|cinque|sei|sette|otto|nove|zero)\b)/.test(s))issues.push('prodotto o funzione da pronunciare per esteso');
 return{ok:!issues.length&&!!s,text:s,issues:[...new Set(issues)]}}
function sentence(s){return /[.!?]$/.test(s)?s:s+'.'}
function make(title,body,recap){const h=convert(title),v=convert(body),r=recap?convert(recap):null,issues=[...h.issues,...v.issues,...(r?.issues||[])];if(!h.ok||!v.ok||(r&&!r.ok))return{ok:false,issues:issues.length?issues:['testo vuoto'],text:''};
 const paras=v.text.split(/\n+/).map(s=>s.trim()).filter(Boolean),last=paras.at(-1),summary=r?.text||(last.match(/[^.!?]+[.!?]?/g)||[last]).slice(-2).join(' ').trim();
 return{ok:true,issues:[],text:'Oggi parliamo di '+sentence(h.text)+'\n\n'+paras.map((p,i)=>(i?'Passiamo ora al punto successivo. ':'')+sentence(p)).join('\n\n')+'\n\nPrima di concludere, riprendiamo '+(r?'i concetti fondamentali. ':'le ultime regole. ')+sentence(summary)}}
window.atlanteOral={convert,make,integer,number};
})();