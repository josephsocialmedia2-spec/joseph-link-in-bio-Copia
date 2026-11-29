"""One isolated quality trial. No change to production catalog or assets."""
import os
from pathlib import Path
import torch
from diffusers import StableDiffusionXLPipeline, DPMSolverMultistepScheduler

torch.set_num_threads(min(4, os.cpu_count() or 1))
torch.set_num_interop_threads(1)
pipe = StableDiffusionXLPipeline.from_pretrained(
    "segmind/SSD-1B", variant="fp16", torch_dtype=torch.float32,
    use_safetensors=True, low_cpu_mem_usage=True,
).to("cpu")
pipe.scheduler = DPMSolverMultistepScheduler.from_config(pipe.scheduler.config)
pipe.set_progress_bar_config(disable=True)
# Candidate selection: simple distinct visual cues, never a substitute for the equation.
STYLE = "Black ink contour drawing, bright textured colored pencils, humorous hand-drawn cartoon on plain white paper, minimal composition, no text."
NEGATIVE = "text, words, numbers, labels, grayscale, engraving, photograph, 3d, clutter, duplicate objects, watermark"
TRIALS = [
    ("incrocio-a", "One tiny astonished cartoon man holds exactly two giant wooden pencils crossed as a single X, one red and one blue. Full pencils visible.", 712),
    ("incrocio-b", "Two enormous wooden pencils, one red and one blue, collide diagonally in a clear X. A tiny startled man jumps beside them. Only two pencils.", 2048),
    ("ottica-a", "A large transparent rhombohedral calcite crystal rests on a white sheet bearing a single black dot. Two black dots are visible through the crystal. A small astonished cartoon observer points at the doubled dot.", 1744),
    ("ottica-b", "A tiny cartoon scientist with huge surprised eyes holds a clear rhombohedral calcite crystal over one black line on white paper; the line appears doubled through the crystal.", 2604),
]
outdir = Path(__file__).parent / "revisioni"
outdir.mkdir(exist_ok=True)
for name, scene, seed in TRIALS:
    print("Rendering candidate:", name, flush=True)
    with torch.inference_mode():
        img = pipe(prompt=scene+" "+STYLE, negative_prompt=NEGATIVE,
                   width=768, height=576, num_inference_steps=22, guidance_scale=7.0,
                   generator=torch.Generator(device="cpu").manual_seed(seed)).images[0]
    if img.size != (768,576):
        raise ValueError("Unexpected image size")
    out = outdir / ("ssd1b-"+name+".webp")
    img.convert("RGB").save(out, "WEBP", quality=94)
    print("Candidate saved for visual review:", out, flush=True)
