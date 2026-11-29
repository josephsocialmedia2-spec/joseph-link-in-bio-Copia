"""Generatore locale SALVO-STUDIO. Solo nodi ComfyUI locali, nessuna API a pagamento."""
import argparse, io, json, os, hashlib, time, urllib.request, urllib.parse
from pathlib import Path
from PIL import Image
from genera_illustrazioni import target, valid, save_atomic, CATALOG

COMFY = "http://127.0.0.1:8188"
STYLE = "hand drawn mnemonic cartoon illustration, black ink outlines, textured colored pencil, expressive caricature, white background, simple recognizable objects, absurd dynamic action, single scene"
NEG = "text, letters, typography, captions, labels, watermark, logo, infographic, photorealistic, 3d render, clutter"
def request(url, data=None, binary=False):
    req = urllib.request.Request(url, data=json.dumps(data).encode() if data is not None else None, headers={"Content-Type":"application/json"})
    with urllib.request.urlopen(req, timeout=30) as r:
        raw = r.read()
    return raw if binary else json.loads(raw)
def scene_prompt(scene, model):
    if model:
        try:
            r = request("http://127.0.0.1:11434/api/generate", {"model":model,"prompt":"Translate the following Italian mnemonic scene faithfully into a concise English visual description, no additions, no captions. Output only the description: "+scene["scene"],"stream":False})
            return STYLE+", "+r["response"].strip()
        except Exception as e:
            print("Ollama non disponibile; uso scena originale:", type(e).__name__)
    return STYLE+", "+scene["scene"]
def node(kind, **inputs):
    return {"class_type":kind,"inputs":inputs}
def render(scene, checkpoint, model):
    seed=int(hashlib.sha256(scene["id"].encode()).hexdigest()[:12],16)
    graph={
      "1":node("CheckpointLoaderSimple", ckpt_name=checkpoint),
      "2":node("CLIPTextEncode", text=scene_prompt(scene,model), clip=["1",1]),
      "3":node("CLIPTextEncode", text=NEG, clip=["1",1]),
      "4":node("EmptyLatentImage", width=768,height=576,batch_size=1),
      "5":node("KSampler", seed=seed,steps=24,cfg=7.0,sampler_name="euler",scheduler="normal",denoise=1.0,model=["1",0],positive=["2",0],negative=["3",0],latent_image=["4",0]),
      "6":node("VAEDecode", samples=["5",0],vae=["1",2]),
      "7":node("SaveImage", filename_prefix="SALVO-STUDIO",images=["6",0])
    }
    pid=request(COMFY+"/prompt",{"prompt":graph})["prompt_id"]
    deadline=time.monotonic()+3600
    while time.monotonic()<deadline:
        h=request(COMFY+"/history/"+pid).get(pid)
        if h:
            if h.get("status",{}).get("status_str")=="error":
                raise RuntimeError("ComfyUI: generazione fallita")
            images=h.get("outputs",{}).get("7",{}).get("images",[])
            if images:
                meta=images[0]
                return request(COMFY+"/view?"+urllib.parse.urlencode({k:meta[k] for k in ("filename","subfolder","type")}),binary=True)
        time.sleep(3)
    raise TimeoutError("ComfyUI: tempo massimo superato")
def main():
    p=argparse.ArgumentParser()
    p.add_argument("--limit",type=int,default=8)
    p.add_argument("--checkpoint",default="v1-5-pruned-emaonly.safetensors")
    p.add_argument("--ollama-model",default=os.getenv("SALVO_OLLAMA_MODEL",""))
    p.add_argument("--check",action="store_true")
    args=p.parse_args()
    if args.limit<1: p.error("limit deve essere positivo")
    catalog=json.loads(CATALOG.read_text(encoding="utf-8"))
    scenes=[s for l in catalog["lessons"] for s in l["scenes"]]
    missing=[s for s in scenes if not valid(target(s))]
    print(f"Scene: {len(scenes)}; mancanti: {len(missing)}",flush=True)
    if args.check or not missing: return
    info=request(COMFY+"/object_info/CheckpointLoaderSimple")
    choices=info["CheckpointLoaderSimple"]["input"]["required"]["ckpt_name"][0]
    if args.checkpoint not in choices: raise SystemExit("Checkpoint mancante in ComfyUI: "+args.checkpoint)
    for s in missing[:args.limit]:
        print("Genero",s["id"],flush=True)
        raw=render(s,args.checkpoint,args.ollama_model)
        with Image.open(io.BytesIO(raw)) as im:
            im.load()
            if im.size!=(768,576): raise ValueError("Formato inatteso")
            buf=io.BytesIO()
            im.convert("RGB").save(buf,format="WEBP",quality=90)
        save_atomic(target(s),buf.getvalue())
        if not valid(target(s)): raise ValueError("File non valido")
        s["status"]="generata-da-verificare"
        save_atomic(CATALOG,(json.dumps(catalog,ensure_ascii=False,indent=2)+"\n").encode())
        print("Salvata",s["asset"],flush=True)
if __name__=="__main__": main()
