"""Independent CASE247 owner-acquisition publisher. Disabled until all assets are approved."""
import argparse, datetime as dt, hashlib, io, json, os, re, time
from pathlib import Path
from urllib.parse import quote, urlsplit
from urllib.request import Request, build_opener, HTTPRedirectHandler
from zoneinfo import ZoneInfo
from PIL import Image, ImageChops, ImageStat

ROME = ZoneInfo('Europe/Rome')
HOURS = (10, 15, 22)
CAMPAIGN = 'acquisizione_proprietari'
REPO = 'josephsocialmedia2-spec/joseph-link-in-bio-Copia'
CFG = Path('config/case247-owner-acquisition.json')
LEDGER = 'campagne/case247/auto-feed/acquisition-ledger.json'
ASSETS = 'campagne/case247/auto-feed/acquisition-assets/'
CHANNELS = {('1402024242991896','1402024242991896','facebook'),
            ('17841415827906266','1402024242991896','instagram'),
            ('1369886826218533','1369886826218533','facebook'),
            ('1382063551667161','1382063551667161','facebook'),
            ('1501277173066343','1501277173066343','facebook')}

class Block(RuntimeError): pass
class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, *args, **kwargs): return None

def need(ok, message):
    if not ok: raise Block(message)

def validate(cfg, channels):
    need(cfg.get('campaign') == CAMPAIGN and cfg.get('timezone') == 'Europe/Rome', 'CONFIG_INVALID')
    need(type(cfg.get('enabled')) is bool, 'ENABLE_FLAG_INVALID')
    need(tuple(s['hour'] for s in cfg['slots']) == HOURS, 'SLOT_ALLOWLIST')
    need(len(channels) == 5 and {(d['id'],d['page_id'],d['network']) for d in channels} == CHANNELS, 'CHANNEL_ALLOWLIST')

def due(now):
    local = now.astimezone(ROME)
    return [h for h in HOURS if h <= local.hour]

def key(day, hour): return f'{day.isoformat()}-{hour:02d}'

def sha(data): return hashlib.sha256(data).hexdigest()

def asset_bytes(path, digest, jpeg=False):
    need(isinstance(path,str) and path.startswith(ASSETS) and '..' not in Path(path).parts, 'ASSET_PATH_INVALID')
    p = Path(path)
    need(p.is_file(), 'ASSET_MANCANTE')
    data = p.read_bytes()
    need(0 < len(data) <= 8*1024*1024 and sha(data) == digest, 'ASSET_NON_VALIDO')
    with Image.open(io.BytesIO(data)) as im:
        need(im.width >= 320 and im.height >= 320 and (not jpeg or im.format == 'JPEG'), 'ASSET_FORMAT_INVALID')
        im.verify()
    return data

def similar(a,b):
    with Image.open(io.BytesIO(a)) as x, Image.open(io.BytesIO(b)) as y:
        if abs(x.width/x.height-y.width/y.height) > .035: return False
        x=x.convert('RGB').resize((64,64)); y=y.convert('RGB').resize((64,64))
        return max(ImageStat.Stat(ImageChops.difference(x,y)).mean) <= 12

def fetch_image(url, hosts):
    p=urlsplit(url); host=p.hostname or ''
    need(p.scheme=='https' and not p.username and not p.password and p.port in (None,443) and any(host==h or host.endswith('.'+h) for h in hosts), 'MEDIA_HOST_INVALID')
    with build_opener(NoRedirect).open(Request(url), timeout=25) as res:
        need(res.headers.get_content_type() in ('image/jpeg','image/png','image/webp'), 'MEDIA_CONTENT_TYPE')
        data=res.read(8*1024*1024+1)
    need(0<len(data)<=8*1024*1024, 'MEDIA_SIZE')
    return data

