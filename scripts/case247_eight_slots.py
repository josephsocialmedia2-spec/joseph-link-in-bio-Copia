"""Eight authorized editorial slots for CASE247. Separate ledger; no old-post replay."""
import base64, datetime as dt, hashlib, io, json, os, re, time, urllib.request as http
from pathlib import Path
from zoneinfo import ZoneInfo
from urllib.parse import quote,urlsplit
from PIL import Image,ImageDraw,ImageFont
import case247_five_live as f
import case247_cloud as c
import case247_b2b_publish as old
import case247_sacra_graphics as design
import case247_autopilot_asset as auto
from case247_territorial_engine import bind_qa_asset

CFG=Path('config/case247-eight-slots.json')
LEDGER='campagne/case247/auto-feed/eight-slot-ledger.json'
ASSETS='campagne/case247/auto-feed/eight-assets/'
CAT=Path('immobili/catalogo.json')
VERIFIED=Path('catalogo-premium/immobili-verificati.json')
ROME=ZoneInfo('Europe/Rome')
HOURS=(8,10,12,14,16,18,20,21)
def validate(cfg):
    f.validate(cfg)
    c.need(cfg.get('graphics_standard')==design.REV,'MANDATORY_GRAPHICS_STANDARD')
    c.need(set(cfg.get('graphics_cta',{}))==set(map(str,HOURS)),'GRAPHICS_CTA_MISSING')
    c.need(tuple(x['hour'] for x in cfg['slots'])==HOURS,'SLOT_ALLOWLIST')
    c.need(all(len(x['topics'])==7 for x in cfg['slots']) and len(cfg['weekly_angles'])==4,'EDITORIAL_LIBRARY')
def index(cfg,day):
    n=(day-dt.date.fromisoformat(cfg['start_date'])).days
    c.need(0<=n<28,'EDITORIAL_REFRESH_REQUIRED')
    return n%7,n//7
def effective_hour(slot,day):
    start=slot.get('scheduled_from')
    return slot.get('scheduled_hour',slot['hour']) if start and day>=dt.date.fromisoformat(start) else slot['hour']
def slot_for(cfg,now):
    return next((s for s in cfg['slots'] if effective_hour(s,now.date())==now.hour),None)
def recovery_slot(cfg,now,event):
    # Explicit, dated recovery on push. Never allow a generic push to publish.
    rec=cfg.get('recovery',{})
    if event!='push' or rec.get('date')!=now.date().isoformat():return None
    if rec.get('slot') not in HOURS:return None
    expires=dt.datetime.fromisoformat(rec['expires_local'])
    if expires.tzinfo is None or now>=expires or now.hour<rec['slot']:return None
    return next(s for s in cfg['slots'] if s['hour']==rec['slot'])

TRIGGER=Path('config/case247-trigger.json')
def marker_slots(cfg,now,event,marker):
    # A fresh external marker can trigger ONLY a current, already-authorized slot.
    # A one-time recovery may cover the three missed slots of 12 December only.
    if event!='push' or not isinstance(marker,dict) or marker.get('date')!=now.date().isoformat():return []
    try:
        issued=dt.datetime.fromisoformat(marker['issued_at'])
        expires=dt.datetime.fromisoformat(marker['expires_local'])
    except (ValueError,TypeError,KeyError):return []
    if issued.tzinfo is None or expires.tzinfo is None or not issued<=now<expires:return []
    if expires-issued>dt.timedelta(hours=1):return []
    if marker.get('kind')=='scheduled':
        if marker.get('slot')!=now.hour or slot_for(cfg,now) is None or now.minute<7:return []
        if issued.astimezone(ROME).hour!=now.hour or expires.astimezone(ROME).date()!=now.date():return []
        return [slot_for(cfg,now)]
    if marker.get('kind')=='recovery' and now.date().isoformat()=='2026-12-12':
        if marker.get('slots')!=[12,14,16] or now.hour!=17 or expires>dt.datetime(2026,12,12,18,tzinfo=ROME):return []
        return [s for s in cfg['slots'] if s['hour'] in (12,14,16)]
    return []

