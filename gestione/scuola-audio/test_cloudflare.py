"""Cloudflare Workers AI: isolated quality trial, never auto-publish."""
import base64
import io
import json
import os
import re
from pathlib import Path
import requests
from PIL import Image

MODELS = {
    "flux": "@cf/black-forest-labs/flux-2-klein-4b",
    "phoenix": "@cf/leonardo/phoenix-1.0",
}
SCENES = {
    "topografia-1-incrocio": "One tiny astonished cartoon man holds exactly two gigantic wooden pencils crossed diagonally in a single X, one red and one blue. Full pencils visible. No other objects.",
    "geopedologia-1-ottica": "A transparent rhombohedral calcite crystal rests on white paper over one black line. The line appears doubled inside the crystal. A small astonished cartoon observer points at the doubled image.",
}
STYLE = (" Original mnemonic illustration. Hand-drawn black ink contours, vivid textured colored pencils, "
         "expressive caricature, white background, minimal composition, dynamic action. No text, letters, labels, "
         "watermark, photographs, grayscale or 3D.")
OUT = Path(__file__).resolve().parent / "revisioni-cloudflare"

def credentials():
    if os.getenv("SALVO_CF_FREE_CONFIRMED") != "true":
        raise SystemExit("BLOCCATO: confermare che l'account Cloudflare e' sul piano Workers Free.")
    account = os.getenv("CF_ACCOUNT_ID", "")
    token = os.getenv("CF_API_TOKEN", "")
    if not re.fullmatch(r"[a-fA-F0-9]{32}", account) or not token.strip():
        raise SystemExit("BLOCCATO: configurare CF_ACCOUNT_ID e CF_API_TOKEN nei Secrets GitHub.")
    return account, token

def generate(account, token, model, scene):
    prompt = scene + STYLE
    url = f"https://api.cloudflare.com/client/v4/accounts/{account}/ai/run/{MODELS[model]}"
    headers = {"Authorization": f"Bearer {token}"}
    params = {"prompt": prompt, "width": 768, "height": 576}
    if model == "flux":
        response = requests.post(url, headers=headers,
            files={k: (None, str(v)) for k, v in params.items()}, timeout=(15, 180))
    else:
        response = requests.post(url, headers=headers, json={**params, "num_steps": 20,
            "guidance": 5, "negative_prompt": "text, labels, extra objects, grayscale, 3D, watermark"},
            timeout=(15, 180))
    if not response.ok:
        # Never retry automatically, never switch to a paid service.
        raise RuntimeError(f"Cloudflare HTTP {response.status_code}; stop, check quota and permissions.")
    if "json" in response.headers.get("Content-Type", "").lower():
        data = response.json()
        if data.get("success") is False:
            raise RuntimeError("Cloudflare rejected the request.")
        encoded = data.get("result", {}).get("image")
        if not isinstance(encoded, str):
            raise ValueError("Missing image in API response.")
        if encoded.startswith("data:"):
            encoded = encoded.split(",", 1)[1]
        raw = base64.b64decode(encoded, validate=True)
    else:
        raw = response.content
    if len(raw) > 15_000_000:
        raise ValueError("Unexpected image size in bytes.")
    with Image.open(io.BytesIO(raw)) as im:
        im.load()
        if im.width < 512 or im.height < 384 or abs(im.width / im.height - 4/3) > 0.05:
            raise ValueError(f"Unexpected image dimensions: {im.size}")
        result = im.convert("RGB")
    return result

def main():
    account, token = credentials()
    OUT.mkdir(exist_ok=True)
    report = []
    # Hard-coded maximum: four requests, two per model. No paid fallback, no retries.
    for model in MODELS:
        for sid, scene in SCENES.items():
            img = generate(account, token, model, scene)
            path = OUT / f"{sid}-{model}.webp"
            img.save(path, format="WEBP", quality=94)
            report.append({"scene": sid, "model": MODELS[model], "file": path.name,
                           "status": "generata-da-verificare"})
            (OUT / "manifest.json").write_text(json.dumps(report, indent=2), encoding="utf-8")
            print("Candidate generated:", path.name, flush=True)

if __name__ == "__main__":
    main()
