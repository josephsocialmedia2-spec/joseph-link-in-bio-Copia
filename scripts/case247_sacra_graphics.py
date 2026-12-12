"""La Sacra premium layout — deterministic and free; no synthetic listing photos."""
import base64, io, re, functools, json, hashlib, urllib.request as http
from pathlib import Path
from urllib.parse import quote,urlsplit
from PIL import Image, ImageDraw, ImageFont, ImageOps
import case247_cloud as c
import case247_b2b_publish as old

REV='LA_SACRA_PREMIUM_V5'
LOGO=Path('gestione/volantini-premium/branding-logo.js')
SOURCE='https://lasacraimmobiliare.it'
BANK='campagne/case247/auto-feed/sacra-first-photo-bank/'
GALLERY_SNAPSHOT=Path('config/case247-first-gallery-snapshot.json')
HOURS=(8,10,12,14,16,18,20,21)
STORE_PATH='/s/files/1/0940/8662/7655/'
NAVY='#102740'; BLUE='#006ba8'; RED='#d71920'; INK='#182d41'
BOLD='/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf'
REG='/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf'

def allowed_image(url):
    u=urlsplit(url)
    return u.scheme=='https' and ((u.hostname=='cdn.shopify.com' and u.path.startswith(STORE_PATH)) or (u.hostname=='lasacraimmobiliare.it' and u.path.startswith('/cdn/shop/files/'))) and not u.username and not u.password and u.port is None

def first_photo(product):
    images=product.get('images') or []
    if not images:return None
    # Explicit Shopify position controls order; no search for a second usable photo.
    if all(isinstance(im.get('position'),int) for im in images):
        images=sorted(images,key=lambda im:im['position'])
        if images[0]['position']!=1:return None
    first=images[0]
    url=first.get('src') or ''
    if not allowed_image(url):return None
    handle=product.get('handle','')
    if not re.fullmatch(r'[a-z0-9][a-z0-9-]*',handle):return None
    title=product.get('title','')
    tags=product.get('tags') or []
    status=(title+' '+(' '.join(tags) if isinstance(tags,list) else str(tags))).casefold()
    if any(w in status for w in ('venduto','venduta','venduti','vendute','in trattativa','riservato','riservata','non disponibile','affitto','locazione','terreno','capannone','negozio','magazzino','ufficio','commerciale','attività')):return None
    if not any(v.get('available') is True for v in product.get('variants',[])):return None
    pid=str(product.get('id',''))
    if not pid.isdigit():return None
    return dict(key=pid+'-'+hashlib.sha256(url.encode()).hexdigest()[:20],url=url,origin=SOURCE+'/products/'+handle,product_id=pid,title=title,position=1,credit='Immobiliare La Sacra')

@functools.lru_cache(maxsize=1)
def live_inventory():
    products=[]
    seen=set()
    for page in range(1,11):
        url=SOURCE+'/products.json?limit=250&page='+str(page)
        req=http.Request(url,headers={'User-Agent':'Case247-Partner-Catalog/1.0','Accept':'application/json'})
        try:
            with http.build_opener(c.NoRedirect).open(req,timeout=45) as response:
                batch=json.load(response).get('products')
        except (OSError,ValueError,AttributeError):raise c.Block('OFFICIAL_CATALOG_UNAVAILABLE')
        c.need(isinstance(batch,list),'OFFICIAL_CATALOG_INVALID')
        if not batch:break
        ids=tuple(str(x.get('id')) for x in batch)
        c.need(ids not in seen,'OFFICIAL_CATALOG_REPEATED_PAGE');seen.add(ids)
        products.extend(batch)
        if len(batch)<250:break
    else:raise c.Block('OFFICIAL_CATALOG_PAGINATION_LIMIT')
    return products

