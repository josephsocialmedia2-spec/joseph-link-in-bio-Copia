"""Strict CASE247 release asset gate. No social, CRM, or catalogue mutation.
Only explicit agency-verified listings are eligible for the new pipeline.
"""
from __future__ import annotations
import datetime as dt
import hashlib, io, re, tempfile
from pathlib import Path
from urllib.parse import unquote, urlsplit
from PIL import Image, ImageDraw, ImageOps
from case247_qa_gate import validate
import case247_sacra_graphics as design
import case247_cloud as cloud

CENTRAL = '1402024242991896'
CHANNELS = {CENTRAL:'Valle di Susa','17841415827906266':'Instagram',
            '1369886826218533':'Avigliana','1382063551667161':'Almese','1501277173066343':'Villar Dora'}
BLOCKED_STATUS = re.compile(r'vendut[oaie]|intrattativa|riservat[oaie]|nondisponibil[ei]|soldout|ritirat[oaie]|esaurit[oaie]', re.I)

def unavailable(*fields):
    # Includes CamelCase and filenames such as Casa_in_trattativa.png.
    return any(BLOCKED_STATUS.search(re.sub(r'[^a-zA-Z]','',unquote(str(x)))) for x in fields if x)

def official_url(url):
    u = urlsplit(str(url))
    return (u.scheme == 'https' and u.netloc == 'lasacraimmobiliare.it'
            and re.fullmatch(r'/products/[a-z0-9][a-z0-9-]*',u.path) is not None
            and not u.query and not u.fragment)

def eligible(photo, source_record, catalog_record, verified_record, now, towns, geo):
    """Three independently identified records. The registry must be explicit, fresh,
    and exact; ACTIVE/available Shopify variants alone are not authorization."""
    from case247_territorial_engine import eligible_towns
    try:
        pid=str(photo['product_id']); verified_at=dt.datetime.fromisoformat(verified_record['verified_at'].replace('Z','+00:00'))
        if verified_at.tzinfo is None or now-verified_at>dt.timedelta(hours=36) or verified_at>now+dt.timedelta(minutes=5):return False
        if not (str(source_record['id'])==str(catalog_record['id'])==str(verified_record['id'])==pid):return False
        if verified_record.get('availability_status')!='AVAILABLE' or verified_record.get('verified_by_agency') is not True:return False
        if catalog_record.get('availability_status')!='AVAILABLE' or catalog_record.get('location_status')!='VERIFICATO_FONTE':return False
        if not official_url(photo['origin']) or not design.allowed_image(photo['url']) or re.search(r'chatgpt|dall.?e|midjourney|stable.?diffusion',unquote(photo['url']),re.I):return False
        if not (verified_record.get('url')==catalog_record.get('url')==photo['origin'] and
                verified_record.get('town_id')==catalog_record.get('town_id') and
                str(verified_record.get('price'))!='None' and
                design.official_price([{'price':verified_record['price']}])==photo['price'] and
                design.official_price([{'price':catalog_record['price']}])==photo['price']):return False
        images=source_record.get('images') or []
        if unavailable(source_record.get('title'),source_record.get('tags'),source_record.get('body_html'),
                       catalog_record.get('title'),catalog_record.get('description'),
                       *(str(im.get('src',''))+' '+str(im.get('alt','')) for im in images)):
            return False
        # All three territorial audiences must actually fall within the existing
        # validated 10km conservative boundary; central and IG are not town pages.
        needed={'avigliana','almese','villar-dora'}
        return needed <= {t['id'] for t,_ in eligible_towns(catalog_record,towns,geo)}
    except (KeyError,ValueError,TypeError,AttributeError):return False

def choose_verified(catalog,registry,towns,geo,now,exclude=(),preferred=None,products=None,only_id=None):
    try:
        stamp=dt.datetime.fromisoformat(catalog['last_success_at'].replace('Z','+00:00'))
        cloud.need(stamp.tzinfo is not None and dt.timedelta(minutes=-5)<=now-stamp<=dt.timedelta(hours=36),'CATALOG_NOT_FRESH')
    except (KeyError,ValueError,TypeError):raise cloud.Block('CATALOG_NOT_FRESH') from None
    verified=list(registry.get('items') or [])+list(registry.get('agency_availability_confirmations') or [])
    cloud.need(isinstance(verified,list) and bool(verified),'NO_AGENCY_VERIFIED_LISTINGS')
    # No fallback to a snapshot or second gallery image for the strict path.
    products=design.live_inventory() if products is None else products
    indexed={str(x['id']):x for x in catalog.get('items',[]) if isinstance(x,dict) and 'id' in x}
    registry_idx={str(x['id']):x for x in verified if isinstance(x,dict) and 'id' in x}
    candidates=[]
    for p in products:
        q=design.first_photo(p)
        if not q or q['product_id'] in exclude or (only_id and q['product_id']!=only_id):continue
        pid=q['product_id']
        if pid in indexed and pid in registry_idx and eligible(q,p,indexed[pid],registry_idx[pid],now,towns,geo):
            q=dict(q,town_id=indexed[pid]['town_id'],availability_verified_at=registry_idx[pid]['verified_at'],verification='AGENCY_VERIFIED_CURRENT')
            candidates.append(q)
    candidates.sort(key=lambda q:(preferred is not None and (q['product_id'],q['url'])!=preferred,q['product_id']))
    cloud.need(bool(candidates),'NO_MATCHING_VERIFIED_PROPERTY')
    for p in candidates:
        try:return p,design.get_photo(p)
        except (cloud.Block,OSError,ValueError):continue
    raise cloud.Block('NO_ACCESSIBLE_VERIFIED_FIRST_PHOTO')