def catchup_marker(now,event,marker):
    if event!='push' or not isinstance(marker,dict) or marker.get('kind')!='catchup' or marker.get('date')!=now.date().isoformat():return False
    try:
        issued=dt.datetime.fromisoformat(marker['issued_at'])
        expires=dt.datetime.fromisoformat(marker['expires_local'])
    except (ValueError,TypeError,KeyError):return False
    return issued.tzinfo is not None and expires.tzinfo is not None and issued<=now<expires and expires-issued<=dt.timedelta(hours=1) and issued.astimezone(ROME).date()==now.date()

def due_slots(cfg,now,campaigns):
    # Local-day catch-up: never send tomorrow's slots or replay past days.
    return [s for s in cfg['slots'] if (now.hour,now.minute)>=(effective_hour(s,now.date()),7)
            and count(campaigns.get(now.date().isoformat()+'-'+str(s['hour']).zfill(2),{}).get('rows',{}))<5]

def read_marker():
    try:return json.loads(TRIGGER.read_text())
    except (OSError,ValueError):return {}

def choose(cfg,slot,day):
    i,w=index(cfg,day)
    title,body=slot['topics'][i]
    return title,body,cfg['weekly_angles'][w]
def catalog_state(day):
    try:
        cat=json.loads(CAT.read_text());verified=json.loads(VERIFIED.read_text())
        stamp=dt.datetime.fromisoformat(cat['last_success_at']).astimezone(ROME).date()
        if stamp!=day:return 'CATALOG_NOT_CURRENT'
        if not verified.get('items'):return 'NO_VERIFIED_LISTINGS'
        return 'VERIFIED_REGISTER_REQUIRES_INDIVIDUAL_VALIDATION'
    except (OSError,ValueError,KeyError,TypeError):return 'CATALOG_UNAVAILABLE'
def build(cfg,slot,day,photo_info=None):
    title,body,angle=choose(cfg,slot,day)
    key=day.isoformat()+'-'+str(slot['hour']).zfill(2)
    extra=''
    if slot['kind']=='catalogo':
        extra='\n\nConsulta il catalogo ufficiale; disponibilità e condizioni sono da confermare con l’agenzia: '+cfg['catalog_url']
    elif slot['kind']=='mercato':
        extra='\n\nFonti e approfondimenti: '+cfg['market_url']
    credit=design.photo_caption(photo_info if photo_info is not None else design.photo_info(slot['hour'],day))
    footer='\n\n'+cfg['graphics_cta'][str(slot['hour'])]+'. '+angle+' Scrivici: '+cfg['contact']+'\n'+cfg['site']+'\n\nCASE IN PUBBLICITÀ 24/7 · Marketing e comunicazione immobiliare. Mediazione riservata ai professionisti abilitati.\n\n'+credit
    plan=[dict(d,content_id='CASE247-SLOT-'+key+'-'+d['id'],caption=d['locality']+' | '+title+'\n\n'+body+extra+footer) for d in cfg['channels']]
    return key,title,body,angle,plan
def render(title,body,angle,label,cta,photo,product):
    return design.render(title,body,angle,label,cta,photo,product)

def replaceable(campaign):
    # Only untouched queue entries may be superseded, never uncertain writes.
    rows=campaign.get('rows',{})
    return len(rows)==5 and all(x.get('stato')=='PRONTO' and not any(x.get(k) for k in ('post_id','permalink','container','attached_media','children','errore')) for x in rows.values())

