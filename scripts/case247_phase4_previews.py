import io,json,re
from pathlib import Path
from urllib.parse import urlparse
from PIL import Image,ImageDraw,ImageOps
from case247_reel_approved import inventory,fetch,font,BASE
from case247_qa_gate import validate
out=Path("evidence");out.mkdir(exist_ok=True)
registry=json.loads(Path("config/case247-territorial-social-setup.json").read_text())
towns={t["town_id"]:t["name"] for t in registry["towns"]}
chosen=None
for p in inventory():
    matches=[k for k,v in towns.items() if re.search(r"\b"+re.escape(v)+r"\b",p["title"],re.I)]
    if len(matches)!=1:continue
    for entry in p.get("images",[]):
        u=entry.get("src",""); parsed=urlparse(u)
        if parsed.scheme!="https" or parsed.hostname not in {"cdn.shopify.com","lasacraimmobiliare.it"}:continue
        try:
            im=Image.open(io.BytesIO(fetch(u))).convert("RGB")
            if min(im.size)<400:continue
        except Exception:continue
        chosen=(p,matches[0],im,u);break
    if chosen:break
if not chosen:raise RuntimeError("No verified listing photo")
p,town,im,source=chosen
assets=[];seen=set()
for name,kind,h,headline in [("preview_reel_cover.png","reel_cover",1920,"TOUR IMMOBILIARE"),("preview_carousel_card.png","carousel",1350,"SCOPRI LA CASA"),("preview_story_vertical.png","story",1920,"RICHIEDI INFORMAZIONI")]:
    canvas=Image.new("RGB",(1080,h),"#FFFFFF");d=ImageDraw.Draw(canvas);boxes=[]
    def label(value,y,size):
        f=font(size,True)
        while d.textlength(value,font=f)>900 and size>20:
            size-=2;f=font(size,True)
        d.text((90,y),value,font=f,fill="#0A3678")
        x0,y0,x1,y1=d.textbbox((90,y),value,font=f)
        boxes.append({"bounds":[x0,y0,x1-x0,y1-y0],"foreground":"#0A3678","background":"#FFFFFF"})
    label("IMMOBILIARE LA SACRA",210 if h==1920 else 90,42)
    label(headline,290 if h==1920 else 155,52)
    label(towns[town].upper(),370 if h==1920 else 225,40)
    top=460 if h==1920 else 300
    photo=ImageOps.contain(im,(1080,h-top-300))
    canvas.paste(photo,((1080-photo.width)//2,top))
    d.rectangle((90,h-285,990,h-277),fill="#0072CE");d.rectangle((90,h-285,330,h-277),fill="#E30613")
    label("lasacraimmobiliare.it",h-260,36)
    label("371 370 8294",h-220,30)
    canvas.save(out/name)
    a={"file":name,"format":kind,"url":BASE+"/products/"+p["handle"],"whatsapp":"https://wa.me/393713708294","phone":"371 370 8294","town_id":town,"source_town_id":town,"text_boxes":boxes,"photo_source":source,"publication_allowed":False}
    a["qa"]=validate(a,out,set(towns),seen);assets.append(a)
(out/"asset-manifest.json").write_text(json.dumps({"publication_allowed":False,"assets":assets},indent=2))
if any(a["qa"]["status"]!="PASS" for a in assets):raise SystemExit("QA_BLOCKED")