def gallery_snapshot(day):
    try:data=json.loads(GALLERY_SNAPSHOT.read_text())
    except (OSError,ValueError):raise c.Block('OFFICIAL_CATALOG_UNAVAILABLE')
    c.need(data.get('date')==day.isoformat(),'OFFICIAL_CATALOG_UNAVAILABLE')
    result=[]
    for item in data.get('items',[]):
        c.need(item.get('position')==1 and allowed_image(item['url']) and allowed_image(item['cdn_url']) and item['origin'].startswith(SOURCE+'/products/'),'OFFICIAL_GALLERY_INVALID')
        # Both routes must identify the same filename and version.
        from urllib.parse import parse_qs
        a,b=urlsplit(item['url']),urlsplit(item['cdn_url'])
        c.need(a.path.rsplit('/',1)[-1]==b.path.rsplit('/',1)[-1] and parse_qs(a.query).get('v')==parse_qs(b.query).get('v'),'OFFICIAL_GALLERY_MISMATCH')
        result.append(dict(item,key=item['product_id']+'-'+hashlib.sha256(item['url'].encode()).hexdigest()[:20],credit='Immobiliare La Sacra',verification='PUBLIC_GALLERY_SNAPSHOT'))
    return result

def photo_candidates(hour,day,products=None,allow_snapshot=True):
    if products is None:
        try:products=live_inventory()
        except c.Block:
            if not allow_snapshot:raise
            candidates=sorted(gallery_snapshot(day),key=lambda p:p['product_id'])
        else:
            candidates=sorted([p for product in products if (p:=first_photo(product))],key=lambda p:p['product_id'])
    else:
        candidates=sorted([p for product in products if (p:=first_photo(product))],key=lambda p:p['product_id'])
    c.need(len(candidates)>=8,'OFFICIAL_FIRST_PHOTOS_INSUFFICIENT')
    start=(day.toordinal()*8+HOURS.index(hour))%len(candidates)
    return candidates[start:]+candidates[:start]

def photo_info(hour,day,products=None):
    return photo_candidates(hour,day,products)[0]

def choose_available_photo(hour,day,exclude=(),preferred=None,live=False):
    candidates=photo_candidates(hour,day,allow_snapshot=not live)
    if preferred:
        candidates.sort(key=lambda p:0 if (p['product_id'],p['url'])==preferred else 1)
    for info in candidates:
        if info['product_id'] in exclude:continue
        try:
            return info,get_photo(info)
        except c.Block as e:
            if str(e) not in ('OFFICIAL_FIRST_PHOTO_UNAVAILABLE','PHOTO_TOO_SMALL','PHOTO_SIZE','PHOTO_TYPE'):raise
        except (OSError,ValueError):
            continue
    raise c.Block('NO_ACCESSIBLE_OFFICIAL_FIRST_PHOTO')

def photo_caption(info):
    return 'Immagine dal catalogo Immobiliare La Sacra, utilizzata per illustrare il tema del post. Prima foto della scheda ufficiale: '+info['origin']+'. Disponibilità e condizioni da confermare con l’agenzia.'
@functools.lru_cache(maxsize=1)
def logo():
    encoded=re.search(r'data:image/png;base64,([A-Za-z0-9+/=]+)',LOGO.read_text(encoding='utf-8'))
    c.need(encoded is not None,'OFFICIAL_LOGO_MISSING')
    im=Image.open(io.BytesIO(base64.b64decode(encoded.group(1),validate=True))).convert('RGBA')
    c.need(im.width>200 and im.height>40,'OFFICIAL_LOGO_INVALID')
    return im

def get_photo(info):
    c.need(info.get('position')==1 and allowed_image(info['url']) and info['origin'].startswith(SOURCE+'/products/'),'OFFICIAL_FIRST_PHOTO_REQUIRED')
    path=BANK+info['key']+'.jpg'
    endpoint=old.API+quote(path,safe='/')
    try:
        stored=old.call(endpoint,token=old.GH,gh=True)
        raw=base64.b64decode(stored['content'])
    except RuntimeError as e:
        if str(e)!='GitHub API HTTP 404':raise
        c.need(allowed_image(info['url']),'PHOTO_HOST')
        # A second URL is allowed only for the same official image/version, never another image.
        raw=None
        for url in (info['url'],info.get('cdn_url')):
            if not url:continue
            c.need(allowed_image(url),'PHOTO_HOST')
            try:
                with http.build_opener(c.NoRedirect).open(http.Request(url,headers={'User-Agent':'CASE247 editorial graphics'}),timeout=30) as resp:
                    c.need(resp.headers.get_content_type() in ('image/jpeg','image/png','image/webp'),'PHOTO_TYPE')
                    raw=resp.read(8_000_001)
                break
            except OSError:continue
        c.need(raw is not None,'OFFICIAL_FIRST_PHOTO_UNAVAILABLE')
        c.need(len(raw)<=8_000_000,'PHOTO_SIZE')
        source=ImageOps.exif_transpose(Image.open(io.BytesIO(raw))).convert('RGB')
        c.need(min(source.size)>=240,'PHOTO_TOO_SMALL')
        source.thumbnail((1600,1600))
        out=io.BytesIO();source.save(out,format='JPEG',quality=90,optimize=True);raw=out.getvalue()
        old.call(endpoint,'PUT',{'message':'CASE247: licensed editorial photo '+info['key'],'content':base64.b64encode(raw).decode(),'branch':'main'},old.GH,True)
    im=Image.open(io.BytesIO(raw)).convert('RGB')
    c.need(min(im.size)>=240,'PHOTO_TOO_SMALL')
    return im

