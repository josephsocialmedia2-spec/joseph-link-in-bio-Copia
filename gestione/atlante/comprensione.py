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
def analyze_json(payload):
    d=json.loads(payload)
    return json.dumps(analyze(d["source"],d["subject"],d["rows"],d["sheets"]),ensure_ascii=False)
