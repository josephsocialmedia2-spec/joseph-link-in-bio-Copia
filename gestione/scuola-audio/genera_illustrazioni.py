"""SALVO-STUDIO: render the actual queued images; never invent completion."""
import argparse
import base64
import io
import json
import os
from pathlib import Path
import tempfile
from PIL import Image

ROOT = Path(__file__).resolve().parent
CATALOG = ROOT / "salvo-studio.json"

def target(scene):
    p = (ROOT / scene["asset"]).resolve()
    if not p.is_relative_to(ROOT / "illustrazioni") or p.suffix != ".webp":
        raise ValueError("Percorso immagine non valido: " + scene["id"])
    return p

def valid(path):
    try:
        with Image.open(path) as im:
            im.verify()
        with Image.open(path) as im:
            return im.format == "WEBP" and im.width >= 512 and im.height >= 384
    except (OSError, ValueError):
        return False

def save_atomic(path, data):
    path.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.NamedTemporaryFile(dir=path.parent, delete=False) as f:
        f.write(data)
        tmp = Path(f.name)
    try:
        tmp.replace(path)
    finally:
        tmp.unlink(missing_ok=True)

def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--limit", type=int, default=8)
    parser.add_argument("--check", action="store_true")
    args = parser.parse_args()
    if not 1 <= args.limit <= 20:
        parser.error("--limit deve essere tra 1 e 20")
    catalog = json.loads(CATALOG.read_text(encoding="utf-8"))
    scenes = [s for l in catalog["lessons"] for s in l["scenes"]]
    if len({s["id"] for s in scenes}) != len(scenes):
        raise ValueError("ID duplicati")
    if len({target(s) for s in scenes}) != len(scenes):
        raise ValueError("Percorsi duplicati")
    missing = [s for s in scenes if not valid(target(s))]
    print(f"Scene: {len(scenes)}; file validi: {len(scenes)-len(missing)}; mancanti: {len(missing)}")
    if args.check or not missing:
        return
    key = os.environ.get("SALVO_IMAGE_API_KEY", "").strip()
    if not key:
        raise SystemExit("BLOCCATO: configurare il secret SALVO_IMAGE_API_KEY con un account autorizzato alla generazione. Nessuna immagine dichiarata prodotta.")
    from openai import OpenAI
    client = OpenAI(api_key=key, timeout=180, max_retries=0)
    model = os.environ.get("SALVO_IMAGE_MODEL") or "gpt-image-2.5-flare"
    failures = 0
    for scene in missing[:args.limit]:
        try:
            result = client.images.generate(model=model, prompt=scene["prompt"], size="1024x768", quality="medium", output_format="webp", background="opaque", n=1)
            raw = base64.b64decode(result.data[0].b64_json, validate=True)
            with Image.open(io.BytesIO(raw)) as im:
                im.load()
                if im.size != (1024, 768):
                    raise ValueError("Dimensioni non conformi")
                buffer = io.BytesIO()
                im.convert("RGB").save(buffer, format="WEBP", quality=90)
            path = target(scene)
            save_atomic(path, buffer.getvalue())
            if not valid(path):
                raise ValueError("File non valido")
            scene["status"] = "generata-da-verificare"
            save_atomic(CATALOG, (json.dumps(catalog, ensure_ascii=False, indent=2) + "\n").encode())
            print("Generata:", scene["id"], flush=True)
        except Exception as exc:
            failures += 1
            print("ERRORE:", scene["id"], type(exc).__name__, getattr(exc,"status_code",""), flush=True)
            break
    remaining = sum(not valid(target(s)) for s in scenes)
    print(f"File ancora mancanti: {remaining}; errori: {failures}")
    if failures:
        raise SystemExit(1)

if __name__ == "__main__":
    main()
