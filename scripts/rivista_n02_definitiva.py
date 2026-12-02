"""Impaginazione finale del N. 02 esistente. Mantiene foto e contenuti originali.
Non genera notizie e non modifica il file di approvazione editoriale."""
import hashlib
import json
import shutil
from pathlib import Path
import fitz

root=Path(__file__).resolve().parents[1]
ed=root/"gestione/rivista/edizioni"
src=ed/"auto/Real_Estate_Weekly_N02_30_Novembre_2026.pdf"
target=ed/"auto/Real_Estate_Weekly_N02_30_Novembre_2026_DEFINITIVA.pdf"
assert hashlib.sha256(src.read_bytes()).hexdigest()=="61ebcd2aa2f99808d97de173e91a53c22d0f86d5d59bcfb7bc8e41674774d800","La sorgente non coincide con la rivista verificata"
edits={0:[(b'365 299.8898 190 271.99998 re',b'40 299.8898 190 271.99998 re'),(b'182 0 0 268 369 299.8898 cm',b'182 0 0 268 44 299.8898 cm')],7:[(b'175 0 0 236 34 390.8898 cm',b'175 0 0 236 386 390.8898 cm'),(b'225 390.8898 336 236 re',b'34 390.8898 336 236 re'),(b'242 534.8898 cm',b'51 534.8898 cm'),(b'242 476.8898 cm',b'51 476.8898 cm'),(b'242 420.8898 Tm',b'51 420.8898 Tm')]}
with fitz.open(src) as doc:
    assert len(doc)==8
    for i,pairs in edits.items():
        streams={x:doc.xref_stream(x) for x in doc[i].get_contents()}
        for old,new in pairs:
            assert sum(s.count(old) for s in streams.values())==1,(i,old)
            for x,s in list(streams.items()):
                if old in s:streams[x]=s.replace(old,new)
        for x,s in streams.items():
            if doc.xref_stream(x)!=s:doc.update_stream(x,s)
    doc.save(target,garbage=4,deflate=True)
pre=ed/"previews/2026-11-30"
pre.mkdir(parents=True,exist_ok=True)
with fitz.open(src) as original,fitz.open(target) as final:
    assert len(final)==len(original)==8
    previews=[]
    for i,(a,b) in enumerate(zip(original,final)):
        assert a.get_text()==b.get_text(),i
        assert len(a.get_images())==len(b.get_images()),i
        if i not in (0,7):
            assert a.get_pixmap().samples==b.get_pixmap().samples,i
        else:
            assert any(abs(rect.x0-(44 if i==0 else 386))<.1 for image in b.get_images() for rect in b.get_image_rects(image[0])),i
        jpg=pre/f"pagina-{i+1:02}.jpg"
        pix=b.get_pixmap(matrix=fitz.Matrix(1.7,1.7),alpha=False)
        pix.save(jpg,jpg_quality=90)
        previews.append(str(jpg.relative_to(ed)))
    print("PASS: 8 pagine, testo e immagini invariati, 6 pagine centrali identiche, posizioni ritratto corrette.")
shutil.copyfile(target,ed/"latest.pdf")
manifest={"version":1,"issue":"02","issue_date":"2026-11-30","period":"23–29 novembre 2026","title":"Il mercato rallenta. Le scelte contano di più.","pdf":str(target.relative_to(ed)),"previews":previews,"sha256":hashlib.sha256(target.read_bytes()).hexdigest(),"status":"impaginazione_definitiva","source":src.name}
(ed/"lettura.json").write_text(json.dumps(manifest,ensure_ascii=False,indent=2)+"\n",encoding="utf-8")
print("PASS: PDF definitivo e otto anteprime reali create.")
