"""Prepare the next monthly print edition. Draft only; never publish or send mail."""
import datetime as dt
import json
import re
from pathlib import Path
from zoneinfo import ZoneInfo
from html import escape

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "artifacts/newsletter-monthly"
BASE = "https://josephsocialmedia2-spec.github.io/joseph-link-in-bio-Copia/"
raw = (ROOT / "gestione/newsletter/edizione.js").read_text()
edition = json.loads(raw.split("window.CASE247_PRINT_EDITION =", 1)[1].strip().rstrip(";"))
feed = json.loads((ROOT / "immobili/catalogo.json").read_text())
now = dt.datetime.now(ZoneInfo("Europe/Rome"))
stamp = dt.datetime.fromisoformat(feed["last_success_at"].replace("Z","+00:00"))
if abs((now-stamp).total_seconds()) > 86400:
    raise SystemExit("Catalogo non aggiornato nelle ultime 24 ore: bozza bloccata")
months = ["GENNAIO","FEBBRAIO","MARZO","APRILE","MAGGIO","GIUGNO","LUGLIO","AGOSTO","SETTEMBRE","OTTOBRE","NOVEMBRE","DICEMBRE"]
month = now.strftime("%Y-%m")
items = {str(p["id"]):p for p in feed["items"]}
def eligible(p):
    return p and p.get("availability_status")=="AVAILABLE" and p.get("category")=="Residenziale" and p.get("contract")!="Affitto" and isinstance(p.get("price"),(int,float)) and p["price"]>0 and p.get("url","").startswith("https://lasacraimmobiliare.it/products/") and p.get("image","").startswith("https://cdn.shopify.com/") and not re.search("chatgpt|dall.?e|midjourney|planimetr|piantina",p["image"],re.I)
selected=[]; notes=[]; used=set()
for old in edition["listings"]:
    p=items.get(str(old["id"]))
    if not eligible(p):
        notes.append(f"Da sostituire: {old['title']} — disponibilità, prezzo o foto non confermati")
        continue
    if old["price"] != p["price"]:
        notes.append(f"Prezzo aggiornato: {old['title']} — {old['price']} → {p['price']} EUR")
    chosen_image=old["image"] if old.get("image","").startswith("https://lasacraimmobiliare.it/cdn/shop/files/") else p["image"]
    selected.append(dict(old,price=p["price"],slug=p["url"].split("/products/",1)[1],image=chosen_image))
    used.add(str(p["id"]))
towns={"Avigliana","Sant’Ambrogio di Torino","Villar Dora","Sant’Antonino di Susa","Rubiana","Caprie","Almese","Condove","Borgone Susa","Vaie","Chiusa di San Michele","Bussoleno","Susa"}
for p in feed["items"]:
    if len(selected)>=6: break
    if not eligible(p) or str(p["id"]) in used or p.get("municipality") not in towns: continue
    title=p["title"].strip().capitalize()
    if len(title)>62: title=title[:59].rsplit(" ",1)[0]+"…"
    selected.append(dict(title=title,desc="",price=p["price"],id=str(p["id"]),slug=p["url"].split("/products/",1)[1],image=p["image"]))
    used.add(str(p["id"]))
    notes.append(f"Nuova scheda proposta: {p['title']} — controllare titolo e foto")
if len(selected)!=6:
    notes.append("BLOCCO: meno di sei schede idonee; completare manualmente prima di pubblicare.")
edition.update(month=month,editionLabel=f"VALLE DI SUSA · {months[now.month-1]} {now.year}",catalogDate=stamp.astimezone(ZoneInfo("Europe/Rome")).strftime("%d/%m/%Y"),reportUrl=BASE+"osservatorio/"+month+"/",listings=selected)
OUT.mkdir(parents=True,exist_ok=True)
(OUT/"edizione.js").write_text("window.CASE247_PRINT_EDITION = "+json.dumps(edition,ensure_ascii=False,indent=2)+";\n",encoding="utf-8")
notes.extend(["Verificare prioritariamente le foto di Sant’Antonino e Rubiana: evitare planimetrie e vani scala.", "Controllare visivamente ogni fotografia: il nome del file non certifica il soggetto.", "Confermare le informazioni e la disponibilità con l’agenzia prima della stampa.", "Aggiornare le fonti statistiche mensili con dati e date verificati.", "Pubblicare solo dopo approvazione e collaudo; la versione corrente è intatta."])
(OUT/"VERIFICA.md").write_text("# Bozza cartacea "+month+"\n\n"+"\n".join("- "+n for n in notes)+"\n",encoding="utf-8")
sources=[
("Prezzi immobiliari",BASE+"campagne/immobiliare/prezzi-territorio/"),
("Mutui · BCE","https://data.ecb.europa.eu/data/datasets/MIR/MIR.M.IT.B.A2C.A.C.A.2250.EUR.N"),
("Accesso al credito · Banca d’Italia","https://www.bancaditalia.it/statistiche/tematiche/moneta-intermediari-finanza/intermediari-finanziari/indagine-credito-bancario/index.html"),
("Valorizzare casa",BASE+"campagne/immobiliare/preparare-la-casa/"),
("Focus Avigliana",BASE+"paesi/avigliana/"),
("Real Estate Weekly",BASE+"gestione/rivista/"),
("ISTAT · aggiornamenti","https://www.istat.it/"),
("Catalogo completo",edition["catalogUrl"]),
("WhatsApp","https://wa.me/393713708294"),
("Privacy",BASE+"campagne/case247/privacy-richieste-immobili/")]
links="".join(f'<li><a href="{escape(u,quote=True)}">{escape(t)}</a></li>' for t,u in sources)
props="".join(f'<article><a href="https://lasacraimmobiliare.it/products/{escape(p["slug"],quote=True)}"><img src="{escape(p["image"],quote=True)}" alt="{escape(p["title"],quote=True)}"><strong>{escape(p["title"])}</strong></a><p>{p["price"]:,.0f} EUR</p></article>' for p in selected)
(OUT/"report-bozza.html").write_text(f'<!doctype html><html lang="it"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Bozza osservatorio {month}</title><style>*{{box-sizing:border-box}}body{{font:16px/1.5 Arial;color:#173b59;margin:0 auto;max-width:760px;padding:20px}}h1{{border-bottom:3px solid #c3a269}}section{{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:15px}}img{{width:100%;aspect-ratio:4/3;object-fit:cover}}a{{color:inherit}}</style><h1>Osservatorio immobiliare · {escape(edition["editionLabel"])}</h1><p>BOZZA NON APPROVATA — verificare dati e disponibilità prima della pubblicazione.</p><h2>Approfondimenti e fonti</h2><ul>{links}</ul><h2>Sei immobili proposti</h2><section>{props}</section></html>',encoding="utf-8")
print("Bozza mensile generata:",month,"schede:",len(selected))