def build(cfg, channels, day, remote=False):
    validate(cfg, channels)
    plans={}
    for slot in cfg['slots']:
        h=slot['hour']; a=slot.get('asset'); captions=slot.get('caption')
        if slot.get('withdrawn') is True: continue
        need(isinstance(a,dict) and a.get('approved') is True, f'ASSET_MANCANTE_{h}')
        need(isinstance(captions,dict) and set(captions)=={d['id'] for d in channels} and all(isinstance(v,str) and v.strip() for v in captions.values()), f'CAPTION_MANCANTE_{h}')
        need(len(set(captions.values()))==5, f'CAPTION_NOT_DISTINCT_{h}')
        original=asset_bytes(a['original_path'],a['original_sha256'])
        delivery=asset_bytes(a['delivery_path'],a['delivery_sha256'],jpeg=True)
        need(similar(original,delivery), 'DELIVERY_DIFFERS_FROM_ORIGINAL')
        url=f'https://raw.githubusercontent.com/{REPO}/main/'+quote(a['delivery_path'],safe='/')
        if remote: need(fetch_image(url,('raw.githubusercontent.com',))==delivery, 'PUBLIC_ASSET_MISMATCH')
        jobs=[]
        for d in channels:
            # Keep approved base caption; unique visible daily reference prevents stale remote matches.
            caption=captions[d['id']]+f'\n\nRif. CASE247 {day.isoformat()} {h:02d}:00'
            jobs.append(dict(d,content_id=f'CASE247-ACQ-{key(day,h)}-{d["id"]}',caption=caption))
        plans[h]=(jobs,url,delivery,a['original_sha256'])
    return plans

def verified(row):
    return row.get('stato')=='PUBBLICATO' and bool(row.get('post_id') and row.get('permalink')) and row.get('media_verified') is True

def verify_attachment(c,d,row,token,expected):
    pid=row['post_id']
    need(bool(re.fullmatch(r'[0-9]+(?:_[0-9]+)?',pid)), 'POST_ID_INVALID')
    if d['network']=='instagram':
        obj=c.graph(token,pid+'?fields=id,media_type,media_url,caption')
        need(obj.get('id')==pid and obj.get('media_type')=='IMAGE' and obj.get('caption')==d['caption'], 'REMOTE_PAYLOAD_MISMATCH')
        url=obj.get('media_url')
    else:
        obj=c.graph(token,pid+'?fields=id,message,attachments{media,type}')
        items=(obj.get('attachments') or {}).get('data',[])
        need(obj.get('id')==pid and obj.get('message')==d['caption'] and len(items)==1, 'REMOTE_PAYLOAD_MISMATCH')
        url=((items[0].get('media') or {}).get('image') or {}).get('src')
    need(isinstance(url,str) and similar(expected,fetch_image(url,('fbcdn.net','cdninstagram.com','fbsbx.com'))), 'MEDIA_NON_VERIFICATO')

