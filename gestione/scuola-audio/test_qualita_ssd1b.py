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
# One scene: X is the mnemonic of cross-multiplication, not the formula itself.
prompt = ("Two gigantic colored wooden pencils crossed diagonally to form one clear X. "
          "A tiny surprised cartoon worker pushes each pencil. "
          "Hand-drawn black ink outlines, bright red and blue colored pencil shading, "
          "simple isolated objects on pure white paper, expressive cartoon, no lettering.")
negative = ("text, words, numbers, labels, grayscale, monochrome, woodcut, engraving, "
            "photograph, photorealism, 3d, clutter, extra pencils, watermark")
with torch.inference_mode():
    img = pipe(prompt=prompt, negative_prompt=negative, width=768, height=576,
               num_inference_steps=18, guidance_scale=7.0,
               generator=torch.Generator(device="cpu").manual_seed(4158)).images[0]
if img.size != (768,576):
    raise ValueError("Unexpected image size")
out = Path(__file__).parent / "revisioni" / "ssd1b-incrocio.webp"
out.parent.mkdir(exist_ok=True)
img.convert("RGB").save(out, "WEBP", quality=94)
print("Candidate saved for visual review:", out, flush=True)
