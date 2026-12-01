'use strict';
// Porting web deterministico di ATLANTE OCME C 3.1; nessuna dipendenza esterna.
const atlanteCRows=[["igneo","ignea ignee igneo ignei","latino","ignis → igneus","di fuoco; in geologia, di origine magmatica"],["magmatico","magmatiche magmatica magmatici magmatico","greco antico (via magma)","μάγμα (magma)","relativo al magma, roccia fusa"],["magma","magma magmi","greco antico","μάγμα ← μαγ- + -μα; affine a μάσσω","impasto; materiale roccioso fuso"],["goniometro","goniometro goniometri","greco antico","γωνία (gonia) + μέτρον (metron)","strumento per misurare gli angoli"],["goniometria","goniometria","greco antico","γωνία + μέτρον","misurazione degli angoli"],["memoria","memoria","latino","memoria; memor","capacità di ricordare"],["mnemonico","mnemonico mnemonica mnemoniche mnemonici","greco antico","μνημονικός","relativo al ricordo"],["mnemotecnica","mnemotecnica mnemotecniche","greco antico","μνήμη + τέχνη","tecnica per ricordare"],["metodo","metodo metodi","greco antico","μέθοδος","procedimento per raggiungere uno scopo"],["tecnica","tecnica tecniche","greco antico","τέχνη","modo di fare qualcosa"],["antifrasi","antifrasi","greco antico","ἀντί + φράσις","dire il contrario di ciò che si intende"],["orogenesi","orogenesi","greco antico","ὄρος + γένεσις","formazione delle montagne"],["apprendere","apprendere apprendimento","latino","apprehendere","imparare; in origine afferrare"],["fantasia","fantasia","greco antico","φαντασία","immaginazione"],["passivo","passivo passiva","latino","passivus, da pati","che subisce anziché agire"],["attivo","attivo attiva","latino","activus, da agere","che agisce"],["creatività","creatività","latino (tramite creativo)","creare","capacità di creare"],["potenzialità","potenzialità","latino (tramite potenziale)","potentia","capacità possibile"],["assimilare","assimilare assimilazione","latino","assimilare, da similis","rendere simile; fare proprio"],["curiosità","curiosità","latino","curiositas","desiderio di conoscere"],["emozione","emozione emozioni","latino (attraverso il francese)","emovere","sentimento che ci coinvolge"],["esperienza","esperienza","latino","experientia","conoscenza ottenuta facendo o osservando"],["motivazione","motivazione","latino (indiretto)","movere","ragione che spinge ad agire"],["solido","solido solida solidi solide","latino","solidus","compatto; in fisica, non liquido né gassoso"],["solidificazione","solidificazione solidificano solidifica","latino (elementi della parola)","solidus + facere","passaggio allo stato solido"],["raffreddare","raffredda raffreddano raffreddamento","latino (via freddo)","frigidus","perdita di calore; diminuzione della temperatura"],["granito","granito","latino (via grano)","granum","granello; roccia con cristalli visibili"],["sedimentario","sedimentarie sedimentaria","latino","sedimentum","relativo ai materiali depositati"],["metamorfismo","metamorfiche metamorfismo","greco antico","μετά + μορφή","cambiamento di forma; trasformazione delle rocce"],["pedogenesi","pedogenesi","greco antico","πέδον + γένεσις","formazione del suolo"],["sismologia","sismologia","greco antico","σεισμός + λόγος","studio dei terremoti"],["geologia","geologia","greco antico","γῆ + λόγος","studio della Terra"],["topografia","topografia","greco antico","τόπος + γραφή","descrizione e rappresentazione dei luoghi"],["ironia","ironia","greco antico","εἰρωνεία","dissimulazione; dire qualcosa lasciando intendere altro"],["antitesi","antitesi","greco antico","ἀντί + θέσις","contrapposizione"],["aristocrazia","aristocrazia","greco antico","ἄριστος + κράτος","governo dei migliori; classe nobiliare nel contesto storico"],["prassi","prassi","greco antico","πρᾶξις","azione, pratica"],["comprensione","comprensione","latino","comprehendere","afferrare con la mente"],["labile","labile labili","latino","labi → labĭlis","che può scivolare; non stabile"],["ozio","ozio ozi","latino","ōtium","inattività o tempo libero dalle occupazioni"]];
const atlanteCSheets={
  "magma": {
    "origine": "Greco antico μάγμα, attraverso il latino magma; affine a μάσσω.",
    "parti": [
      [
        "μαγ- (MAG)",
        "Tema verbale",
        "Impastare"
      ],
      [
        "-μα (MA)",
        "Suffisso nominale",
        "Risultato dell’azione di impastare"
      ]
    ],
    "significato": "Impasto: ciò che risulta dall’impastare.",
    "azioneLing": "Impastare (non è il meccanismo geologico).",
    "fonti": [
      "https://www.treccani.it/vocabolario/magma/",
      "https://grammars.alpheios.net/smyth/xhtml/body.1_div1.3_div2.19.html"
    ],
    "fenomeni": [
      {
        "materia": "Geopedologia",
        "definizione": "Materiale roccioso totalmente o parzialmente fuso sotto la superficie terrestre, che può contenere cristalli e gas.",
        "causa": "Condizioni che permettono la fusione: aumento della temperatura, diminuzione della pressione o presenza di volatili come acqua.",
        "azione": "Fusione parziale o totale della roccia; non impastamento meccanico.",
        "effetto": "Formazione di magma.",
        "relazioni": "Se raggiunge la superficie è detto lava. Raffreddandosi e solidificandosi può formare rocce magmatiche.",
        "esempio": "Il granito deriva dal consolidamento in profondità di magma.",
        "riserva": "Spiegazione di riferimento, non inferenza dal testo scolastico.",
        "fonti": [
          "https://opentextbc.ca/physicalgeology2ed/chapter/3-2-magma-and-magma-formation/",
          "https://www.treccani.it/vocabolario/magma/"
        ]
      }
    ]
  },
  "labile": {
    "origine": "Latino tardo labĭlis, dal verbo labi.",
    "parti": [
      [
        "LAB-",
        "Tema verbale",
        "Scivolare, cadere, scorrere"
      ],
      [
        "-ILIS",
        "Suffisso aggettivale",
        "In questo caso possibilità o predisposizione a scivolare"
      ]
    ],
    "significato": "Che può scivolare; che non è stabile.",
    "azioneLing": "Scivolare: compiere un movimento.",
    "fonti": [
      "https://www.treccani.it/vocabolario/labile/",
      "https://pressbooks.bccampus.ca/greeklatinroots/chapter/%C2%A787-the-latin-suffixes-bilis-e-ble-and-ilis-e-ile/"
    ],
    "fenomeni": [
      {
        "materia": "Statica",
        "definizione": "Sistema che mantiene almeno un grado di libertà cinematico non impedito dai vincoli.",
        "causa": "Vincoli indipendenti insufficienti oppure geometria dei vincoli inefficace.",
        "azione": "Possibilità di traslare o ruotare senza violare i vincoli ideali.",
        "effetto": "Labilità cinematica: la struttura può cambiare configurazione; non è stabilizzata.",
        "relazioni": "Un corpo rigido piano ha tre gradi di libertà. Il solo numero dei vincoli non basta: occorre verificarne indipendenza e disposizione.",
        "esempio": "Trave su due carrelli orizzontali: resta libera la traslazione orizzontale.",
        "riserva": "Il movimento è possibile, non necessariamente in atto. Fonte scolastica: fascicolo di esercizi, non dispensa originale.",
        "fonti": [
          "Vincoli_strutture_soluzioni.pdf, esercizi 01 e 06, p. 1",
          "https://www.treccani.it/vocabolario/labile/"
        ]
      }
    ]
  },
  "magmatico": {
    "origine": "Italiano magmatico, da magma (greco μάγμα).",
    "parti": [
      [
        "magma",
        "Base",
        "Impasto; in geologia materiale roccioso fuso"
      ],
      [
        "formazione aggettivale",
        "Derivazione",
        "Relativo a; scomposizione del suffisso non verificata separatamente"
      ]
    ],
    "significato": "Relativo al magma.",
    "azioneLing": "Non esprime direttamente un’azione.",
    "fonti": [
      "https://www.treccani.it/vocabolario/magmatico/"
    ],
    "fenomeni": [
      {
        "materia": "Geopedologia",
        "definizione": "Le rocce magmatiche o ignee derivano dal consolidamento di magma o lava.",
        "causa": "Raffreddamento del materiale roccioso fuso.",
        "azione": "Solidificazione, con eventuale cristallizzazione.",
        "effetto": "Formazione di rocce magmatiche.",
        "relazioni": "Il consolidamento può avvenire in profondità oppure in superficie.",
        "esempio": "Granito, basalto e ossidiana.",
        "riserva": "Scheda relativa alle rocce magmatiche, non a ogni uso dell’aggettivo.",
        "fonti": [
          "Testo sulle rocce ignee fornito dall’utente",
          "https://www.treccani.it/vocabolario/magma/"
        ]
      }
    ]
  },
  "ozio": {
    "origine": "Latino ōtium (sostantivo neutro). Origine remota non verificata.",
    "parti": [
      [
        "oti-",
        "Base lessicale; segmentazione grammaticale didattica",
        "Il significato di tempo libero è attestato per la parola intera, non per un verbo originario documentato."
      ],
      [
        "-um",
        "Terminazione grammaticale",
        "Marca nominale, non causa o effetto"
      ]
    ],
    "significato": "Condizione di inattività o tempo libero dalle occupazioni; anche riposo.",
    "azioneLing": "Non contiene un verbo di azione documentato; indica una condizione.",
    "fonti": [
      "https://www.treccani.it/vocabolario/ozio/",
      "https://atlas.perseus.tufts.edu/dictionaries/entry/urn%3Acite2%3Ascaife-viewer%3Adictionary-entries.atlas_v1%3Alat.ls.perseus-eng2-n33211/"
    ],
    "fenomeni": [
      {
        "materia": "Italiano",
        "definizione": "Condizione di chi non svolge le occupazioni abituali o utili; periodo di riposo.",
        "causa": "Assenza o sospensione delle occupazioni, volontaria oppure imposta.",
        "azione": "Astenersi dalle occupazioni; non necessariamente da ogni attività.",
        "effetto": "Tempo libero dagli impegni abituali, destinabile a riposo o altre attività.",
        "relazioni": "Ozio non equivale necessariamente a pigrizia.",
        "esempio": "Una pausa dopo il lavoro consente di riposare.",
        "riserva": "Schema concettuale, non legge causale universale.",
        "fonti": [
          "https://www.treccani.it/vocabolario/ozio/"
        ]
      },
      {
        "materia": "Storia e letteratura latina",
        "definizione": "Nella cultura romana, tempo libero dagli affari pubblici, anche dedicato agli studi.",
        "causa": "Assenza o sospensione dei negotia.",
        "azione": "Dedicare il tempo al riposo, alle cure private o agli studi.",
        "effetto": "Possibilità di attività non legate agli affari pubblici.",
        "relazioni": "Otium si contrappone a negotium; non esclude l’attività intellettuale.",
        "esempio": "Un romano libero dagli impegni pubblici può dedicarsi alla lettura.",
        "riserva": "Esempio didattico, non episodio storico specifico.",
        "fonti": [
          "https://www.treccani.it/vocabolario/ozio/"
        ]
      }
    ]
  }
};
function makeEngine(rows,sheets){
 const objective="L'obiettivo finale è la comprensione della parola e la comprensione del fenomeno.";
 const lex=new Map(); for(const [lemma,forms,lingua,radice,base] of rows)for(const forma of forms.split(" "))lex.set(forma,{lemma,forma,lingua,radice,base,fonte:"https://www.treccani.it/vocabolario/ricerca/"+encodeURIComponent(lemma)+"/"});
 const stop=new Set("il lo la i gli le un uno una di del dello della dei degli delle da dal dalla dalle a al alla alle in nel nella nei nelle con per tra fra e o ed si che quando come anche detta dette detti detto ne sono è essere ha hanno non oppure se questo questa questi queste".split(" "));
 function analyze(source,subject=""){
  const tokens=/\p{L}+(?:['’-]\p{L}+)*/gu, terms=new Map(),unknown=new Set(),edits=[],out=[];let pos=0,offset=0;
  for(const m of source.matchAll(tokens)){const key=m[0].toLocaleLowerCase("it"),v=lex.get(key);if(!v){if(!stop.has(key))unknown.add(key);continue}const prefix=source.slice(pos,m.index)+m[0];out.push(prefix);offset+=prefix.length;const addition=" ["+v.base+"]";edits.push({start:offset,end:offset+addition.length});out.push(addition);offset+=addition.length;pos=m.index+m[0].length;if(!terms.has(v.lemma))terms.set(v.lemma,{...v,termine:m[0],forms:[],occurrences:[]});const term=terms.get(v.lemma);if(!term.forms.includes(m[0]))term.forms.push(m[0]);term.occurrences.push(m.index)}
  out.push(source.slice(pos));const annotated=out.join("");let rebuilt=annotated;for(const e of edits.slice().reverse())rebuilt=rebuilt.slice(0,e.start)+rebuilt.slice(e.end);
  const words=[...terms.values()].map(t=>({...t,scheda:sheets[t.lemma]||null}));
  const alias={Progettazione:["Statica"],"Progettazione / Statica":["Statica"],"Geopedologia / Estimo":["Geopedologia","Estimo"],"Progettazione e Costruzioni":["Statica"],Lettere:["Italiano","Storia e letteratura latina"],Storia:["Storia e letteratura latina"]};const allowed=new Set([subject,...(alias[subject]||[])]);
  const phenomena=[],missing=[];
  for(const t of words){const items=t.scheda?.fenomeni||[];const selected=items.filter(f=>!subject||allowed.has(f.materia));if(!selected.length)missing.push(t.lemma);for(const f of selected){const i=t.occurrences[0];let start=i,end=i;while(start>0&&!/[.!?\n]/.test(source[start-1]))start--;while(end<source.length&&!/[.!?\n]/.test(source[end]))end++;if(end<source.length)end++;phenomena.push({...f,lemma:t.lemma,estratto:source.slice(start,end).trim()})}}
  return {objective,source,annotated,integrity:rebuilt===source,words,phenomena,missing,unknown:[...unknown],annotations:edits.length};
 }
 return {analyze,objective,count:lex.size,schede:Object.keys(sheets).length};
}
function makePanel(engine,esc){
 const render=(source,subject,result)=>{const a=result||engine.analyze(source,subject);
 const ref=s=>/^https:\/\/[a-z0-9.-]+\//i.test(s)?`<a href="${esc(s)}" target="_blank" rel="noopener noreferrer">${esc(s)}</a>`:esc(s);
 const refs=arr=>`<div class="note">Fonti / riferimenti: ${arr.map(ref).join(" · ")}</div>`;
 const dl=arr=>arr.map(([k,v])=>`<p><b>${esc(k)}:</b> ${esc(v)}</p>`).join("");
 const words=a.words.map(w=>`<details><summary><b>${esc(w.lemma.toUpperCase())}</b> — ${esc(w.base)}</summary>${dl([["Forme nel testo",w.forms.join(", ")],["Origine",w.scheda?.origine||w.lingua],["Radice o derivazione",w.radice]])}${w.scheda?`<table><thead><tr><th>Componente</th><th>Funzione</th><th>Significato</th></tr></thead><tbody>${w.scheda.parti.map(p=>`<tr>${p.map(v=>`<td>${esc(v)}</td>`).join("")}</tr>`).join("")}</tbody></table>${dl([["Significato complessivo",w.scheda.significato],["Azione linguistica",w.scheda.azioneLing]])}${refs(w.scheda.fonti)}`:`<p class="note">Scomposizione dettagliata non disponibile: voce iniziale da verificare.</p>${refs([w.fonte])}`}</details>`).join("");
 const phenomena=a.phenomena.map(f=>`<details open><summary><b>${esc(f.lemma.toUpperCase())} — ${esc(f.materia)}</b></summary>${dl([["Estratto originale (occorrenza)",f.estratto],["Definizione",f.definizione],["Causa / condizione",f.causa],["Azione / processo",f.azione],["Effetto",f.effetto],["Relazioni",f.relazioni],["Esempio",f.esempio],["Limite",f.riserva]])}${refs(f.fonti)}</details>`).join("");
 return `<div class="ocme-c"><p><b>${esc(engine.objective)}</b></p><p class="note">Motore deterministico locale, senza IA. ${engine.count} forme, ${engine.schede} schede approfondite. Le glosse sono aggiunte: non riscrivono il testo e non dimostrano che tutte le nozioni siano comprese.</p><h3>Testo integrale annotato</h3><div class="original">${esc(a.annotated||"Nessun testo.")}</div><h3>1 · Comprensione della parola</h3>${words||"<p>Nessun termine riconosciuto.</p>"}<h3>2 · Comprensione del fenomeno</h3><p class="note">Schede disciplinari di riferimento, non relazioni dedotte automaticamente dal testo.</p>${phenomena||"<p>Nessuna scheda corrispondente alla materia.</p>"}<h3>3 · Integrità e lacune</h3><p>${a.integrity?"Testo originale ricostruibile senza perdite di caratteri.":"Errore di integrità."} · ${a.annotations} annotazioni.</p><details><summary>Termini senza voce (${a.unknown.length})</summary><p>${esc(a.unknown.join(", ")||"Nessuno")}</p></details><details><summary>Schede disciplinari mancanti o fuori materia (${a.missing.length})</summary><p>${esc(a.missing.join(", ")||"Nessuna")}</p></details></div>`;
 };return {render};
}
const atlanteCEngine=makeEngine(atlanteCRows,atlanteCSheets);
const atlanteCPanel=makePanel(atlanteCEngine,v=>String(v??'').replace(/[<>&"']/g,c=>({'<':'&lt;','>':'&gt;','&':'&amp;','"':'&quot;',"'":'&#39;'}[c])));
globalThis.atlanteC={...atlanteCEngine,...atlanteCPanel};
