"""Re-illustrate existing N02 with seven distinct, licensed, article-specific photographs.
No new market claims. The existing text and article hyperlinks remain in place."""
from pathlib import Path
import hashlib, json, io, shutil, urllib.request, urllib.parse, urllib.error, re, time
from email.utils import parsedate_to_datetime
from datetime import datetime, timezone
from concurrent.futures import ThreadPoolExecutor
import fitz
from PIL import Image, ImageOps

ROOT=Path(__file__).resolve().parents[1]
ED=ROOT/"gestione/rivista/edizioni"
SOURCE=ED/"auto/Real_Estate_Weekly_N02_30_Novembre_2026_DEFINITIVA.pdf"
TARGET=ED/"auto/Real_Estate_Weekly_N02_30_Novembre_2026_FOTO_ARTICOLI.pdf"
ASSETS=ED/"foto/2026-11-30"
PREV=ED/"previews/2026-11-30-foto"
# File title, author, license, subject/date. All are documented Wikimedia Commons files.
SPECS=[
("Avigliana Laghi e panorama.jpg","Elio Pallard","CC BY-SA 4.0","Laghi di Avigliana e Valle di Susa, 2014"),
("Avigliana Laghi e brume.jpg","Elio Pallard","CC BY-SA 4.0","Laghi di Avigliana, 2018"),
("Torino - quartiere INA-Casa - 02.jpg","Pmk58","CC BY-SA 4.0","Edilizia residenziale a Torino, 2016"),
("Torino Mole Antonelliana Vista panoramica 01.jpg","Zairon","CC BY-SA 4.0","Torino dalla Mole Antonelliana, 2020"),
("Construction site in July 2010 in Milan.jpg","High Contrast","CC BY 3.0 DE","Cantiere di Porta Nuova, Milano, 2010"),
("Property Contract Law and Mortgages.jpg","advokatsmart.no","CC BY 2.0","Contratti immobiliari e mutui, 2022"),
("Avigliana panorama.jpg","Alessandro Vecchi","CC BY-SA 3.0","Centro storico di Avigliana, 2010")]
LICENSES={"CC BY-SA 4.0":"https://creativecommons.org/licenses/by-sa/4.0/","CC BY-SA 3.0":"https://creativecommons.org/licenses/by-sa/3.0/","CC BY 3.0 DE":"https://creativecommons.org/licenses/by/3.0/de/","CC BY 2.0":"https://creativecommons.org/licenses/by/2.0/"}
def acquire(item):
    i,(name,author,license,caption)=item
    filename=name.replace(" ","_"); encoded=urllib.parse.quote(filename)
    md=hashlib.md5(filename.encode()).hexdigest()
    url="https://upload.wikimedia.org/wikipedia/commons/"+md[0]+"/"+md[:2]+"/"+encoded
    source="https://commons.wikimedia.org/wiki/File:"+encoded
    path=ASSETS/f"p{i:02}.jpg"
    if path.exists():
        im=Image.open(path); im.verify()
    else:
        # Use the standard, smaller Wikimedia rendition where the original is very large.
        request_url=url if name=="Avigliana panorama.jpg" else url.replace("/commons/","/commons/thumb/")+"/1280px-"+encoded
        print("Retrieving:",name,flush=True)
        req=urllib.request.Request(request_url,headers={"User-Agent":"RealEstateWeeklyEditorial/1.0 (https://josephsocialmedia2-spec.github.io/joseph-link-in-bio-Copia/gestione/rivista/; editorial photo attribution)","Accept":"image/jpeg,image/*"})
        try:
            with urllib.request.urlopen(req,timeout=45) as r:
                raw=r.read(25_000_001)
        except urllib.error.HTTPError as e:
            if e.code==429:
                raise RuntimeError("Wikimedia rate limit: "+name+"; Retry-After="+str(e.headers.get("Retry-After","not specified"))+"; stopping requests without evading the limit") from e
            raise
        time.sleep(3)
        assert len(raw)<25_000_001,"Image too large"
        im=ImageOps.exif_transpose(Image.open(io.BytesIO(raw))).convert("RGB")
        assert im.width>=850 and im.height>=500,(name,im.size)
        im.thumbnail((1800,1800))
        im.save(path,"JPEG",quality=92,optimize=True)
    return {"page":i,"title":name,"author":author,"license":license,"license_url":LICENSES[license],"source":source,"image_url":url,"subject":caption,"file":str(path.relative_to(ED)),"sha256":hashlib.sha256(path.read_bytes()).hexdigest(),"modifications":"Ridimensionamento e ritaglio editoriale"}
def crop(entry,w,h):
    im=Image.open(ED/entry["file"]).convert("RGB")
    out=io.BytesIO()
    ImageOps.fit(im,(round(w*2.7),round(h*2.7)),method=Image.Resampling.LANCZOS).save(out,"JPEG",quality=94)
    return out.getvalue()
def color(s):return tuple(int(s[i:i+2],16)/255 for i in (0,2,4))
NAVY=color("081d35"); WHITE=(1,1,1); MUTED=color("42566c"); PALE=color("c0cfdd")
def remove_text(page,rect,fill):
    page.add_redact_annot(fitz.Rect(rect),fill=fill,cross_out=False)
    page.apply_redactions(images=0,graphics=0,text=0)
def credit(page,entry,x,y,white=False,size=6.9):
    txt=f"{entry['subject']} | {entry['author']} / Wikimedia Commons · {entry['license']} · ritaglio"
    page.insert_text((x,y),txt,fontsize=size,fontname="helv",color=PALE if white else MUTED)
    width=min(527,fitz.get_text_length(txt,fontname="helv",fontsize=size))
    page.insert_link({"kind":fitz.LINK_URI,"from":fitz.Rect(x,y-size,x+width,y+2),"uri":entry["source"]})