@functools.lru_cache(maxsize=128)
def font(size,bold=False):return ImageFont.truetype(BOLD if bold else REG,size)
def wrap(draw,text,ft,width):
    lines=[];line=''
    for w in text.split():
        trial=(line+' '+w).strip()
        if line and draw.textlength(trial,font=ft)>width:lines.append(line);line=w
        else:line=trial
    if line:lines.append(line)
    return lines
def fit(draw,text,width,height,start,minimum,bold=False,spacing=1.19):
    for size in range(start,minimum-1,-1):
        ft=font(size,bold);lines=wrap(draw,text,ft,width);step=round(size*spacing)
        if len(lines)*step<=height and all(draw.textlength(line,font=ft)<=width for line in lines):
            return ft,lines,step
    raise c.Block('GRAPHIC_TEXT_OVERFLOW')
def block(draw,text,box,start,minimum,bold=False,color=INK):
    x,y,w,h=box;ft,lines,step=fit(draw,text,w,h,start,minimum,bold)
    for line in lines:draw.text((x,y),line,font=ft,fill=color,anchor='lt');y+=step
    return y
def render(title,body,angle,label,cta,photo,logo_image=None):
    im=Image.new('RGB',(1080,1350),'white');d=ImageDraw.Draw(im)
    d.rectangle((36,22,1044,27),fill=RED)
    mark=(logo_image if logo_image is not None else logo()).copy()
    mark.thumbnail((970,208),Image.Resampling.LANCZOS)
    # Upscale official mark proportionally; never redraw or stretch the logo.
    factor=min(970/mark.width,208/mark.height)
    mark=mark.resize((round(mark.width*factor),round(mark.height*factor)),Image.Resampling.LANCZOS)
    im.paste(mark,((1080-mark.width)//2,36+(208-mark.height)//2),mark)
    d.rectangle((36,253,1044,258),fill=RED)
    # Rubric labels are internal metadata, never customer-facing text.
    end=block(d,title,(44,300,992,206),72,47,True,NAVY)
    d.rounded_rectangle((45,end+9,min(320,1040),end+16),radius=3,fill=BLUE)
    # Photo remains prominent; a white text column never overlays busy imagery.
    pic=ImageOps.pad(photo,(482,498),method=Image.Resampling.LANCZOS,color='white',centering=(.5,.5))
    mask=Image.new('L',pic.size,0);ImageDraw.Draw(mask).rounded_rectangle((0,0,481,497),radius=28,fill=255)
    im.paste(pic,(558,525),mask)
    d.rectangle((44,529,50,1006),fill=BLUE)
    block(d,body,(70,540,459,453),40,30,False,INK)
    d.text((1038,1032),'Foto dal catalogo La Sacra',font=font(18),fill='#54677a',anchor='ra')
    d.rounded_rectangle((40,1070,1040,1218),radius=29,fill=BLUE)
    d.ellipse((64,1092,168,1196),fill='#17864d',outline='white',width=4)
    d.text((116,1144),'WA',font=font(31,True),fill='white',anchor='mm')
    block(d,cta,(194,1091,816,65),45,32,True,'white')
    d.text((194,1167),'WhatsApp  +39 371 370 8294',font=font(31,True),fill='white',anchor='lt')
    d.line((40,1247,1040,1247),fill=BLUE,width=2)
    # Agency-only graphic: no personal signature, personal website or address.
    d.text((540,1293),'IMMOBILIARE LA SACRA',font=font(30,True),fill=BLUE,anchor='mm')
    out=io.BytesIO();im.save(out,format='JPEG',quality=93,optimize=True,subsampling=0)
    return out.getvalue()
