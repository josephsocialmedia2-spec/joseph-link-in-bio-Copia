"""Refresh public statistical and institutional RSS data only. No CRM or personal records."""
import csv, io, json, math, re, urllib.request, xml.etree.ElementTree as ET
from datetime import datetime, timezone
from email.utils import parsedate_to_datetime
from pathlib import Path
from urllib.parse import urlparse
P = Path("gestione/regia-2-3/mercato-pubblico.json")
SERIES = "https://data-api.ecb.europa.eu/service/data/MIR/M.IT.B.A2C.A.C.A.2250.EUR.N?format=csvdata&lastNObservations=12"
FEEDS = [
    ("economia", "Istat", "https://www.istat.it/documenti/comunicato-stampa/feed", "istat.it"),
    ("politica", "Consiglio UE", "https://www.consilium.europa.eu/it/rss/pressreleases.ashx", "consilium.europa.eu"),
    ("politica_italia", "Senato", "https://www.senato.it/senato/feeds/1/1252.xml", "senato.it"),
    ("attualita", "Istat", "https://www.istat.it/feed", "istat.it"),
]
def read(url):
    req = urllib.request.Request(url, headers={"User-Agent": "RegiaMercato/1.0 (public data reader)", "Accept": "*/*"})
    with urllib.request.urlopen(req, timeout=20) as r:
        raw = r.read(4_000_001)
    if len(raw) > 4_000_000: raise ValueError("response too large")
    return raw
def series(raw):
    rows = {}
    for r in csv.DictReader(io.StringIO(raw.decode("utf-8-sig"))):
        month = r.get("TIME_PERIOD", "")
        if not re.fullmatch(r"\d{4}-(0[1-9]|1[0-2])", month): continue
        try: v = float(r["OBS_VALUE"])
        except (KeyError, ValueError): continue
        if math.isfinite(v) and -5 <= v <= 40: rows[month] = v
    if not rows: raise ValueError("no valid observations")
    return [{"month": k, "value": v} for k, v in sorted(rows.items())[-12:]]
def feed(raw, category, source, domain):
    if b"<!DOCTYPE" in raw.upper() or b"<!ENTITY" in raw.upper(): raise ValueError("DTD not allowed")
    root = ET.fromstring(raw); out = []; seen = set()
    def tag(el): return el.tag.rsplit("}",1)[-1]
    def field(el, *names):
        return next(((x.text or x.get("href") or "").strip() for x in el if tag(x) in names), "")
    for item in root.iter():
        if tag(item) not in ("item","entry"): continue
        title = " ".join(field(item,"title").split())
        link = field(item,"link")
        u = urlparse(link)
        if not title or u.scheme not in ("http","https") or not u.hostname or not (u.hostname == domain or u.hostname.endswith("." + domain)) or u.username or u.password: continue
        link = u._replace(scheme="https").geturl()
        if link in seen: continue
        raw_date = field(item,"pubDate","date","published","updated")
        try:
            try: dt = parsedate_to_datetime(raw_date)
            except (ValueError,TypeError): dt = datetime.fromisoformat(raw_date.replace("Z","+00:00"))
            dt = dt.replace(tzinfo=timezone.utc) if dt.tzinfo is None else dt.astimezone(timezone.utc)
        except (ValueError, TypeError, OverflowError): continue
        seen.add(link)
        out.append({"title": title[:240], "url": link, "date": dt.isoformat(), "category": category, "source": source})
    if not out: raise ValueError("no dated RSS items")
    return sorted(out, key=lambda x:x["date"], reverse=True)[:5]
def main():
    old = json.loads(P.read_text()) if P.exists() else {}
    now = datetime.now(timezone.utc).isoformat()
    result = {"version":1,"updated":now,"mortgages":old.get("mortgages",{}),"feeds":old.get("feeds",{})}
    try: result["mortgages"] = {"status":"ok","fetched":now,"points":series(read(SERIES))}
    except Exception as e:
        result["mortgages"] = dict(result["mortgages"],status="error")
        print("ECB:", type(e).__name__)
    for category, source, url, domain in FEEDS:
        try: result["feeds"][category] = {"status":"ok","fetched":now,"items":feed(read(url), category, source, domain)}
        except Exception as e:
            result["feeds"][category] = dict(result["feeds"].get(category,{}),status="error")
            print(category, type(e).__name__)
    P.write_text(json.dumps(result,ensure_ascii=False,indent=2)+"\n", encoding="utf-8")
if __name__ == "__main__": main()
