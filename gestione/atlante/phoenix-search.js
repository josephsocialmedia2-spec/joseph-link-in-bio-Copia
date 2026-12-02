/* PHOENIX IMAGE SEARCH — local mnemonic suggestions, not explanations. */
(()=>{
'use strict';
const normalize=s=>String(s||'').normalize('NFD').replace(/\p{M}/gu,'').toLowerCase().replace(/[^a-z]/g,'');
const examples={
 petrologia:[['Barile di petrolio','letterale','oil barrel'],['Pietra + orologio','fonetica','stone clock'],['Geologo con lente','semantica','geologist magnifying glass rock']],
 petrografia:[['Pietra con graffiti','letterale','rock engraving petroglyph'],['Giraffa di pietra','fonetica','stone giraffe statue'],['Mappa geologica','semantica / funzionale','geological map']],
 litologia:[['Litro di latte','letterale','milk carton liter'],['Letto di pietra','fonetica','stone bed'],['Campioni di rocce','semantica','rock collection samples']],
 polimorfismo:[['Polipo che cambia forma','letterale','mimic octopus'],['Poliziotto addormentato','fonetica','sleeping policeman'],['Diamante e grafite','semantica','diamond graphite']],
 birifrangenza:[['Boccale di birra con frangia','letterale / fonetica','beer mug fringe'],['Due birre sdoppiate','fonetica / significato','two beer glasses'],['Cristallo di calcite su linea','funzionale','calcite double refraction']]
};
const lexicon=('nettuno bue re gatto cane mago torcia locusta nota mela mano martello trave libro vulcano roccia orologio metro compasso casa rana sole luna stella porta ruota nave ago palla scala fiore pesce dado tavolo naso toro muro faro lago moto sasso tetto fuoco acqua termometro barile petrolio pietra graffiti giraffa mappa litro latte letto polipo poliziotto diamante grafite birra frangia cristallo lente calcite ananas tropico trottola astronauta astronautica ape arco arpa albero aquila arancia anello automobile autobus avvoltoio banana balena balestra bicicletta bicchiere bottiglia borsa bosco botte bottone braccio bruco caffettiera calcolatrice calamita calamaio candela cannone canoa cappello carrello carta cartello castello cavallo chiave chiodo chitarra cigno cilindro cinghiale circo colonna corda corvo corona coniglio coppa coltello computer cuscino cucchiaio delfino dentiera deserto divano drago elefante elica elmo falco farfalla ferro finestra fionda foglia formica forno gallina gabbia gallo gesso ghiaccio ghianda goccia gorilla grillo gru guanto imbuto isola lampada lanterna lavagna leone limone lupo macchina matita medusa melone merlo microscopio moneta montagna mosca mulino ombrello orso ottagono palma panda pappagallo pallone panino pantofola papera penna pera pianoforte piccone piede pinza piramide ponte porco pozzo quadro quadrato quaderno racchetta ragno razzo riccio rondine rosa sacco salvagente scimmia scopa scudo serpente sigaro siringa slitta spada spazzola specchio spillo spugna stivale talpa tartaruga tazza telefono telescopio tigre topo torre treno triangolo tromba uccello uovo violino vite zaino zebra').split(' ');
function lcs(a,b){const row=Array(b.length+1).fill('');for(const x of a){let prev='';for(let j=1;j<=b.length;j++){const old=row[j];row[j]=x===b[j-1]?prev+x:row[j-1].length>row[j].length?row[j-1]:row[j];prev=old}}return row[b.length]}
function phonetic(s){return normalize(s).replace(/qu/g,'k').replace(/ch/g,'k').replace(/gh/g,'g').replace(/gn/g,'N').replace(/gli/g,'L').replace(/sc(?=[ei])/g,'S').replace(/c(?=[ei])/g,'C').replace(/g(?=[ei])/g,'J').replace(/c/g,'k').replace(/h/g,'').replace(/(.)\1+/g,'$1')}
function ranked(term,encode){const a=encode(term);if(!a)return [];return lexicon.map(word=>{const b=encode(word),match=lcs(a,b);return {word,match,score:match.length/Math.max(a.length,b.length),coverage:match.length/a.length}}).filter(x=>normalize(x.word)!==normalize(term)&&x.match.length>=2&&x.coverage>=.5&&x.score>=.40).sort((a,b)=>b.score-a.score||b.match.length-a.match.length||a.word.localeCompare(b.word,'it'))}
function alternatives(term){const raw=String(term||'').trim().slice(0,80),n=normalize(raw);if(!n)return [];
 if(examples[n])return examples[n].map(([assoc,type,query])=>({assoc,type,query,note:'Esempio mnemonico proposto · da verificare con richiamo inverso'}));
 const literal=ranked(raw,normalize)[0],sound=ranked(raw,phonetic).find(x=>x.word!==literal?.word);
 return [
 literal?{assoc:literal.word,type:'Assonanza letterale',query:literal.word,note:'Lettere corrispondenti in ordine: '+literal.match+' · da validare'}:{assoc:raw,type:'Ricerca letterale diretta',query:raw,note:'Nessun gancio letterale sufficiente nel dizionario locale'},
 sound?{assoc:sound.word,type:'Somiglianza fonetica indicativa',query:sound.word,note:'Confronto grafema-suono semplificato, non trascrizione fonetica IPA · da validare'}:{assoc:raw,type:'Ricerca fonetica manuale',query:raw+' illustrazione',note:'Nessun gancio fonetico distinto sufficientemente simile'},
 {assoc:raw,type:'Ricerca semantica diretta',query:raw+' schema illustrato',note:'Ricerca del fenomeno o oggetto; non equivale a una spiegazione verificata'}
 ];
}
window.atlantePhoenixEngine={alternatives,lcs,normalize,phonetic};
const by=id=>document.getElementById(id);
let currentKey='',chosen='',selected=-1,proposals=[];
const available=()=>typeof project==='function'&&project()?.step===3&&project()?.approved&&!inverse&&!!card()&&window.atlanteMChain?.stage(project())===2;
function search(q){if(available())window.atlanteVisual?.search(q)}
function google(q){const u=new URL('https://www.google.com/search');u.searchParams.set('tbm','isch');u.searchParams.set('q',q);return u.href}
function paint(){const host=by('phoenixAlternatives');if(!host)return;host.replaceChildren();
 const heading=document.createElement('div');heading.className='phoenix-title';heading.textContent='PHOENIX IMAGE SEARCH · 3 alternative';host.append(heading);
 const word=document.createElement('strong');word.className='phoenix-target';word.textContent=chosen||'Seleziona un termine nella scheda';host.append(word);
 for(const [i,a] of proposals.entries()){const row=document.createElement('div');row.className='phoenix-alt';const b=document.createElement('button');b.type='button';b.dataset.phoenixOption=String(i);b.setAttribute('aria-pressed',String(i===selected));const title=document.createElement('strong');title.textContent=(i+1)+'. '+a.assoc;const type=document.createElement('small');type.textContent=a.type;const note=document.createElement('small');note.className='phoenix-note';note.textContent=a.note;b.append(title,type,note);
 const link=document.createElement('a');link.textContent='Google ↗';link.href=google(a.query);link.target='_blank';link.rel='noopener noreferrer';const use=document.createElement('button');use.type='button';use.dataset.phoenixUse=String(i);use.textContent='Usa';row.append(b,use,link);host.append(row)}
}
function choose(word){if(!available())return;const w=String(word||'').trim().slice(0,80);if(!normalize(w))return;
 chosen=w;proposals=alternatives(w);selected=proposals.length?0:-1;paint();
 if(proposals.length)search(proposals[0].query);
 const input=by('phoenixWord');if(input)input.value=w;mark();
}
function mark(){document.querySelectorAll('#phoenixTerms [data-phoenix-word]').forEach(b=>b.setAttribute('aria-pressed',String(normalize(b.dataset.phoenixWord)===normalize(chosen))))}
function chips(host,text){const re=/[\p{L}][\p{L}\p{M}'’-]*/gu;let start=0;for(const m of text.matchAll(re)){host.append(document.createTextNode(text.slice(start,m.index)));const w=m[0];if(normalize(w).length>=4){const b=document.createElement('button');b.type='button';b.className='phoenix-keyword';b.dataset.phoenixWord=w;b.textContent=w;host.append(b)}else host.append(document.createTextNode(w));start=m.index+w.length}host.append(document.createTextNode(text.slice(start)))}
function render(){const panel=by('phoenixAlternatives'),host=by('phoenixTerms');if(panel)panel.hidden=!available();if(!available()){currentKey='';chosen='';selected=-1;proposals=[];if(panel)panel.replaceChildren();return}
 const p=project(),c=card(),key=p.id+'|'+c.id;if(key!==currentKey){currentKey=key;chosen='';selected=-1;proposals=[]}
 if(host){host.replaceChildren();const txt=document.createElement('div');txt.className='phoenix-source';chips(txt,[c.label,c.meaning].filter(Boolean).join('\n'));host.append(txt);
 const form=document.createElement('form');form.id='phoenixTermForm';const input=document.createElement('input');input.id='phoenixWord';input.type='search';input.maxLength=80;input.placeholder='Altra parola del materiale…';input.setAttribute('aria-label','Termine della lezione');input.value=chosen;const b=document.createElement('button');b.type='submit';b.textContent='Proponi';form.append(input,b);host.append(form);
 const hint=document.createElement('p');hint.className='note';hint.textContent='Clicca una parola o inserisci un termine della fonte. Scegli e raccogli l’immagine prima di costruire il P.A.V.';host.append(hint)
 }paint();mark();
}
document.addEventListener('click',e=>{const use=e.target.closest('#phoenixAlternatives [data-phoenix-use]');if(use&&available()){const a=proposals[Number(use.dataset.phoenixUse)];if(a)window.atlanteMChain?.useProposal(chosen,a);return}const w=e.target.closest('#phoenixTerms [data-phoenix-word]');if(w){choose(w.dataset.phoenixWord);return}const b=e.target.closest('#phoenixAlternatives [data-phoenix-option]');if(b&&available()){const i=Number(b.dataset.phoenixOption);if(proposals[i]){selected=i;paint();search(proposals[i].query)}}});
document.addEventListener('submit',e=>{if(e.target.id!=='phoenixTermForm')return;e.preventDefault();if(!available())return;const raw=by('phoenixWord').value.trim(),p=project(),c=card(),source=[p.source,c.label,c.meaning].join(' ').normalize('NFC').toLocaleLowerCase('it');const tokens=raw.normalize('NFC').toLocaleLowerCase('it').match(/[\p{L}\p{M}]+/gu)||[];const vocabulary=new Set(source.match(/[\p{L}\p{M}]+/gu)||[]);if(!tokens.length||tokens.some(w=>!vocabulary.has(w))){notify('Inserisci una parola effettivamente presente nel materiale o nella scheda.');return}choose(raw)});
window.atlantePhoenix={render,choose};render();
})();
