"""Audit existing territory pages. No network, credentials, or SEO ranking claims."""
from pathlib import Path
from html.parser import HTMLParser
import argparse, json, collections, xml.etree.ElementTree as ET

ROOT = Path(__file__).resolve().parents[1]
BASE = "https://josephsocialmedia2-spec.github.io/joseph-link-in-bio-Copia/"
class Page(HTMLParser):
    def __init__(self, path):
        super().__init__()
        self.title = ""
        self.in_title = False
        self.h1 = 0
        self.desc = ""
        self.canon = []
        self.robots = []
        self.links = []
        self.feed(path.read_text(encoding="utf-8"))
    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        if tag == "title": self.in_title = True
        if tag == "h1": self.h1 += 1
        if tag == "meta" and a.get("name", "").lower() == "description": self.desc = a.get("content", "")
        if tag == "meta" and a.get("name", "").lower() in ("robots", "googlebot"): self.robots.append(a.get("content", ""))
        if tag == "link" and "canonical" in a.get("rel", "").split(): self.canon.append(a.get("href", ""))
        if tag == "a": self.links.append(a.get("href", ""))
    def handle_endtag(self, tag):
        if tag == "title": self.in_title = False
    def handle_data(self, data):
        if self.in_title: self.title += data

def audit():
    inventory = json.loads((ROOT / "seo/territorial-inventory.json").read_text(encoding="utf-8"))
    config = json.loads((ROOT / "config/case247-territorio.json").read_text(encoding="utf-8"))
    rows = inventory["rows"]
    ids = {x["id"] for x in rows}
    errors = []
    results = []
    if len(ids) != len(rows): errors.append("Duplicate inventory IDs")
    if ids != {x["id"] for x in config["towns"]}: errors.append("Inventory/config mismatch")
    directory = Page(ROOT / "paesi/index.html")
    for row in rows:
        ident = row["id"]
        path = ROOT / "paesi" / ident / "index.html"
        issues = []
        if not path.is_file():
            issues.append("missing source page")
            data = {}
        else:
            p = Page(path)
            data = {"title": p.title, "description": p.desc, "canonical": p.canon, "h1_count": p.h1}
            if not p.title.strip(): issues.append("missing title")
            if not p.desc.strip(): issues.append("missing description")
            if p.canon != [row["url"]]: issues.append("canonical mismatch")
            if p.h1 != 1: issues.append("H1 count")
            if any("noindex" in x.lower() or "none" in x.lower().split(",") for x in p.robots): issues.append("noindex")
        if "./" + ident + "/" not in directory.links: issues.append("missing static directory link")
        results.append({**row, **data, "source_issues": issues, "source_pass": not issues})
        errors.extend(ident + ": " + issue for issue in issues)
    for field in ("title", "description"):
        counts = collections.Counter(x.get(field) for x in results if x.get(field))
        errors.extend("Duplicate " + field + ": " + s for s, n in counts.items() if n > 1)
    sitemap = ET.parse(ROOT / "paesi/sitemap.xml")
    urls = [e.text for e in sitemap.findall(".//{http://www.sitemaps.org/schemas/sitemap/0.9}loc")]
    approved = {BASE + "paesi/"} | {x["url"] for x in rows if x["editorial_status"] == "pilot_source_backed"}
    if set(urls) != approved or len(urls) != len(set(urls)): errors.append("Sitemap differs from editorially reviewed URL set")
    if directory.canon != [BASE + "paesi/"] or not directory.title or not directory.desc or directory.h1 != 1: errors.append("Directory metadata")
    return {"scope": "static source only; HTTP, Google index, rankings and performance not measured",
            "requested": inventory["target"], "inventory_count": len(rows),
            "source_pass": sum(x["source_pass"] for x in results),
            "sitemap_urls": urls, "errors": errors, "rows": results}

if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--report", default="seo-audit-report.json")
    args = parser.parse_args()
    report = audit()
    Path(args.report).write_text(json.dumps(report, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(json.dumps({k:v for k,v in report.items() if k != "rows"}, ensure_ascii=False, indent=2))
    raise SystemExit(1 if report["errors"] else 0)
