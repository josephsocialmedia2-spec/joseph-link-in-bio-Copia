"""Verified Reel renderer for the existing CASE247 pipeline.
Produces real MP4 and QA manifest; cannot publish, access CRM or install services.
Use existing cloud approved music archive; no fallback to unapproved tracks.
"""
from __future__ import annotations
import argparse, datetime as dt, hashlib, io, json, os, re, tempfile, shutil
from pathlib import Path
from urllib.request import build_opener,Request
from PIL import Image,ImageDraw,ImageOps
import case247_autopilot_asset as a
import case247_sacra_graphics as d
import case247_cloud as c
from case247_qa_gate import validate
from case247_reel_approved import render as encode, dependencies, soundtrack, details

HOURS=('08:30','13:30','18:30')
ANGLES=('Scopri la proprietà','Una casa da conoscere','Orientati prima della visita','Le caratteristiche da valutare','Organizza il tuo progetto casa','Un percorso di scelta consapevole','Scopri gli spazi')


def original_photo(url):
    return d.allowed_image(url) and not a.unavailable(url) and not re.search(r'chatgpt|dall.?e|midjourney|stable.?diffusion',url,re.I)


def fetch_photo(url):
    c.need(original_photo(url),'REEL_PHOTO_NOT_ORIGINAL_VERIFIED')
    with build_opener(c.NoRedirect).open(Request(url,headers={'User-Agent':'CASE247/1.0'}),timeout=25) as res:
        raw=res.read(10000001)
    c.need(len(raw)<=10000000,'REEL_PHOTO_LIMIT');im=Image.open(io.BytesIO(raw));im.load();c.need(min(im.size)>=400,'REEL_PHOTO_TOO_SMALL');return im.convert('RGB')


