import sys, subprocess, os, io, json, re, math, tempfile, shutil, datetime
from pathlib import Path
from urllib.request import Request, urlopen
from urllib.parse import urlparse

def dependencies():
    try:
        import PIL, imageio_ffmpeg
    except ImportError:
        subprocess.check_call([sys.executable,'-m','pip','install','Pillow','imageio-ffmpeg'])
    import imageio_ffmpeg
    return shutil.which('ffmpeg') or imageio_ffmpeg.get_ffmpeg_exe()

def fetch(url, limit=20000000):
    import time
    for attempt in range(3):
        try:
            with urlopen(Request(url,headers={'User-Agent':'Mozilla/5.0'}),timeout=40) as r:
                data=r.read(limit+1)
            if len(data)>limit: raise ValueError('File troppo grande')
            return data
        except (OSError, TimeoutError) as exc:
            if attempt==2: raise
            time.sleep(2**attempt)


BAD=re.compile(r'\b(vendut\w*|in\s+trattativa|riservat\w*|sold)\b',re.I)
BASE='https://lasacraimmobiliare.it'

def inventory():
    home=fetch(BASE+'/').decode('utf-8','replace')
    handles=set(re.findall(r'/products/([a-z0-9][a-z0-9-]*)',home))
    if not handles: raise RuntimeError('Catalogo homepage non verificabile')
    for page in range(1,21):
        rows=json.loads(fetch(BASE+'/products.json?limit=250&page='+str(page)))['products']
        for p in rows:
            if p.get('handle') in handles and not BAD.search(' '.join(str(p.get(k,'')) for k in ('title','tags','body_html'))) and any(v.get('available') is True for v in p.get('variants',[])):
                yield p
        if len(rows)<250: break

def font(size,bold=False):
    from PIL import ImageFont
    for name in [str(Path(os.environ.get('WINDIR','C:/Windows'))/'Fonts'/('arialbd.ttf' if bold else 'arial.ttf')), 'DejaVuSans-Bold.ttf' if bold else 'DejaVuSans.ttf']:
        try:return ImageFont.truetype(name,size)
        except OSError:pass
    raise RuntimeError('Font non disponibile')

def details(p):
    import html
    raw=re.sub(r'<(?:br|/p|/li|/div)[^>]*>', ' ',p.get('body_html') or '',flags=re.I)
    body=' '.join(html.unescape(re.sub('<[^>]+>',' ',raw)).split())
    facts=[]
    for pattern in [r'\b\d+(?:[.,]\d+)?\s*(?:m²|mq|metri quadrati)',r'\b\d+\s*(?:locali|camere|bagni)\b',r'\b(?:giardino privato|box auto|terrazzo|riscaldamento autonomo|doppio balcone|cantina)\b']:
        facts.extend(m.group(0) for m in re.finditer(pattern,body,re.I))
    prices=set()
    from decimal import Decimal,InvalidOperation
    for v in p.get('variants',[]):
        if v.get('available') is True:
            try:
                x=Decimal(str(v.get('price')))
                if x.is_finite() and x>0:prices.add(x)
            except InvalidOperation:pass
    price=''
    if len(prices)==1:
        x=prices.pop(); price='€ '+format(x,',.0f' if x==int(x) else ',.2f').replace(',','@').replace('.',',').replace('@','.')
    return list(dict.fromkeys(facts))[:8],price