def replace_photo(page,entry,rect):
    r=fitz.Rect(rect)
    xref=next(x[0] for x in page.get_images() if any(abs(q.x0-r.x0)<1 and abs(q.y0-r.y0)<1 for q in page.get_image_rects(x[0])))
    page.replace_image(xref,stream=crop(entry,r.width,r.height))
def put_photo(page,entry,rect):
    r=fitz.Rect(rect)
    page.insert_image(r,stream=crop(entry,r.width,r.height),keep_proportion=False)
def main():
    ASSETS.mkdir(parents=True,exist_ok=True);PREV.mkdir(parents=True,exist_ok=True)
    assert SOURCE.is_file()
    credits=[acquire(item) for item in enumerate(SPECS,1)]
    assert len({c["sha256"] for c in credits})==7
    by={c["page"]:c for c in credits}
    with fitz.open(SOURCE) as doc:
        assert len(doc)==8
        # The cover's landscape is beneath the independent portrait. Replace the landscape XObject, not the page.
        p=doc[0];replace_photo(p,by[1],(34,249,561,542));remove_text(p,(34,548,562,559),NAVY);credit(p,by[1],35,556,white=True)
        p=doc[1];replace_photo(p,by[2],(34,215,561,381));remove_text(p,(34,386,562,397),WHITE);credit(p,by[2],34,394)
        # Reflow the existing pull quote into a narrow left column to make room for a relevant photograph.
        p=doc[2];remove_text(p,(33,657,562,741),WHITE)
        q="«Una quotazione nazionale orienta la lettura del mercato. Non sostituisce l’analisi del singolo immobile.»"
        assert p.insert_textbox(fitz.Rect(34,663,282,738),q,fontsize=13.2,fontname="tibo",color=NAVY,lineheight=1.1)>=0
        put_photo(p,by[3],(305,628,561,722));credit(p,by[3],34,745,size=6.5)
        p=doc[3];put_photo(p,by[4],(34,593,561,731));credit(p,by[4],34,742)
        p=doc[4];replace_photo(p,by[5],(34,234,561,424));remove_text(p,(34,429,562,440),WHITE);credit(p,by[5],34,438)
        # Replace the overlapping credit banner with the same wording and an independent photo.
        p=doc[5];remove_text(p,(34,246,561,391),NAVY);p.draw_rect(fitz.Rect(34,234,561,390),color=NAVY,fill=NAVY)
        assert p.insert_textbox(fitz.Rect(49,253,296,344),"Liquidità oggi.\nUn debito da valutare nel tempo.",fontsize=20,fontname="tibo",color=WHITE,lineheight=1.12)>=0
        assert p.insert_textbox(fitz.Rect(49,350,290,381),"Un approfondimento per famiglie e professionisti.",fontsize=10,fontname="helv",color=PALE)>=0
        put_photo(p,by[6],(308,234,561,390));credit(p,by[6],34,402,size=6.5)
        p=doc[6];replace_photo(p,by[7],(34,198,561,390));remove_text(p,(34,396,562,407),WHITE);credit(p,by[7],34,404)
        p=doc[7];remove_text(p,(34,748,562,770),WHITE)
        assert p.insert_textbox(fitz.Rect(34,750,561,772),"Pubblicazione informativa. Le fotografie sono contestuali ai temi degli articoli; non rappresentano annunci in vendita. Crediti e licenze accanto alle fotografie. Ritratti originali dell’autore.",fontsize=8,fontname="helv",color=MUTED)>=0
        doc.save(TARGET,garbage=4,deflate=True)
    previews=[]
    with fitz.open(TARGET) as d,fitz.open(SOURCE) as old:
        assert len(d)==8
        for i,p in enumerate(d,1):
            # All pages contain their original text except the explicit captions/pullquote/credit callout edits.
            assert len(p.get_images())>0,(i,"missing embedded image")
            oldlinks=[l["uri"] for l in old[i-1].get_links() if l.get("uri")]
            newlinks=[l["uri"] for l in p.get_links() if l.get("uri")]
            assert all(l in newlinks for l in oldlinks),(i,"lost original hyperlink")
            assert p.rect==old[i-1].rect
            jpg=PREV/f"pagina-{i:02}.jpg"
            pix=p.get_pixmap(matrix=fitz.Matrix(1.7,1.7),alpha=False)
            Image.frombytes("RGB",(pix.width,pix.height),pix.samples).save(jpg,"JPEG",quality=90)
            previews.append(str(jpg.relative_to(ED)))
    (ASSETS/"crediti.json").write_text(json.dumps(credits,ensure_ascii=False,indent=2)+"\n",encoding="utf-8")
    (ASSETS/"crediti.md").write_text("# Crediti fotografici N. 02\n\n"+"\n".join(f"- Pagina {x['page']}: [{x['title']}]({x['source']}) — {x['author']}, [{x['license']}]({x['license_url']}). {x['modifications']}. {x['subject']}." for x in credits)+"\n",encoding="utf-8")
    m=json.loads((ED/"lettura.json").read_text())
    m.update(pdf=str(TARGET.relative_to(ED)),previews=previews,revision=2,sha256=hashlib.sha256(TARGET.read_bytes()).hexdigest(),photo_credits=str((ASSETS/"crediti.json").relative_to(ED)))
    (ED/"lettura.json").write_text(json.dumps(m,ensure_ascii=False,indent=2)+"\n",encoding="utf-8")
    shutil.copyfile(TARGET,ED/"latest.pdf")
    print("PASS: seven distinct licensed photographs, eight pages, original hyperlinks, and PDF-derived previews.")
if __name__=="__main__":main()
