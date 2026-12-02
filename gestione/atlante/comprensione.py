"""Analisi deterministica ATLANTE, senza IA."""
import re
import json
STOP=set("il lo la i gli le un uno una di del dello della dei degli delle da dal dalla dalle a al alla alle in nel nella nei nelle con per tra fra e o ed si che quando come anche detta dette detti detto ne sono è essere ha hanno non oppure se questo questa questi queste".split())
ALIASES={"Progettazione":["Statica"],"Progettazione / Statica":["Statica"],"Progettazione e Costruzioni":["Statica"],"Geopedologia / Estimo":["Geopedologia","Estimo"],"Lettere":["Italiano","Storia e letteratura latina"],"Storia":["Storia e letteratura latina"]}
def analyze(source, subject, rows, sheets):
    lex={}
    for lemma, forms, lingua, radice, base in rows:
        for form in forms.split():
            lex[form]=dict(lemma=lemma,forma=form,lingua=lingua,radice=radice,base=base,fonte="https://www.treccani.it/vocabolario/ricerca/"+lemma+"/")
    terms,unknown,pieces,originals={}, {}, [], []
    pos=count=0
    for m in re.finditer(r"[^\W\d_]+(?:['’-][^\W\d_]+)*",source,re.UNICODE):
        word=m.group()
        v=lex.get(word.lower())
        if v is None:
            if word.lower() not in STOP:
                unknown[word.lower()]=None
            continue
        chunk=source[pos:m.end()]
        pieces.extend([chunk," ["+v["base"]+"]"])
        originals.append(chunk)
        pos=m.end()
        count+=1
        t=terms.setdefault(v["lemma"],dict(v,termine=word,forms=[],occurrences=[],scheda=sheets.get(v["lemma"])))
        if word not in t["forms"]:
            t["forms"].append(word)
        t["occurrences"].append(m.start())
    pieces.append(source[pos:])
    originals.append(source[pos:])
    allowed={subject,*ALIASES.get(subject,[])}
    phenomena,missing=[],[]
    for t in terms.values():
        selected=[f for f in (t["scheda"] or {}).get("fenomeni",[]) if not subject or f["materia"] in allowed]
        if not selected:
            missing.append(t["lemma"])
        for f in selected:
            i=t["occurrences"][0]
            start=end=i
            while start>0 and source[start-1] not in ".!?\n":
                start-=1
            while end<len(source) and source[end] not in ".!?\n":
                end+=1
            if end<len(source):
                end+=1
            phenomena.append(dict(f,lemma=t["lemma"],estratto=source[start:end].strip()))
    return dict(objective="L'obiettivo finale è la comprensione della parola e la comprensione del fenomeno.",source=source,annotated="".join(pieces),integrity="".join(originals)==source,words=list(terms.values()),phenomena=phenomena,missing=missing,unknown=list(unknown),annotations=count)

# Pipeline estrattiva. Nessun modello generativo, nessuna richiesta di rete.
import hashlib
import unicodedata
IMAGES={"gatto":"🐈","bue":"🐂","re":"👑","nettuno":"🔱","mago":"🧙","torcia":"🔦","locusta":"🦗","nota":"🎵","mela":"🍎","mano":"✋","martello":"🔨","trave":"🪵","libro":"📖","vulcano":"🌋","roccia":"🪨","orologio":"🕰","metro":"📏","compasso":"📐","casa":"🏠","cane":"🐕","rana":"🐸","sole":"☀","luna":"🌙","stella":"⭐","porta":"🚪","ruota":"🛞","nave":"🚢","ago":"🪡","palla":"⚽","scala":"🪜","fiore":"🌷","pesce":"🐟","dado":"🎲","tavolo":"🪑","naso":"👃","toro":"🐂","muro":"🧱","faro":"💡","lago":"🏞","moto":"🏍","sasso":"🪨","tetto":"🏠","fuoco":"🔥","acqua":"💧","termometro":"🌡"}
# Proposta convenzionale, non schedario personale approvato. Nessuna parola numerica inventata.
MAJOR={"0":"s/z","1":"t/d","2":"n","3":"m","4":"r","5":"l","6":"c/g dolci","7":"c/g dure","8":"f/v","9":"p/b"}
def digest(s):
    return hashlib.sha256(s.encode("utf-8")).hexdigest()
def letters(s):
    return "".join(c for c in unicodedata.normalize("NFD",s.casefold()) if c.isalpha() and not unicodedata.combining(c))