def frame(img,info,headline,sub,logo=None):
    """Measured typography inside the Reel UI safe zone; original photo contained."""
    canvas=Image.new('RGB',(1080,1920),'#FFFFFF');dr=ImageDraw.Draw(canvas);boxes=[]
    mark=(logo if logo is not None else d.logo()).copy();mark.thumbnail((880,170),Image.Resampling.LANCZOS);canvas.paste(mark,((1080-mark.width)//2,200+(170-mark.height)//2),mark if mark.mode=='RGBA' else None)
    dr.rectangle((90,385,990,391),fill='#E30613')
    def block(txt,x,y,w,h,top,minimum,bold,fg,bg):
        font,lines,step=d.fit(dr,txt,w,h,top,minimum,bold)
        for line in lines:
            b=dr.textbbox((x,y),line,font=font,anchor='lt');dr.text((x,y),line,font=font,fill=fg,anchor='lt');boxes.append({'bounds':[b[0],b[1],b[2]-b[0],b[3]-b[1]],'foreground':fg,'background':bg});y+=step
    block(headline,100,420,875,135,58,32,True,'#0A3678','#FFFFFF')
    hero=ImageOps.contain(ImageOps.exif_transpose(img).convert('RGB'),(890,870),method=Image.Resampling.LANCZOS)
    canvas.paste(hero,((1080-hero.width)//2,570+(870-hero.height)//2))
    block(sub,100,1456,875,130,38,25,True,'#0A3678','#FFFFFF')
    dr.rounded_rectangle((90,1600,990,1698),radius=20,fill='#0A3678')
    block(d.display_price(info['price'])+' · WhatsApp 371 370 8294',110,1628,850,50,37,25,True,'#FFFFFF','#0A3678')
    return canvas,boxes


def render_one(info,product,track,dest,root,ff=None,angle_index=0):
    c.need(info.get('verification')=='AGENCY_VERIFIED_CURRENT','REEL_UNVERIFIED_SOURCE')
    c.need(track.is_file() and track.suffix.lower() in ('.mp3','.wav','.m4a','.aac','.flac','.ogg'),'APPROVED_MUSIC_REQUIRED')
    images=sorted(product.get('images',[]),key=lambda p:p.get('position',9999));urls=[];photos=[]
    c.need(images and images[0].get('src')==info['url'] and original_photo(info['url']),'FIRST_PHOTO_REQUIRED')
    for item in images:
        url=item.get('src','')
        if url in urls or not original_photo(url) or a.unavailable(item.get('alt')):continue
        try:p=fetch_photo(url)
        except (OSError,ValueError,c.Block):
            if not urls:raise
            continue
        urls.append(url);photos.append(p)
        if len(photos)>=4:break
    c.need(len(photos)>=3,'REEL_NOT_ENOUGH_DISTINCT_ORIGINAL_PHOTOS')
    facts,_=details(product);headlines=[ANGLES[angle_index%len(ANGLES)],'Gli spazi della casa','Una casa da conoscere','Informazioni e visita'];descriptions=[info['title'],facts[0] if facts else 'Fotografia originale del catalogo',facts[1] if len(facts)>1 else 'Verifica le caratteristiche con l’agenzia','Contattaci per disponibilità e appuntamenti']
    frames=[];boxes=[]
    for i,img in enumerate(photos):
        f,b=frame(img,info,headlines[i],descriptions[i]);frames.append(f);boxes.extend(b)
    dest=Path(dest).resolve();root=Path(root).resolve();dest.parent.mkdir(parents=True,exist_ok=True)
    with tempfile.TemporaryDirectory() as tmp:encode(ff or shutil.which('ffmpeg'),frames,dest,Path(tmp),track)
    qa={'file':str(dest.relative_to(root)),'format':'reel','text_boxes':boxes,'town_id':info['town_id'],'source_town_id':info['town_id'],'url':info['origin'],'source_image_url':info['url'],'phone':'371 370 8294','whatsapp':'https://wa.me/393713708294'}
    proof=validate(qa,root,{info['town_id']},set());c.need(proof['status']=='PASS','REEL_QA_REJECTED:'+','.join(proof['errors']))
    qa.update(status='PASS',sha256=proof['sha256'],size_bytes=dest.stat().st_size,approved_music=track.name,photo_urls=urls)
    return {'state':'RENDERED_QA_PASS_NOT_PUBLISHED','product_id':info['product_id'],'title':info['title'],'editorial_angle':headlines[0],'source_image_url':info['url'],'media_url':None,'file':qa['file'],'qa_asset':qa,'sha256':proof['sha256']}


def generate(root,music_dir,out,now=None):
    root=Path(root).resolve();out=Path(out).resolve();now=now or dt.datetime.now(dt.timezone.utc)
    registry=json.loads((root/'catalogo-premium/immobili-verificati.json').read_text());catalog=json.loads((root/'immobili/catalogo.json').read_text());geo=json.loads((root/'config/case247-geo-verified.json').read_text())['towns'];towns=json.loads((root/'config/case247-territorio.json').read_text())['towns']
    confirmed=list(registry.get('items') or [])+list(registry.get('agency_availability_confirmations') or []);c.need(bool(confirmed),'NO_AGENCY_VERIFIED_LISTINGS')
    music_dir=Path(music_dir).resolve();tracks=sorted(x for x in music_dir.iterdir() if x.is_file() and x.suffix.lower() in ('.mp3','.wav','.m4a','.aac','.flac','.ogg'))
    c.need(bool(tracks),'APPROVED_MUSIC_REQUIRED');products=d.live_inventory();index={str(p['id']):p for p in products};by={str(p['id']):p for p in catalog['items']};seen=set();rows=[];out.mkdir(parents=True,exist_ok=True);ff=shutil.which('ffmpeg');c.need(bool(ff) and bool(shutil.which('ffprobe')),'FFMPEG_FFPROBE_REQUIRED')
    stamp=dt.datetime.fromisoformat(catalog['last_success_at'].replace('Z','+00:00'));c.need(stamp.tzinfo is not None and dt.timedelta(minutes=-5)<=now-stamp<=dt.timedelta(hours=36),'CATALOG_NOT_FRESH')
    for vr in confirmed:
        if len(rows)>=3:break
        pid=str(vr.get('id'));prod=index.get(pid);origin=by.get(pid)
        if not prod or not origin:continue
        ph=d.first_photo(prod)
        if not ph or pid in seen or not a.eligible(ph,prod,origin,vr,now,towns,geo):continue
        ph=dict(ph,town_id=vr['town_id'],verification='AGENCY_VERIFIED_CURRENT',availability_verified_at=vr['verified_at'])
        try:row=render_one(ph,prod,tracks[len(rows)%len(tracks)],out/('REEL_%02d.mp4'%(len(rows)+1)),out,ff,angle_index=now.astimezone(c.ROME).date().toordinal()%len(ANGLES))
        except (ValueError,OSError,c.Block) as err:print('REEL_BLOCKED',pid,type(err).__name__);continue
        seen.add(pid);row['slot_local']=HOURS[len(rows)];rows.append(row)
        (out/'FONTI.json').write_text(json.dumps({'date':now.astimezone(c.ROME).date().isoformat(),'target':3,'items':rows,'published_count':0},ensure_ascii=False,indent=2),encoding='utf-8')
    return rows

if __name__=='__main__':
    p=argparse.ArgumentParser();p.add_argument('--root',default='.');p.add_argument('--music-dir',required=True);p.add_argument('--output',required=True);args=p.parse_args()
    result=generate(Path(args.root),Path(args.music_dir),Path(args.output));print('REELS_RENDERED_QA',len(result),'/3; LIVE 0')
    if len(result)!=3:raise SystemExit(2)