def asset_url(key,graphic):
    # Content-addressed asset: never replace an image associated with a prior post.
    digest=hashlib.sha256(graphic).hexdigest()[:20]
    path=ASSETS+key+'-'+digest+'.jpg'
    url=old.MEDIA+quote(path,safe='/')
    try:
        info=old.call(old.API+quote(path,safe='/'),token=old.GH,gh=True)
        existing=base64.b64decode(info['content'])
        c.need(existing==graphic,'ASSET_MISMATCH')
    except RuntimeError as e:
        if str(e)!='GitHub API HTTP 404':raise
        old.call(old.API+quote(path,safe='/'),'PUT',{'message':'CASE247: original editorial graphic '+key,'content':base64.b64encode(graphic).decode(),'branch':'main'},old.GH,True)
    return url
def public_ready(url,graphic):
    try:
        with http.build_opener(c.NoRedirect).open(http.Request(url),timeout=20) as res:
            return res.headers.get_content_type()=='image/jpeg' and res.read(len(graphic)+1)==graphic
    except (OSError,ValueError):return False
def delivery_url(url,graphic):
    # Pages deployments may lag after GITHUB_TOKEN writes. GitHub raw is a
    # second public HTTPS delivery route, still checked byte-for-byte.
    c.need(url.startswith(old.MEDIA+ASSETS),'UNEXPECTED_ASSET_URL')
    if public_ready(url,graphic):return url
    raw='https://raw.githubusercontent.com/'+c.REPO+'/main/'+url[len(old.MEDIA):]
    if public_ready(raw,graphic):return raw
    return None

def count(rows):
    return sum(x.get('stato')=='PUBBLICATO' and bool(x.get('post_id')) and bool(x.get('permalink')) for x in rows.values())
def canary_request(marker,now,event):
    if event!='push' or not isinstance(marker,dict):return None
    plan=marker.get('autopilot_canary')
    if not isinstance(plan,dict):return None
    try:
        issued=dt.datetime.fromisoformat(plan['issued_at']);expires=dt.datetime.fromisoformat(plan['expires_local'])
        if plan['date']!=now.date().isoformat() or plan['target']!=c.FB or not re.fullmatch(r'[a-zA-Z0-9-]{12,100}',plan['request_id']) or not c.number(plan['product_id']):return None
        if not (issued.tzinfo and expires.tzinfo and issued<=now<expires and expires-issued<=dt.timedelta(hours=1)):return None
        return plan
    except (ValueError,TypeError,KeyError):return None

def extension_request(marker,now,event,ledger):
    if event!='push' or not isinstance(marker,dict) or not auto.canary_receipt(ledger,now.date()):return None
    plan=marker.get('autopilot_extend');proof=ledger['autopilot_canary']
    if not isinstance(plan,dict):return None
    try:
        issued=dt.datetime.fromisoformat(plan['issued_at']);expires=dt.datetime.fromisoformat(plan['expires_local'])
        if plan['date']!=now.date().isoformat() or set(plan['target_ids'])!=set(auto.CHANNELS)-{c.FB} or len(plan['target_ids'])!=4 or plan['canary_request_id']!=proof.get('request_id') or plan['campaign_key']!=proof['campaign_key'] or not re.fullmatch(r'[a-zA-Z0-9-]{12,100}',plan['request_id']) or not c.number(plan['product_id']):return None
        if not (issued.tzinfo and expires.tzinfo and issued<=now<expires and expires-issued<=dt.timedelta(hours=1)):return None
        return plan
    except (ValueError,TypeError,KeyError):return None

def autopilot_mode(event, explicit, enabled, ledger, request=None, extension=None):
    if extension:return 'extend'
    if (event=='workflow_dispatch' and explicit=='canary') or request:return 'canary'
    if (event=='workflow_dispatch' and explicit=='full') or enabled:
        c.need(auto.canary_receipt(ledger),'AUTOPILOT_CANARY_NOT_VERIFIED')
        return 'full'
    return 'legacy'