def lcs(a,b):
    # Massima corrispondenza ordinata, non similarità semantica o fonetica.
    table=[[""]*(len(b)+1) for _ in range(len(a)+1)]
    for i,x in enumerate(a,1):
        for j,y in enumerate(b,1):
            table[i][j]=table[i-1][j-1]+x if x==y else max((table[i-1][j],table[i][j-1]),key=len)
    return table[-1][-1]
def hook(term):
    a=letters(term)
    if not a:return None
    ranked=[]
    for word,symbol in IMAGES.items():
        b=letters(word);match=lcs(a,b)
        if a==b or (len(match)>=3 and len(match)/len(a)>=0.6):
            ranked.append((len(match)/max(len(a),len(b)),len(match),word,symbol,match))
    if not ranked:return None
    _,_,word,symbol,match=sorted(ranked,key=lambda x:(-x[0],-x[1],x[2]))[0]
    return {"term":term,"hook":word,"match":match,"image":symbol,"status":"suggerimento da validare"}
def prepare_study(source,analysis):
    blocks=[]
    # Intere righe non vuote; nessuna punteggiatura viene modificata.
    # Per PDF senza struttura, l'ordine è quello dell'estrazione, non una gerarchia dedotta.
    for m in re.finditer(r"[^\r\n]+",source):
        if not m.group().strip():continue
        txt=m.group();stripped=txt.strip()
        heading=re.match(r"^(#{1,6})\s+\S",stripped)
        numbered=re.match(r"^(\d+(?:\.\d+)+|\d+[.)])\s+\S",stripped)
        bullet=re.match(r"^[-*•]\s+\S",stripped)
        kind="heading" if heading else "numbered" if numbered else "bullet" if bullet else "paragraph"
        depth=len(heading.group(1))-1 if heading else max(0,numbered.group(1).rstrip(".").count(".")) if numbered else (len(txt)-len(txt.lstrip()))//2 if bullet else 0
        blocks.append(dict(start=m.start(),end=m.end(),text=txt,sha256=digest(txt),kind=kind,depth=depth))
    markers=re.compile(r"\b(?:si definisce|è definito|è detta|è detto|consiste|a causa di|provoca|determina|comporta|porta a|produce|quindi|pertanto|se\b.+\ballora)\b",re.I)
    known={f.casefold() for t in analysis["words"] for f in t["forms"]}
    selected=set()
    evidence=[]
    for i,b in enumerate(blocks):
        words={w.casefold() for w in re.findall(r"[^\W\d_]+",b["text"])}
        match=markers.search(b["text"])
        if b["kind"]!="paragraph" or words&known or match:
            # Mantiene un blocco di contesto prima/dopo, senza riordinare.
            selected.update(j for j in (i-1,i,i+1) if 0<=j<len(blocks))
        if match:evidence.append({"block":i,"marker":match.group(),"status":"estratto candidato, non inferenza causale"})
    if not selected:selected=set(range(len(blocks)))
    outline=[]
    # Solo struttura esplicita; non inventare sottotitoli o legami semantici.
    heading_depth=None
    for i,b in enumerate(blocks):
        if b["kind"]=="heading":
            depth=b["depth"] if heading_depth is not None else 0
            heading_depth=depth
        elif b["kind"] in ("numbered","bullet"):
            depth=(heading_depth+1 if heading_depth is not None else 0)+b["depth"]
        else:depth=heading_depth+1 if heading_depth is not None else 0
        depth=min(depth,outline[-1]["depth"]+1 if outline else 0)
        outline.append({"block":i,"depth":depth})
    hints=[h for t in analysis["words"] if (h:=hook(t["lemma"]))]
    numbers=[]
    for m in re.finditer(r"(?<!\w)[+-]?\d+(?:[.,]\d+)*(?!\w)",source):
        digits=re.findall(r"\d",m.group())
        if not all(d in MAJOR for d in digits):continue
        numbers.append({"text":m.group(),"start":m.start(),"end":m.end(),"groups":[MAJOR[d] for d in digits],"status":"codice Major convenzionale da confermare; segni e separatori restano nella fonte"})
    assert all(source[b["start"]:b["end"]]==b["text"] and digest(b["text"])==b["sha256"] for b in blocks)
    return {"version":1,"sha256":digest(source),"blocks":blocks,"summary":sorted(selected),"omitted":len(blocks)-len(selected),"outline":outline,"evidence":evidence,"hints":hints,"numbers":numbers,"unknown":analysis["unknown"],"status":"da validare" if analysis["unknown"] or analysis["missing"] else "pronto per verifica personale"}

def analyze_json(payload):
    d=json.loads(payload)
    a=analyze(d["source"],d["subject"],d["rows"],d["sheets"])
    a["study"]=prepare_study(d["source"],a)
    return json.dumps(a,ensure_ascii=False)
