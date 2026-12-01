
(()=>{
'use strict';
const library=window.ATLANTE_SCHOOL_LIBRARY||[];
const subjectName={topografia:'Topografia',progettazione:'Progettazione',italiano:'Italiano',storia:'Storia',matematica:'Matematica',estimo:'Estimo',inglese:'Inglese',cantieri:'Cantiere',geopedologia:'Geopedologia'};
let showAll=false;
// Analisi automatica di tutte le lezioni già disponibili, senza creare progetti duplicati.
const prepared=new Map();for(const s of library)for(const l of s.lessons){if(typeof l.text==='string'&&l.text.trim()){const q={source:l.text,subject:subjectName[s.id]||s.name,step:0};prepared.set(l.id,analyzeProjectC(q,false))}}
window.atlanteLibraryC=prepared;
function select(subject){const s=String(subject||'').toLowerCase();if(/lettere/.test(s))return library.filter(x=>['italiano','storia'].includes(x.id));if(/statica|progett/.test(s))return library.filter(x=>x.id==='progettazione');if(/cantier/.test(s))return library.filter(x=>x.id==='cantieri');if(/geoped/.test(s))return library.filter(x=>x.id==='geopedologia');if(/estimo/.test(s))return library.filter(x=>x.id==='estimo');return library.filter(x=>subjectName[x.id]?.toLowerCase()===s)}
function renderLibrary(){const host=document.getElementById('schoolLibrary');if(!host||project().step!==0)return;const p=project(),chosen=showAll?library:select(p.subject),pdfBase='../scuola-audio/fascicoli/';
host.innerHTML='<div class="row"><div><strong>SCUOLA AUDIO · LEZIONI PRONTE</strong><p class="note">9 materie · '+library.reduce((n,x)=>n+x.lessons.length,0)+' lezioni già preparate. Nessun login Google necessario.</p></div><a href="../scuola-audio/" target="_blank" rel="noopener">Apri Scuola Audio originale</a></div>'+
'<div class="row"><label class="cloudcheck"><input type="checkbox" id="libraryAll" '+(showAll?'checked':'')+'> Mostra tutte le materie</label></div>'+
(chosen.length?chosen.map(s=>'<section class="library-subject"><div class="row"><b>'+esc(s.name)+'</b><a href="'+pdfBase+esc(s.id)+'.pdf" target="_blank" rel="noopener">Fascicolo PDF · '+esc(s.count)+'</a></div>'+s.lessons.map(l=>{const exists=db.projects.some(q=>q.schoolLesson===l.id);return '<div class="cloudfile"><div><b>'+esc(l.title)+'</b><small>Spiegazione didattica già pubblicata · '+(prepared.has(l.id)?'Analisi automatica: '+prepared.get(l.id).terms+' termini, '+prepared.get(l.id).phenomena+' schede':'Testo non disponibile')+'</small></div><button type="button" class="primary" data-school-lesson="'+esc(l.id)+'">'+(exists?'Riprendi lezione':'Studia questa lezione')+'</button></div>'}).join('')+'</section>').join(''):'<p class="note">Nessuna lezione predisposta per questa materia. Seleziona un’altra materia o mostra tutte.</p>')+
'<p class="note">Le spiegazioni sono rielaborazioni didattiche della Scuola Audio originale, non trascrizioni integrali dei PDF dei docenti. I materiali nuovi di Classroom sono nella sezione separata sottostante.</p>';
}
document.addEventListener('change',e=>{if(e.target.id==='libraryAll'){showAll=e.target.checked;renderLibrary()}else if(e.target.id==='subject'){showAll=false;renderLibrary()}});
document.addEventListener('click',e=>{const b=e.target.closest('#schoolLibrary [data-school-lesson]');if(!b)return;const key=b.dataset.schoolLesson,s=library.find(x=>x.lessons.some(l=>l.id===key)),l=s?.lessons.find(x=>x.id===key);if(!l)return;let q=db.projects.find(x=>x.schoolLesson===key);if(!q){q=fresh(l.title,subjectName[s.id]||s.name);q.schoolLesson=key;q.source=l.text;q.filename='Scuola Audio · '+l.title;q.schoolFascicolo='../scuola-audio/fascicoli/'+s.id+'.pdf';db.projects.push(q);if(!save()){db.projects.pop();notify('Archivio locale pieno: esporta il backup.');return}}stopSpeech();inverse=false;db.current=q.id;analyzeProjectC(q,true);render();notify('Comprensione aperta: '+l.title);});
window.atlanteSchoolLibrary=renderLibrary;
renderLibrary();
})();