def render_checked(title,body,cta,photo,product,logo_img=None):
    """Generate deterministic premium media and measure actual drawn text, then
    run the existing case247_qa_gate on those exact encoded bytes."""
    cloud.need(product.get('verification')=='AGENCY_VERIFIED_CURRENT' and official_url(product.get('origin')) and design.allowed_image(product['url']),'SOURCE_NOT_VERIFIED')
    im=Image.new('RGB',(1080,1350),'#FFFFFF'); d=ImageDraw.Draw(im); boxes=[]
    mark=(logo_img if logo_img is not None else design.logo()).copy()
    mark.thumbnail((900,135),Image.Resampling.LANCZOS); im.paste(mark,((1080-mark.width)//2,66+(135-mark.height)//2),mark if mark.mode=='RGBA' else None)
    d.rectangle((80,215,1000,220),fill='#E30613')
    def block(txt, x,y,w,h,top,minimum,bold,fg,bg):
        ft,lines,step=design.fit(d,txt,w,h,top,minimum,bold)
        for line in lines:
            rect=d.textbbox((x,y),line,font=ft,anchor='lt')
            d.text((x,y),line,font=ft,fill=fg,anchor='lt')
            boxes.append({'bounds':[rect[0],rect[1],rect[2]-rect[0],rect[3]-rect[1]],'foreground':fg,'background':bg})
            y+=step
        return y
    block(title,90,242,900,120,56,30,True,'#0A3678','#FFFFFF')
    block(body,90,374,900,108,32,24,False,'#0A3678','#FFFFFF')
    hero=ImageOps.contain(ImageOps.exif_transpose(photo).convert('RGB'),(900,480),method=Image.Resampling.LANCZOS)
    cloud.need(min(photo.size)>=400,'SOURCE_PHOTO_TOO_SMALL')
    im.paste(hero,((1080-hero.width)//2,495+(480-hero.height)//2))
    block(product['title'],90,985,900,75,35,23,True,'#0A3678','#FFFFFF')
    d.rounded_rectangle((80,1065,1000,1140),18,fill='#0A3678')
    block(design.display_price(product['price']),100,1080,860,50,45,33,True,'#FFFFFF','#0A3678')
    block(cta,90,1150,900,55,34,24,True,'#0A3678','#FFFFFF')
    block('WhatsApp 371 370 8294',90,1221,900,45,36,26,True,'#0A3678','#FFFFFF')
    buf=io.BytesIO();im.save(buf,format='JPEG',quality=93,optimize=True,subsampling=0);raw=buf.getvalue()
    sha=hashlib.sha256(raw).hexdigest()
    qa={'format':'static','text_boxes':boxes,'town_id':product['town_id'],'source_town_id':product['town_id'],'url':product['origin'],'source_image_url':product['url'],'phone':'371 370 8294','whatsapp':'https://wa.me/393713708294','sha256':sha,'size_bytes':len(raw),'product_id':product['product_id'],'availability_verified_at':product['availability_verified_at'],'version':'CASE247_AUTOPILOT_V1'}
    with tempfile.TemporaryDirectory() as td:
        root=Path(td);p=root/'asset.jpg';p.write_bytes(raw)
        result=validate(dict(qa,file=p.name),root,{product['town_id']},set())
    cloud.need(result.get('status')=='PASS' and result.get('sha256')==sha,'QA_REJECTED:'+','.join(result.get('errors',[])))
    return raw,dict(qa,status='PASS')

def sha_ok(raw,asset):
    return isinstance(asset,dict) and asset.get('status')=='PASS' and asset.get('version')=='CASE247_AUTOPILOT_V1' and asset.get('size_bytes')==len(raw) and hashlib.sha256(raw).hexdigest()==asset.get('sha256')

def verified_delivery(url,asset):
    from urllib.request import build_opener,Request
    u=urlsplit(str(url))
    prefix=('/joseph-link-in-bio-Copia/campagne/case247/auto-feed/eight-assets/' if u.hostname=='josephsocialmedia2-spec.github.io' else '/'+cloud.REPO+'/main/campagne/case247/auto-feed/eight-assets/')
    if u.scheme!='https' or u.hostname not in ('josephsocialmedia2-spec.github.io','raw.githubusercontent.com') or not u.path.startswith(prefix) or '..' in u.path or u.query or u.fragment:return False
    try:
        size=asset['size_bytes']
        if not isinstance(size,int) or not 1<=size<=8*1024*1024:return False
        with build_opener(cloud.NoRedirect).open(Request(url),timeout=20) as res:
            return res.headers.get_content_type()=='image/jpeg' and sha_ok(res.read(size+1),asset)
    except (OSError,ValueError,TypeError,KeyError):return False

def canary_receipt(ledger, day=None):
    record=ledger.get('autopilot_canary')
    if not isinstance(record,dict) or record.get('status')!='VERIFIED' or (day and record.get('date')!=str(day)):return False
    camp=ledger.get('campaigns',{}).get(record.get('campaign_key'),{}); row=camp.get('rows',{}).get(CENTRAL,{})
    return bool(camp.get('autopilot_candidate') is True and row.get('stato')=='PUBBLICATO'
        and row.get('post_id')==record.get('post_id') and row.get('permalink')==record.get('permalink')
        and re.fullmatch(CENTRAL+r'_[0-9]+',str(row.get('post_id',''))) and urlsplit(str(row.get('permalink'))).hostname in ('facebook.com','www.facebook.com')
        and row.get('intent_run_id')==record.get('run_id') and camp.get('qa_asset',{}).get('sha256')==record.get('sha256')
        and camp.get('qa_asset',{}).get('status')=='PASS' and re.fullmatch('[a-f0-9]{64}',str(record.get('sha256'))))