def canary_slots(cfg,now,campaigns):
    return [s for s in due_slots(cfg,now,campaigns) if (not campaigns.get(now.date().isoformat()+'-'+str(s['hour']).zfill(2)) or replaceable(campaigns[now.date().isoformat()+'-'+str(s['hour']).zfill(2)]))][:1]

def main():
    c.need(os.getenv('GITHUB_ACTIONS')=='true' and os.getenv('GITHUB_REPOSITORY')==c.REPO and os.getenv('GITHUB_REF')=='refs/heads/main','CLOUD_ONLY')
    cfg=json.loads(CFG.read_text());validate(cfg)
    now=dt.datetime.now(ROME);day=now.date();event=os.getenv('GITHUB_EVENT_NAME')
    c.need(not any(os.getenv(k,'').lower()=='true' for k in ('OTHER_B2B','OTHER_TERRITORY')),'OTHER_PUBLISHER_ACTIVE')
    marker=read_marker()
    external=marker_slots(cfg,now,event,marker)
    recovery=recovery_slot(cfg,now,event)
    state_live=event=='schedule' or (event=='workflow_dispatch' and os.getenv('CASE247_DISPATCH_LIVE','false')=='true') or catchup_marker(now,event,marker)
    live=state_live or bool(external) or recovery is not None
    ledger,sha=old.read(LEDGER);campaigns=ledger.setdefault('campaigns',{})
    request=canary_request(marker,now,event);extension=extension_request(marker,now,event,ledger)
    if request and not extension and auto.canary_receipt(ledger,day) and ledger['autopilot_canary'].get('request_id')==request['request_id']:
        print('CANARY_ALREADY_VERIFIED');return
    mode=autopilot_mode(event,os.getenv('CASE247_AUTOPILOT_MODE','legacy'),os.getenv('CASE247_AUTOPILOT_LIVE','false')=='true',ledger,request,extension)
    if extension:request=extension
    strict=mode in ('canary','extend','full')
    if event=='push' and not request and not state_live and not external and recovery is None:
        print('NO_AUTHORIZED_PUSH_ACTION');return
    if mode=='extend':
        proof=ledger['autopilot_canary']; key=proof['campaign_key']; campaign=campaigns[key]
        if count(campaign.get('rows',{}))==5:print('AUTOPILOT_EXTENSION_ALREADY_VERIFIED');return
        c.need(request and key.startswith(day.isoformat()+'-') and proof.get('request_id')==request['canary_request_id'] and request['product_id']==campaign.get('source_product_id'),'EXTENSION_NOT_AUTHORIZED')
        extid=request['request_id']
        c.need(extid not in ledger.get('autopilot_requests',{}),'EXTENSION_ALREADY_ATTEMPTED_RECONCILE')
        c.need(all(r.get('stato')=='PRONTO' for id,r in campaign['rows'].items() if id!=c.FB),'EXTENSION_PREVIOUS_ATTEMPT_RECONCILE')
        selected=[s for s in cfg['slots'] if key.endswith('-'+str(s['hour']).zfill(2))]
        c.need(len(selected)==1,'EXTENSION_SLOT_MISSING');live=True;state_live=True
    elif mode=='canary':
        c.need(request or os.getenv('CASE247_DISPATCH_LIVE')=='true','CANARY_REQUIRES_EXPLICIT_LIVE')
        c.need(not request or request['request_id'] not in ledger.get('autopilot_requests',{}),'CANARY_REQUEST_ALREADY_ATTEMPTED')
        c.need(not any(v.get('autopilot_candidate') and v.get('rows',{}).get(c.FB,{}).get('stato') not in ('PRONTO',None) for k,v in campaigns.items() if k.startswith(day.isoformat()+'-')),'CANARY_PREVIOUS_ATTEMPT_REQUIRES_RECONCILIATION')
        c.need(not auto.canary_receipt(ledger,day),'CANARY_ALREADY_VERIFIED_TODAY')
        selected=canary_slots(cfg,now,campaigns)
        c.need(bool(selected),'NO_UNATTEMPTED_DUE_SLOT')
        live=True;state_live=True
    elif mode=='full' and event=='workflow_dispatch':
        c.need(os.getenv('CASE247_DISPATCH_LIVE')=='true','FULL_REQUIRES_EXPLICIT_LIVE')
        selected=due_slots(cfg,now,campaigns);live=True;state_live=True
        if not selected:return
    elif state_live:
        selected=due_slots(cfg,now,campaigns)
        if not selected:
            print('NO_DUE_PENDING_SLOTS');return
    elif external:
        selected=external
    elif recovery:
        selected=[recovery]
    else:
        selected=cfg['slots']
    def save():
        nonlocal sha
        ledger.update(checked_at_utc=dt.datetime.now(dt.timezone.utc).isoformat(),run_id=os.getenv('GITHUB_RUN_ID'))
        sha=old.write(LEDGER,ledger,sha)
    try:index(cfg,day)
    except c.Block as e:
        ledger['status']=str(e);save();print('BLOCKED',str(e));return
    if strict:
        registry=json.loads(VERIFIED.read_text());catalog=json.loads(CAT.read_text())
        geography=json.loads(Path('config/case247-geo-verified.json').read_text()).get('towns',{})
        towns=json.loads(Path('config/case247-territorio.json').read_text()).get('towns',[])
        c.need(bool(registry.get('items') or registry.get('agency_availability_confirmations')),'NO_AGENCY_VERIFIED_LISTINGS')
    destinations=[d for d in cfg['channels'] if mode!='canary' or d['id']==c.FB]
    tokens=c.system_page_tokens(os.getenv('CASE247_META_SYSTEM_USER_TOKEN'),{d['page_id'] for d in destinations})
    for d in destinations:c.identity(tokens[d['page_id']],d['page_id'],d['id'] if d['network']=='instagram' else None)
    ledger.update(status='PREFLIGHT_OK',graphics_revision=design.REV,catalog_status=catalog_state(day),verified_channels=len(destinations),live=live,trigger=event,recovery_slot=recovery['hour'] if recovery else None,external_slots=[s['hour'] for s in external],state_driven=state_live,selected_slots=[s['hour'] for s in selected])
    for slot in selected:
        key=day.isoformat()+'-'+str(slot['hour']).zfill(2)
        # Today's already verified pilot is the educational slot, not a ninth daily post.
        if day.isoformat()=='2026-12-12' and slot['hour']==10:
            previous,_=old.read(f.LEDGER)
            prior=previous.get('campaigns',{}).get(day.isoformat(),{}).get('rows',{})
            if count(prior)==5:
                campaigns[key]={'status':'PRIOR_PILOT_VERIFIED','rows':prior,'source_ledger':f.LEDGER}
                save();continue
        existing=campaigns.get(key)
        if existing and count(existing.get('rows',{}))==5:continue
        if existing and existing.get('autopilot_candidate') and not strict:
            print('AUTOPILOT_SLOT_AWAITS_ACTIVATION',key);continue
        revision='CASE247_AUTOPILOT_V1' if strict else design.REV
        if existing and existing.get('graphics_revision')!=revision and not replaceable(existing):
            existing['status']='LEGACY_ATTEMPT_REVIEW_REQUIRED';save();continue
        exclude={v.get('source_product_id') for k,v in campaigns.items() if k.startswith(day.isoformat()+'-') and k!=key and v.get('source_product_id')}
        preferred=(existing.get('source_product_id'),existing.get('source_image_url')) if existing else None
        try:
            if strict:
                photo_info,photo=auto.choose_verified(catalog,registry,towns,geography,dt.datetime.now(dt.timezone.utc),exclude,preferred,only_id=request['product_id'] if request else None)
                if existing and not replaceable(existing):c.need((photo_info['product_id'],photo_info['url'])==preferred,'FROZEN_SOURCE_CHANGED')
            else:photo_info,photo=design.choose_available_photo(slot['hour'],day,exclude,preferred,live)
        except c.Block as e:
            if str(e) not in ('OFFICIAL_CATALOG_UNAVAILABLE','OFFICIAL_FIRST_PHOTOS_INSUFFICIENT','NO_ACCESSIBLE_OFFICIAL_FIRST_PHOTO'):raise
            ledger['status']='OFFICIAL_SOURCE_BLOCKED'
            if mode=='canary':raise
            ledger.setdefault('blocked_slots',{})[key]=str(e);save()
            print('BLOCKED',key,str(e));continue
        ledger.get('blocked_slots',{}).pop(key,None)
        key,title,body,angle,plan=build(cfg,slot,day,photo_info)
        qa=None
        if strict:
            graphic,qa=auto.render_checked(title,body,cfg['graphics_cta'][str(slot['hour'])],photo,photo_info)
            c.need(auto.sha_ok(graphic,qa),'QA_SHA_MISMATCH')
            c.need(not any(v.get('qa_asset',{}).get('sha256')==qa['sha256'] for k,v in campaigns.items() if k!=key),'DUPLICATE_MEDIA_SHA256')
        else:graphic=render(title,body,angle,slot['label'],cfg['graphics_cta'][str(slot['hour'])],photo,photo_info)
        url=asset_url(key,graphic)
        if strict:
            plan=[bind_qa_asset(d,source_image_url=photo_info['url'],media_url=url,asset=qa) for d in plan]
        plan_storage=[dict(d,qa_asset={'status':qa['status'],'sha256':qa['sha256']}) for d in plan] if strict else plan
        existing=campaigns.get(key)
        if existing and existing.get('graphics_revision')==revision and not replaceable(existing):
            c.need(existing.get('plan')==plan_storage and existing.get('image_url')==url,'FROZEN_PLAN_CHANGED')
            campaign=existing
        else:
            c.need(not existing or replaceable(existing),'CANNOT_REPLACE_ATTEMPTED_QUEUE')
            campaign=campaigns[key]={'plan':plan_storage,'image_url':url,'status':'PREPARED','graphics_revision':revision,'photo_source':photo_info['origin'],'source_image_url':photo_info['url'],'source_image_position':1,'source_verification':photo_info.get('verification','LIVE_OFFICIAL_CATALOG'),'source_product_id':photo_info['product_id'],'source_product_title':photo_info['title'],'source_product_price':photo_info['price'],'superseded_image_url':existing.get('image_url') if existing else None,'rows':{d['id']:{'id':d['id'],'network':d['network'],'stato':'PRONTO','post_id':None} for d in plan}}
        if strict:
            if campaign.get('qa_asset'):
                c.need(campaign['qa_asset'].get('sha256')==qa['sha256'],'FROZEN_QA_CHANGED')
            campaign.update(autopilot_candidate=True,media_url=url,qa_asset=qa,source_image_url=photo_info['url'])
        rows=campaign['rows']
        delivered=delivery_url(url,graphic)
        campaign['media_verified']=bool(delivered)
        if delivered:campaign['delivery_url']=delivered
        if not live:
            campaign['status']='PREPARED' if delivered else 'WAITING_PUBLIC_MEDIA'
            save();continue
        if not delivered:
            campaign['status']='WAITING_PUBLIC_MEDIA';save();continue
        if mode=='extend':
            c.need(qa['sha256']==ledger['autopilot_canary']['sha256'],'EXTENSION_CONTENT_CHANGED')
            ledger.setdefault('autopilot_requests',{})[extid]={'status':'INTENT','campaign_key':key,'date':day.isoformat(),'run_id':os.getenv('GITHUB_RUN_ID'),'targets':[d['id'] for d in plan if d['id']!=c.FB]};save()
        for d in plan:
            if mode=='canary' and d['id']!=c.FB:continue
            if rows[d['id']]['stato']=='PUBBLICATO':continue
            if mode=='canary' and request:
                ledger.setdefault('autopilot_requests',{})[request['request_id']]={'status':'INTENT','campaign_key':key,'date':day.isoformat(),'run_id':os.getenv('GITHUB_RUN_ID'),'target':c.FB};save()
            if strict:
                c.need(auto.sha_ok(graphic,qa) and campaign['media_verified'],'UNCERTIFIED_MEDIA')
                rows[d['id']].update(media_sha256=qa['sha256'],content_id=d['content_id'])
            local=dt.datetime.now(ROME)
            c.need(local.date()==day and ((state_live and (local.hour,local.minute)>=(effective_hour(slot,local.date()),7)) or local.hour==effective_hour(slot,local.date()) or (recovery is not None and recovery_slot(cfg,local,event)==slot) or slot in marker_slots(cfg,local,event,marker)),'SLOT_EXPIRED')
            try:f.publish(d,rows[d['id']],tokens[d['page_id']],[delivered],save)
            except c.Limit:raise
            except c.Block as e:
                rows[d['id']]['errore']=str(e);save()
            time.sleep(5)
        campaign['status']='COMPLETATO' if count(rows)==5 else 'PARZIALE'
        if mode=='canary':
            central=rows[c.FB]
            c.need(central.get('stato')=='PUBBLICATO' and bool(central.get('post_id')) and bool(central.get('permalink')),'CANARY_REAL_RECEIPT_MISSING')
            ledger['autopilot_canary']={'status':'VERIFIED','date':day.isoformat(),'campaign_key':key,'run_id':os.getenv('GITHUB_RUN_ID'),'post_id':central['post_id'],'permalink':central['permalink'],'sha256':qa['sha256'],'trigger':event,'request_id':request['request_id'] if request else None}
            if request:ledger['autopilot_requests'][request['request_id']]['status']='VERIFIED'
            c.need(auto.canary_receipt(ledger,day),'CANARY_PROOF_INVALID')
            save();print('AUTOPILOT_CANARY_VERIFIED');return
        if mode=='extend':
            c.need(count(rows)==5,'EXTENSION_FIVE_RECEIPTS_MISSING')
            ledger['autopilot_requests'][extid]['status']='VERIFIED';ledger['autopilot_extension']={'status':'VERIFIED','campaign_key':key,'run_id':os.getenv('GITHUB_RUN_ID'),'sha256':qa['sha256'],'verified_channels':5,'date':day.isoformat()}
            ledger['verified_today']=sum(count(v.get('rows',{})) for k,v in campaigns.items() if k.startswith(day.isoformat()+'-'));ledger['status']='AUTOPILOT_FIVE_CHANNELS_VERIFIED';save();print('AUTOPILOT_FIVE_CHANNELS_VERIFIED');return
        save()
        if live and slot!=selected[-1]:
            time.sleep(45)
    c.need(mode not in ('canary','extend'),'AUTOPILOT_REAL_RECEIPT_MISSING')
    ledger['verified_today']=sum(count(v.get('rows',{})) for k,v in campaigns.items() if k.startswith(day.isoformat()+'-'))
    ledger['pending_due_slots']=[s['hour'] for s in due_slots(cfg,dt.datetime.now(ROME),campaigns)] if dt.datetime.now(ROME).date()==day else []
    ledger['status']='OFFICIAL_SOURCE_BLOCKED' if any(k.startswith(day.isoformat()+'-') for k in ledger.get('blocked_slots',{})) else (('LIVE_PARTIAL' if ledger['pending_due_slots'] else 'LIVE_CYCLE_DONE') if live else 'PREVIEWS_PREPARED')
    save();print('VERIFIED_TODAY',ledger['verified_today'])
if __name__=='__main__':
    try:main()
    except c.Block as exc:print('::error::'+str(exc));raise SystemExit(1)
