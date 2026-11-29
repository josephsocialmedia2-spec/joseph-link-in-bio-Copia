"""Generate original editorial SVG with Ollama; never publish unvalidated output."""
import datetime as dt
import json
import pathlib
import sys
import urllib.request
import xml.etree.ElementTree as ET
from zoneinfo import ZoneInfo

ROOT = pathlib.Path(__file__).resolve().parent
NS = "http://www.w3.org/2000/svg"
ET.register_namespace("", NS)
TAGS = {"svg", "g", "path", "rect", "circle", "ellipse", "line", "polygon", "polyline"}
ATTRS = set("viewBox width height x y x1 y1 x2 y2 cx cy r rx ry d points fill stroke stroke-width stroke-linecap stroke-linejoin stroke-dasharray opacity fill-opacity stroke-opacity transform fill-rule clip-rule".split())
TOPICS = [
    ("Il prezzo di partenza", "A huge asking-price tag weighs down one side of a balance; opposite it three different houses and an expressive person using a magnifying glass to compare location and condition."),
    ("Preparare la casa prima delle fotografie", "An enormous camera eye watches a person tidy a room and pull open curtains to let sunlight in."),
    ("Documenti prima della vendita", "A gigantic open folder containing a floor plan and documents rolls toward a small house, pushed by an expressive owner."),
    ("Raggiungere acquirenti interessati", "A huge magnifying glass sorts a crowd into a few interested buyers examining a house."),
    ("Valorizzare senza nascondere difetti", "A tiny character shines a huge lamp on a house, showing both a beautiful window and a visible crack."),
    ("Dalla promozione alla visita", "A caricatured person steps across three giant objects: property sheet, telephone and front door."),
]

def validate(raw):
    start, end = raw.find("<svg"), raw.rfind("</svg>")
    if start < 0 or end < start:
        raise ValueError("Incomplete SVG")
    raw = raw[start:end+6]
    if len(raw) > 800000 or "<!" in raw:
        raise ValueError("Unsupported SVG markup")
    root = ET.fromstring(raw)
    if root.tag != f"{{{NS}}}svg":
        raise ValueError("Wrong SVG namespace")
    nodes = list(root.iter())
    if not 25 <= len(nodes) <= 1600:
        raise ValueError("Invalid drawing complexity")
    for node in nodes:
        if node.tag not in {f"{{{NS}}}{tag}" for tag in TAGS}:
            raise ValueError("Unsupported SVG element")
        if (node.text or "").strip() or (node.tail or "").strip():
            raise ValueError("Text not allowed")
        for key, value in node.attrib.items():
            if key not in ATTRS or any(x in value.lower() for x in ("url(", "javascript:", "data:", "http:", "https:")):
                raise ValueError("Unsupported SVG attribute")
    root.set("width", "1080")
    root.set("height", "1350")
    root.set("viewBox", root.get("viewBox", "0 0 1080 1350"))
    return ET.tostring(root, encoding="unicode")

def generate(day):
    path = ROOT / "pav-images" / f"{day.isoformat()}.svg"
    if path.exists():
        validate(path.read_text(encoding="utf-8"))
        print(f"Already present: {path.name}", flush=True)
        return
    title, scene = TOPICS[day.weekday()]
    prompt = f"""Create a complete original SVG illustration with xmlns="{NS}" and viewBox="0 0 1080 1350".
Subject: {title}. Scene: {scene}
White background, black ink organic outlines, colored-pencil visible hatching, expressive caricatures, exaggerated objects, PAV paradox/action/vividness. No text, no typography, no photo, no 3D, no corporate graphics. At least 25 recognizable shapes, expressive faces, visible pencil hatching.
Use only svg, g, path, rect, circle, ellipse, line, polygon, polyline; inline fill and stroke attributes. No CSS, defs, filters, images, scripts or external references. Return ONLY the complete SVG code."""
    for attempt in range(3):
        try:
            print(f"Generating {day}, attempt {attempt+1}", flush=True)
            data = json.dumps({"model":"qwen3:4b", "prompt":prompt, "stream":False, "think":False,
                               "options":{"temperature":0.55,"num_predict":9000,"num_ctx":16384}}).encode()
            req = urllib.request.Request("http://127.0.0.1:11434/api/generate", data=data, headers={"Content-Type":"application/json"})
            with urllib.request.urlopen(req, timeout=1800) as response:
                svg = validate(json.load(response)["response"])
            path.parent.mkdir(parents=True, exist_ok=True)
            path.write_text(svg, encoding="utf-8")
            print(f"Saved {path.name}", flush=True)
            return
        except Exception as exc:
            print(f"Attempt failed: {exc}", flush=True)
    raise RuntimeError(f"No valid illustration for {day}")

def main():
    today = dt.datetime.now(ZoneInfo("Europe/Rome")).date()
    if len(sys.argv)>1 and sys.argv[1]:
        days = [dt.date.fromisoformat(sys.argv[1])]
    else:
        following = today + dt.timedelta(days=1)
        while following.weekday()==6:
            following += dt.timedelta(days=1)
        days = [following, today]
    failures = []
    for day in days:
        if day.weekday()==6:
            continue
        try:
            generate(day)
        except Exception as exc:
            failures.append(str(exc))
    if failures:
        print("; ".join(failures), file=sys.stderr)
        sys.exit(1)

if __name__ == "__main__":
    main()