def frame(img,title,caption,portrait=None):
    from PIL import Image,ImageOps,ImageDraw,ImageFont
    res=getattr(Image,'Resampling',Image).LANCZOS
    bg=Image.new('RGB',(1080,1920),'#FFFFFF'); d=ImageDraw.Draw(bg)
    def block(txt,y,size,maxlines,width=920,x=80,bold=True,color='#0A3678'):
        for n in range(size,23,-2):
            f=font(n,bold); lines=[]; line=''
            for word in txt.split():
                candidate=(line+' '+word).strip()
                if d.textlength(candidate,font=f)>width and line:lines.append(line);line=word
                else:line=candidate
            if line:lines.append(line)
            if len(lines)<=maxlines and all(d.textlength(a,font=f)<=width for a in lines):
                for a in lines:d.text((x,y),a,font=f,fill=color);y+=int(n*1.15)
                return
        raise ValueError('Testo troppo lungo')
    d.rounded_rectangle((80,170,380,224),radius=24,fill='#0A3678')
    block('LA SACRA  /  TOUR',180,27,1,width=290,x=96,color='#FFFFFF')
    block(title.upper(),260,78,3)
    hero=ImageOps.contain(ImageOps.exif_transpose(img).convert('RGB'),(1080,930),method=res)
    # Full original photograph, no blue tint or invented details.
    bg.paste(hero,((1080-hero.width)//2,565+(930-hero.height)//2))
    d.rectangle((80,1495,1000,1501),fill='#0072CE')
    d.rectangle((80,1495,350,1501),fill='#E30613')
    if portrait is None:
        block(caption.upper(),1510,58,2)
        block('lasacraimmobiliare.it',1690,32,1)
    else:
        bg=bg.convert('RGBA'); p=portrait.copy();p.thumbnail((300,330),res);bg.alpha_composite(p,(80,1730-p.height));d=ImageDraw.Draw(bg)
        block(caption.upper(),1520,48,2,width=620,x=390)
        block('JOSEPH MALAFRONTE',1640,34,1,width=620,x=390)
        block('WhatsApp +39 371 370 8294',1690,30,1,width=620,x=390)
    return bg.convert('RGB')

def soundtrack(ff):
    home=Path.home()
    folders=[home/'Downloads'/'CASE247_MUSICA',home/'CASE247'/'CASE247_MUSICA',home/'CASE247_MUSICA',Path(__file__).resolve().parent/'CASE247_MUSICA']
    tracks=[]; seen=set()
    for folder in folders:
        if not folder.is_dir():continue
        for p in sorted(folder.rglob('*')):
            if not p.is_file() or p.suffix.lower() not in ('.mp3','.wav','.m4a','.aac','.flac','.ogg'):continue
            if p.resolve() in seen:continue
            seen.add(p.resolve())
            check=subprocess.run([ff,'-v','error','-i',str(p),'-map','0:a:0','-t','1','-f','null','-'],stdout=subprocess.DEVNULL,stderr=subprocess.PIPE)
            if check.returncode==0:tracks.append(p)
    if not tracks:raise RuntimeError('Nessun brano gia scelto trovato nelle cartelle CASE247_MUSICA: '+ '; '.join(map(str,folders)))
    print('Musica gia scelta:', ', '.join(p.name for p in tracks),flush=True)
    return tracks

def render(ff,frames,out,tmp,audio):
    # Individual clips with gentle zoom and fade to black, then concatenate.
    clips=[]; seconds=3
    for i,img in enumerate(frames):
        still=tmp/('frame%d.jpg'%i); img.save(still,quality=95); clip=tmp/('clip%d.mp4'%i)
        vf="scale=2160:3840,zoompan=z='1+0.00012*on':x='iw/2-iw/zoom/2':y='ih/2-ih/zoom/2':d=75:s=1080x1920:fps=25,fade=t=in:st=0:d=0.16:color=white,fade=t=out:st=2.84:d=0.16:color=white"
        subprocess.check_call([ff,'-hide_banner','-loglevel','error','-y','-i',str(still),'-vf',vf,'-frames:v','75','-an','-c:v','libx264','-preset','veryfast','-threads','2','-pix_fmt','yuv420p',str(clip)])
        clips.append(clip)
    listing=tmp/'concat.txt'; listing.write_text(''.join("file '%s'\n"%p.name for p in clips),encoding='utf-8')
    subprocess.check_call([ff,'-hide_banner','-loglevel','error','-y','-f','concat','-safe','0','-i',str(listing),'-stream_loop','-1','-i',str(audio),'-af','afade=t=in:d=0.5,afade=t=out:st='+str(len(clips)*seconds-1)+':d=1','-t',str(len(clips)*seconds),'-map','0:v:0','-map','1:a:0','-c:v','copy','-c:a','aac','-b:a','128k','-shortest','-movflags','+faststart',str(out)])

def main():
    ff=dependencies(); tracks=soundtrack(ff)
    from PIL import Image,ImageOps
    root=Path.home()/'CASE247'; path=root/'assets/joseph-malafronte.webp'
    if not path.is_file():raise RuntimeError('Ritratto originale non trovato: '+str(path))
    portrait=ImageOps.exif_transpose(Image.open(path)).convert('RGBA')
    if portrait.getchannel('A').getextrema()[0]>=250:
        from rembg import remove
        portrait=remove(portrait.convert('RGB')).convert('RGBA')
    bbox=portrait.getchannel('A').getbbox()
    if not bbox:raise RuntimeError('Ritratto vuoto')
    portrait=portrait.crop(bbox)
    out=Path.home()/'Downloads'/'CASE247_REEL_V3'/datetime.datetime.now().strftime('%Y%m%d_%H%M%S');out.mkdir(parents=True)
    products=list(inventory()); priority=re.compile(r'avigliana|almese|condove|susa|sant.ambrogio',re.I)
    products.sort(key=lambda p:(not bool(re.search(r'\b(vill[ae]|villett[ae]|bifamiliare|casa indipendente)\b',p['title'],re.I)),not bool(priority.search(p['title']))))
    records=[]
    assets=[]
    for p in products:
        if len(records)>=3:break
        try:
            imgs=[]; urls=[]
            for entry in p.get('images',[]):
                url=entry.get('src',''); host=urlparse(url).hostname or ''
                if urlparse(url).scheme!='https' or not (host=='cdn.shopify.com' or host=='lasacraimmobiliare.it' or host.endswith('.shopify.com')) or BAD.search(url+' '+str(entry.get('alt',''))) or url in urls:continue
                try:
                    im=Image.open(io.BytesIO(fetch(url))); im.load()
                    if min(im.size)<400:continue
                    imgs.append(im.copy());urls.append(url)
                except Exception as e:print('Foto saltata:',e)
                if len(imgs)==13:break
            if len(imgs)<4:continue
            facts,price=details(p)
            title=p['title']; frames=[frame(im,title, ('SCOPRI LA CASA' if i==0 else facts[(i-1)%len(facts)] if facts else 'TOUR FOTOGRAFICO')) for i,im in enumerate(imgs)];frames.append(frame(imgs[0],title,price or 'Richiedi informazioni',portrait))
            # Additional drafts use only the same authorized listing photos.
            stem='ASSET_%02d'%(len(records)+1)
            frames[0].save(out/(stem+'_story.jpg'),quality=95)
            from PIL import ImageOps
            for i,im in enumerate(imgs[:7]):
                if len(imgs)>=5:
                    slide=ImageOps.contain(im.convert('RGB'),(1080,1000))
                    from PIL import Image
                    canvas=Image.new('RGB',(1080,1350),'#FFFFFF')
                    canvas.paste(slide,((1080-slide.width)//2,150))
                    canvas.save(out/(stem+'_carousel_%02d.jpg'%(i+1)),quality=95)
            frames[0].save(out/(stem+'_static.jpg'),quality=95)
            audio=tracks[len(records)%len(tracks)]
            dest=out/('REEL_%02d.mp4'%(len(records)+1));print('Rendering',p['title'],flush=True)
            with tempfile.TemporaryDirectory() as d:render(ff,frames,dest,Path(d),audio)
            records.append({'file':dest.name,'immobile':p['title'],'url':BASE+'/products/'+p['handle'],'foto':urls,'musica':audio.name,'caratteristiche':facts,'prezzo':price,'stato':'BOZZA: verifica visiva scritte VENDUTO e disponibilita'})
            for file in [dest,*sorted(out.glob(stem+'_*.jpg'))]:
                kind='reel' if file==dest else 'carousel' if '_carousel_' in file.name else 'story' if '_story' in file.name else 'static'
                assets.append({'file':file.name,'format':kind,'url':BASE+'/products/'+p['handle'],
                               'whatsapp':'https://wa.me/393713708294','phone':'371 370 8294',
                               'town_id':None,'source_town_id':None,'text_boxes':[],
                               'publication_allowed':False,'review_required':True})
            (out/'asset-manifest.json').write_text(json.dumps({'publication_allowed':False,'assets':assets},indent=2),encoding='utf-8')
            (out/'FONTI.json').write_text(json.dumps(records,ensure_ascii=False,indent=2),encoding='utf-8')
        except Exception as e:print('Immobile saltato:',e,flush=True)
    print('Reel prodotti:',len(records),'su 3. Nessuna pubblicazione.',flush=True)
    if os.name=='nt' and '--headless' not in sys.argv:os.startfile(str(out))
    if len(records)<3:raise RuntimeError('Produzione incompleta: %d Reel su 3' % len(records))
if __name__=='__main__':
    if '--install' in sys.argv:
        root=Path.home()/'CASE247'
        if not (root/'.git').exists(): raise RuntimeError('Repository CASE247 non trovato')
        dest=root/'scripts'/'case247_reel_approved.py'
        if dest.exists() and dest.read_bytes()!=Path(__file__).read_bytes():
            raise RuntimeError('File gia presente e diverso: nessuna sovrascrittura')
        dest.parent.mkdir(exist_ok=True)
        shutil.copyfile(__file__,dest) if Path(__file__).resolve()!=dest.resolve() else None
        print('Motore installato localmente:',dest)
        print('Nessuna modifica a scheduler, GitHub o pubblicazione.')
    else:main()