def main():
    parser=argparse.ArgumentParser(); parser.add_argument('--live',action='store_true'); parser.add_argument('--single-request',action='store_true'); args=parser.parse_args()
    cfg=json.loads(CFG.read_text()); channels=json.loads(Path(cfg['channels_config']).read_text())['channels']; validate(cfg,channels)
    now=dt.datetime.now(ROME); day=now.date()
    if not cfg['enabled']:
        if args.live: raise Block('CAMPAIGN_DISABLED: scheduled acquisition cannot publish')
        print('DISABLED: original assets and approved captions not yet integrated'); return
    selected_hours=[h for h in due(now) if not next(s for s in cfg['slots'] if s['hour']==h).get('withdrawn',False)]
    selected_ids={d['id'] for d in channels}
    if args.single_request:
        need(args.live and os.getenv('GITHUB_EVENT_NAME')=='push', 'SINGLE_EVENT_INVALID')
        request=json.loads(Path('config/case247-owner-single-request.json').read_text())
        expires=dt.datetime.fromisoformat(request['expires_local'])
        issued=dt.datetime.fromisoformat(request['issued_at'])
        if request['date']!=day.isoformat() or not (issued<=now<=expires):
            print('SINGLE_REQUEST_EXPIRED'); return
        need(expires-issued<=dt.timedelta(minutes=45), 'SINGLE_WINDOW_INVALID')
        need(request['hour'] in selected_hours and request['channel_id'] in selected_ids, 'SINGLE_TARGET_INVALID')
        selected_hours=[request['hour']]; selected_ids={request['channel_id']}
    plans=build(cfg,channels,day,remote=args.live)
    if not args.live:
        print('DRY_RUN_VALIDATED',sum(len(p[0]) for p in plans.values())); return
    need(os.getenv('GITHUB_ACTIONS')=='true' and os.getenv('GITHUB_REPOSITORY')==REPO and os.getenv('GITHUB_REF')=='refs/heads/main' and (os.getenv('GITHUB_EVENT_NAME') in ('schedule','workflow_dispatch') or (args.single_request and os.getenv('GITHUB_EVENT_NAME')=='push')), 'LIVE_NOT_AUTHORIZED')
    need(not any(os.getenv(k,'').lower()=='true' for k in ('OTHER_B2B','OTHER_TERRITORY')), 'OTHER_PUBLISHER_ACTIVE')
    import case247_cloud as c
    import case247_five_live as f
    import case247_b2b_publish as old
    tokens=c.system_page_tokens(os.getenv('CASE247_META_SYSTEM_USER_TOKEN'),{d['page_id'] for d in channels})
    for d in channels: c.identity(tokens[d['page_id']],d['page_id'],d['id'] if d['network']=='instagram' else None)
    for h in selected_hours:
        jobs,url,data,original_hash=plans[h]
        for d in jobs:
            if d['id'] not in selected_ids: continue
            need(dt.datetime.now(ROME).date()==day and h in due(dt.datetime.now(ROME)), 'SLOT_EXPIRED')
            ledger,rev=old.read(LEDGER); campaigns=ledger.setdefault('campaigns',{})
            entry=campaigns.setdefault(key(day,h),dict(plan=jobs,image_url=url,original_sha256=original_hash,rows={}))
            need(entry.get('plan')==jobs and entry.get('image_url')==url and entry.get('original_sha256')==original_hash, 'FROZEN_PLAN_CHANGED')
            row=entry['rows'].setdefault(d['id'],dict(stato='PRONTO',id=d['id'],network=d['network']))
            def save():
                nonlocal rev
                ledger['checked_at_utc']=dt.datetime.now(dt.timezone.utc).isoformat(); rev=old.write(LEDGER,ledger,rev)
            if verified(row) or (not row.get('post_id') and row.get('stato')!='PRONTO'): continue
            try:
                f.publish(d,row,tokens[d['page_id']],[url],save)
                if row.get('stato')=='PUBBLICATO':
                    row['media_verified']=False; row['media_status']='MEDIA_NON_VERIFICATO'; save()
                    verify_attachment(c,d,row,tokens[d['page_id']],data)
                    row.update(media_verified=True,media_status='VERIFIED',media_verified_at=dt.datetime.now(dt.timezone.utc).isoformat()); save()
            except c.Limit: raise
            except (Block,c.Block,OSError,ValueError) as exc:
                row['media_verified']=False; row['media_status']='MEDIA_NON_VERIFICATO'; row['errore']=str(exc) if isinstance(exc,(Block,c.Block)) else type(exc).__name__; save()
            time.sleep(5)
    ledger,_=old.read(LEDGER)
    campaigns=ledger.get('campaigns',{})
    expected=len(selected_hours)*len(selected_ids)
    missing=[]
    for h in selected_hours:
        rows=campaigns.get(key(day,h),{}).get('rows',{})
        for d in channels:
            if d['id'] not in selected_ids: continue
            if not verified(rows.get(d['id'],{})):
                row=rows.get(d['id'],{})
                missing.append(f"{h:02d}/{d['id']}: {row.get('stato','MANCANTE')} {row.get('media_status','')}")
    print(f'ACQUISITION VERIFIED {expected-len(missing)}/{expected} due publications')
    if missing:
        for item in missing: print('::error::ACQUISITION_INCOMPLETE '+item)
        raise Block('ACQUISITION_INCOMPLETE: '+str(len(missing))+' due publications not confirmed')

if __name__=='__main__': main()
