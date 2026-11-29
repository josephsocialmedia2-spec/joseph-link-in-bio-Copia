"""Render SALVO-STUDIO illustrations on a CPU, without paid inference or secrets."""
import argparse
import hashlib
import io
import json
import os
from genera_illustrazioni import CATALOG, target, valid, save_atomic

STYLE = "hand drawn cartoon, black ink, colored pencil, white background, expressive caricature"
NEGATIVE = "text, words, letters, labels, captions, watermark, logo, infographic, photorealistic, photograph, 3d, clutter, distorted shapes"
ENGLISH = {
    "topografia-1-rapporto": "One large wooden scalene triangle, its three edges individually colored red, blue and green; the angle opposite each edge has a matching colored arc. Three tiny funny workers carry matching colored rods. Three small balanced scales reinforce the equality of ratios.",
    "topografia-1-incrocio": "Two giant colored pencils cross in a big X as two tiny workers exchange objects on the pans of a balanced scale; another worker lifts one wooden rod.",
    "topografia-1-arcoseno": "A tiny cartoon worker feeds a fraction-like pair of stacked objects into a whimsical hand-cranked machine. Two hinged folding fans with supplementary opening angles emerge, one fan is discarded outside a wooden triangle.",
}
def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--limit", type=int, default=2, choices=range(1,5))
    parser.add_argument("--check", action="store_true")
    args = parser.parse_args()
    catalog = json.loads(CATALOG.read_text(encoding="utf-8"))
    scenes = [s for l in catalog["lessons"] for s in l["scenes"]]
    if len({s["id"] for s in scenes}) != len(scenes) or len({target(s) for s in scenes}) != len(scenes):
        raise ValueError("Duplicate scene IDs or asset paths")
    missing = [s for s in scenes if not valid(target(s))]
    print(f"Scene: {len(scenes)}; file validi: {len(scenes)-len(missing)}; mancanti: {len(missing)}", flush=True)
    if args.check or not missing:
        return
    import torch
    from diffusers import StableDiffusionPipeline, DPMSolverMultistepScheduler
    torch.set_num_threads(min(4, os.cpu_count() or 1))
    torch.set_num_interop_threads(1)
    pipe = StableDiffusionPipeline.from_pretrained(
        "stable-diffusion-v1-5/stable-diffusion-v1-5",
        torch_dtype=torch.float32, use_safetensors=True,
        variant="fp16",
    ).to("cpu")
    pipe.scheduler = DPMSolverMultistepScheduler.from_config(pipe.scheduler.config)
    pipe.set_progress_bar_config(disable=True)
    for scene in missing[:args.limit]:
        desc = scene.get("prompt_en") or ENGLISH.get(scene["id"]) or scene["scene"]
        seed = int(hashlib.sha256(scene["id"].encode()).hexdigest()[:8], 16)
        print("Rendering:", scene["id"], flush=True)
        with torch.inference_mode():
            prompt = STYLE+", "+desc
            tokens = pipe.tokenizer(prompt, truncation=True, max_length=pipe.tokenizer.model_max_length)["input_ids"]
            prompt = pipe.tokenizer.decode(tokens, skip_special_tokens=True)
            result = pipe(prompt=prompt, negative_prompt=NEGATIVE,
                          width=512, height=384, num_inference_steps=18,
                          guidance_scale=7.0, generator=torch.Generator(device="cpu").manual_seed(seed))
        if result.nsfw_content_detected and result.nsfw_content_detected[0]:
            raise RuntimeError("Image rejected by safety checker")
        im = result.images[0]
        if im.size != (512,384):
            raise ValueError("Unexpected image size")
        buf = io.BytesIO()
        im.convert("RGB").save(buf, format="WEBP", quality=92)
        save_atomic(target(scene), buf.getvalue())
        if not valid(target(scene)):
            raise ValueError("Invalid generated asset")
        scene["status"] = "generata-da-verificare"
        save_atomic(CATALOG, (json.dumps(catalog,ensure_ascii=False,indent=2)+"\n").encode())
        print("Salvata:", scene["asset"], flush=True)
if __name__ == "__main__":
    main()
