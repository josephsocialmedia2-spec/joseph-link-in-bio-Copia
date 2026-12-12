"""La Sacra premium layout — deterministic and free; no synthetic listing photos."""
import base64, io, re, functools, urllib.request as http
from pathlib import Path
from urllib.parse import quote,urlsplit
from PIL import Image, ImageDraw, ImageFont, ImageOps
import case247_cloud as c
import case247_b2b_publish as old

REV='LA_SACRA_PREMIUM_V2'
LOGO=Path('gestione/volantini-premium/branding-logo.js')
BANK='campagne/case247/auto-feed/sacra-photo-bank/'
PHOTOS=[["casa","1766603636700-e9d80473f40f","Alef Morais","https://unsplash.com/photos/modern-house-with-large-windows-and-a-green-lawn-d2hYqpR0YS0"],["interni","1767257919396-ede513c060af","MChe Lee","https://unsplash.com/photos/sunlight-streams-across-a-modern-living-room-with-couch-Q0aniuqk4zU"],["chiavi","1758523671285-9ff3f4e0ff38","Vitaly Gariev","https://unsplash.com/photos/couple-happily-moving-into-a-new-home-x8l4lN6-xd0"],["mutuo","1724304406928-c43b01912fa1","Jakub Żerdzicki","https://unsplash.com/photos/house-key-and-calculator-for-real-estate-RVk8EwpRwNs"],["documenti","1759429255330-51145b170dad","Jakub Żerdzicki","https://unsplash.com/photos/folder-with-house-drawings-and-keys-miniature-houses-sCV3336RlIw"],["analisi","1772588627327-1eeddcf73c11","Kelly Sikkema","https://unsplash.com/photos/person-reviewing-documents-with-calculator-and-laptop-0oZpRxG5Hkk"]]
BY_HOUR={8:[0,1,2],10:[4,0,1],12:[0,2,4],14:[3,4,5],16:[1,0,2],18:[5,4,3],20:[4,3,0],21:[2,1,0]}
NAVY='#102740'; BLUE='#006ba8'; RED='#d71920'; INK='#182d41'
BOLD='/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf'
REG='/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf'

def photo_info(hour, day):
    indices=BY_HOUR[hour]
    p=PHOTOS[indices[(day.toordinal()+hour)%len(indices)]]
    return dict(key=p[0],url='https://images.unsplash.com/photo-'+p[1]+'?auto=format&fit=crop&fm=jpg&q=85&w=1600',credit=p[2]+' / Unsplash',origin=p[3],license='Unsplash License (commercial reuse)')
def photo_caption(info):
    return 'Immagine illustrativa, non riferita a un immobile in vendita. Foto: '+info['credit']+'; licenza Unsplash License; fonte '+info['origin']
@functools.lru_cache(maxsize=1)
def logo():
    encoded=re.search(r'data:image/png;base64,([A-Za-z0-9+/=]+)',LOGO.read_text(encoding='utf-8'))
    c.need(encoded is not None,'OFFICIAL_LOGO_MISSING')
    im=Image.open(io.BytesIO(base64.b64decode(encoded.group(1),validate=True))).convert('RGBA')
    c.need(im.width>200 and im.height>40,'OFFICIAL_LOGO_INVALID')
    return im

def get_photo(info):
    path=BANK+info['key']+'.jpg'
    endpoint=old.API+quote(path,safe='/')
    try:
        stored=old.call(endpoint,token=old.GH,gh=True)
        raw=base64.b64decode(stored['content'])
    except RuntimeError as e:
        if str(e)!='GitHub API HTTP 404':raise
        c.need(urlsplit(info['url']).hostname=='images.unsplash.com','PHOTO_HOST')
        with http.build_opener(c.NoRedirect).open(http.Request(info['url'],headers={'User-Agent':'CASE247 editorial graphics'}),timeout=30) as resp:
            c.need(resp.headers.get_content_type()=='image/jpeg','PHOTO_TYPE')
            raw=resp.read(8_000_001)
        c.need(len(raw)<=8_000_000,'PHOTO_SIZE')
        source=ImageOps.exif_transpose(Image.open(io.BytesIO(raw))).convert('RGB')
        c.need(min(source.size)>=500,'PHOTO_TOO_SMALL')
        source.thumbnail((1600,1600))
        out=io.BytesIO();source.save(out,format='JPEG',quality=90,optimize=True);raw=out.getvalue()
        old.call(endpoint,'PUT',{'message':'CASE247: licensed editorial photo '+info['key'],'content':base64.b64encode(raw).decode(),'branch':'main'},old.GH,True)
    im=Image.open(io.BytesIO(raw)).convert('RGB')
    c.need(min(im.size)>=500,'PHOTO_TOO_SMALL')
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
    d.rounded_rectangle((40,288,1040,350),radius=18,fill='#e3f1fa')
    d.rectangle((40,288,50,350),fill=BLUE)
    block(d,label.upper(),(72,305,940,42),30,22,True,BLUE)
    end=block(d,title,(44,388,992,206),72,47,True,NAVY)
    d.rounded_rectangle((45,end+9,min(320,1040),end+16),radius=3,fill=BLUE)
    # Photo remains prominent; a white text column never overlays busy imagery.
    pic=ImageOps.fit(photo,(482,410),method=Image.Resampling.LANCZOS,centering=(.5,.5))
    mask=Image.new('L',pic.size,0);ImageDraw.Draw(mask).rounded_rectangle((0,0,481,409),radius=28,fill=255)
    im.paste(pic,(558,613),mask)
    d.rectangle((44,617,50,1006),fill=BLUE)
    block(d,body,(70,628,459,365),40,30,False,INK)
    d.text((1038,1032),'Immagine illustrativa',font=font(18),fill='#54677a',anchor='ra')
    d.rounded_rectangle((40,1070,1040,1218),radius=29,fill=BLUE)
    d.ellipse((64,1092,168,1196),fill='#17864d',outline='white',width=4)
    d.text((116,1144),'WA',font=font(31,True),fill='white',anchor='mm')
    block(d,cta,(194,1091,816,65),45,32,True,'white')
    d.text((194,1167),'WhatsApp  +39 371 370 8294',font=font(31,True),fill='white',anchor='lt')
    d.line((40,1247,1040,1247),fill=BLUE,width=2)
    d.text((43,1267),'Joseph Digital Strategist',font=font(28,True),fill=NAVY,anchor='lt')
    d.text((43,1310),'www.josephdigitalstrategist.com',font=font(23),fill=NAVY,anchor='lt')
    d.text((1037,1272),'IMMOBILIARE LA SACRA',font=font(24,True),fill=BLUE,anchor='ra')
    out=io.BytesIO();im.save(out,format='JPEG',quality=93,optimize=True,subsampling=0)
    return out.getvalue()
