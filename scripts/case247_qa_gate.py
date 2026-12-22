"""Offline, fail-closed creative QA. No publication or external writes."""
import hashlib
import json
import math
import subprocess
from pathlib import Path
from urllib.parse import urlsplit

SIZES={"reel_cover":{(1080,1920)},"reel":{(1080,1920)},"story":{(1080,1920)},"personal_video":{(1080,1920)},"static":{(1080,1350),(1080,1080)},"carousel":{(1080,1350),(1080,1080)}}
PALETTE={"#0A3678","#0072CE","#E30613","#FFFFFF"}
def luminance(color):
    rgb=[int(color[i:i+2],16)/255 for i in (1,3,5)]
    return sum(w*(v/12.92 if v<=.04045 else ((v+.055)/1.055)**2.4) for w,v in zip((.2126,.7152,.0722),rgb))
def validate(asset, root, towns, seen):
    errors=[]
    kind=asset.get("format")
    digest=None
    try:
        root=Path(root).resolve()
        p=(root/asset["file"]).resolve()
        if not p.is_relative_to(root): raise ValueError("outside root")
        digest=hashlib.sha256(p.read_bytes()).hexdigest()
        if digest in seen: errors.append("DUPLICATE")
        if p.suffix.lower() in {".mp4",".mov"}:
            info=json.loads(subprocess.check_output(["ffprobe","-v","error","-show_streams","-show_format","-of","json",str(p)],timeout=30))
            v=next(s for s in info["streams"] if s["codec_type"]=="video")
            size=(v["width"],v["height"])
            duration=float(info["format"]["duration"])
            audio=[float(s.get("duration",0)) for s in info["streams"] if s["codec_type"]=="audio"]
            if not math.isfinite(duration) or duration<=0 or not any(math.isfinite(a) and a>=duration-.5 and a>0 for a in audio):errors.append("AUDIO")
        else:
            from PIL import Image
            with Image.open(p) as im:
                size=im.size
                im.verify()
            if kind in {"reel","personal_video"}:errors.append("VIDEO_REQUIRED")
        if size not in SIZES.get(kind,set()):errors.append("SIZE")
        # Layout evidence must come from the renderer; missing evidence blocks.
        boxes=asset.get("text_boxes") or []
        if not boxes:errors.append("LAYOUT_EVIDENCE_MISSING")
        for box in boxes:
            x,y,w,h=box["bounds"]
            margin_y=180 if size==(1080,1920) else 60
            if min(x,y,w,h)<0 or x<80 or y<margin_y or x+w>size[0]-80 or y+h>size[1]-margin_y:errors.append("SAFE_ZONE")
            fg,bg=box["foreground"],box["background"]
            if fg not in PALETTE or bg not in PALETTE:errors.append("PALETTE")
            elif (max(luminance(fg),luminance(bg))+.05)/(min(luminance(fg),luminance(bg))+.05)<4.5:errors.append("CONTRAST")
    except Exception:errors.append("MEDIA_OR_EVIDENCE_INVALID")
    u=urlsplit(str(asset.get("url","")))
    if u.scheme!="https" or u.netloc!="lasacraimmobiliare.it":errors.append("URL")
    if asset.get("whatsapp")!="https://wa.me/393713708294" or asset.get("phone")!="371 370 8294":errors.append("CTA")
    if asset.get("town_id") not in towns or asset.get("town_id")!=asset.get("source_town_id"):errors.append("TOWN")
    if not errors:seen.add(digest)
    return {"status":"PASS" if not errors else "BLOCKED","errors":sorted(set(errors)),"sha256":digest,"publication_allowed":False}
