"""CASE247 five-channel daily publisher. One current-day campaign, explicit target IDs.
No paid APIs. Legacy queues untouched. All Meta writes preceded by durable intent."""
import datetime as dt
import json, os, re, time
from pathlib import Path
from zoneinfo import ZoneInfo
from urllib.parse import urlsplit
import case247_cloud as c
import case247_b2b_publish as old

CFG=Path('config/case247-five-channels.json')
LEDGER='campagne/case247/auto-feed/five-channel-ledger.json'
ROOT=Path('campagne/case247/auto-feed')
ROME=ZoneInfo('Europe/Rome')
ALLOWED={(c.FB,c.FB,'facebook'),(c.IG,c.FB,'instagram'),
         ('1369886826218533','1369886826218533','facebook'),
         ('1382063551667161','1382063551667161','facebook'),
         ('1501277173066343','1501277173066343','facebook')}

def validate(cfg):
    keys=[(d['id'],d['page_id'],d['network']) for d in cfg['channels']]
    c.need(len(keys)==5 and set(keys)==ALLOWED,'TARGET_ALLOWLIST')
    c.need(cfg.get('enabled') is True and bool(cfg.get('approval')),'OWNER_APPROVAL_REQUIRED')

def can_write(cfg,now,event,manual=False):
    if cfg.get('enabled') is not True: return False
    if event=='push': return now.date().isoformat()==cfg['launch_date'] and os.getenv('INITIAL_LIVE')=='true'
    if event=='workflow_dispatch': return manual
    return event=='schedule' and now.hour in (10,11)

def attribution(photo):
    license=photo.get('license','')
    credit=photo.get('credit','')
    origin=photo.get('origin','')
    c.need(isinstance(license,str) and (license=='Unsplash License (commercial reuse)' or re.fullmatch(r'CC BY [234]\.0|CC0 1\.0|Public domain',license)), 'PHOTO_LICENSE_REVIEW')
    c.need(isinstance(credit,str) and bool(credit.strip()) and isinstance(origin,str) and urlsplit(origin).scheme=='https' and urlsplit(origin).hostname in ('unsplash.com','www.unsplash.com','commons.wikimedia.org'),'PHOTO_ORIGIN_REVIEW')
    return 'Foto: '+credit+'; licenza '+license+'; fonte '+origin

def source(cfg,day):
    if day==cfg['launch_date']:
        p=cfg['launch']
        return p['caption']+'\n\n'+attribution(p['photo']),[p['image']]
    path=ROOT/'queue'/(day+'.json')
    c.need(path.is_file(),'CURRENT_DAY_QUEUE_NOT_READY')
    q=json.loads(path.read_text(encoding='utf-8'))
    c.need(q.get('date')==day and q.get('brand')=='CASE IN PUBBLICITÀ 24/7' and q.get('state')=='QUEUED_NOT_PUBLISHED','QUEUE_NOT_CURRENT')
    c.need(not any(q.get(k) for k in ('external_post_id','external_post_ids','permalink','metricool_draft_id','metricool_uuid','metricool_status','scheduled_external_id')),'EXTERNAL_QUEUE_REVIEW')
    c.need(q.get('format') in ('post','carousel'),'QUEUE_FORMAT')
    names=['post.jpg'] if q['format']=='post' else [f'slide-{i:02d}.jpg' for i in range(1,6)]
    paths=[str(ROOT/'ready'/day/n) for n in names]
    c.need(q.get('files')==paths,'QUEUE_MEDIA_ORDER')
    caption=q.get('caption')
    c.need(isinstance(caption,str) and bool(caption.strip()),'QUEUE_CAPTION')
    # Drop unverified news reference; retain the editorial copy and sourced photo.
    caption=caption.split('\n\nSpunto di attualità')[0].split('\n\nFoto:')[0].strip()
    return caption+'\n\n'+attribution(q.get('source_photo',{})),paths

def make_plan(cfg,day):
    caption,paths=source(cfg,day)
    return [dict(d,content_id='CASE247-FIVE-'+day+'-'+d['id'],
                 caption=d['locality']+' | '+caption,paths=paths) for d in cfg['channels']]

def check_media(paths):
    urls=[]
    for p in paths:
        urls.append(old.verify_image({'media_jpeg':p}))
    return urls

def wait(token,cid):
    for _ in range(10):
        status=c.graph(token,cid+'?fields=status_code').get('status_code')
        if status=='FINISHED':return
        c.need(status not in ('ERROR','EXPIRED','PUBLISHED'),'CONTAINER_'+str(status))
        time.sleep(3)
    raise c.Block('CONTAINER_NOT_READY')

def publish(d,row,token,urls,save):
    # A previous known post can only be verified, never re-created.
    if row.get('post_id'):
        c.verify(row,d,token);save();return
    if row.get('stato') in ('INTENT','ESITO_INCERTO','ERRORE','REMOTE_MATCH_REQUIRES_REVIEW'):
        return
    if 'qa_asset' in d:
        from case247_autopilot_asset import verified_delivery
        qa=d['qa_asset']
        c.need(len(urls)==1 and row.get('media_sha256')==qa.get('sha256') and verified_delivery(urls[0],qa),'AUTOPILOT_DELIVERY_QA_FAILED')
    if c.remote_match(token,d):
        row['stato']='REMOTE_MATCH_REQUIRES_REVIEW';save();return
    row.update(stato='INTENT',intent_at=dt.datetime.now(dt.timezone.utc).isoformat(),intent_run_id=os.getenv('GITHUB_RUN_ID'));save()  # durable before any provider mutation; never expire ambiguous intent
    try:
        if d['network']=='facebook':
            if len(urls)==1:
                result=c.graph(token,d['id']+'/photos',{'url':urls[0],'caption':d['caption'],'published':'true'})
            else:
                attached=[]
                for url in urls:
                    child=c.graph(token,d['id']+'/photos',{'url':url,'published':'false'}).get('id')
                    c.need(c.number(child),'CHILD_ID_MISSING')
                    attached.append({'media_fbid':child})
                    row['attached_media']=attached.copy();save()
                result=c.graph(token,d['id']+'/feed',{'message':d['caption'],'attached_media':json.dumps(attached),'published':'true'})
            pid=result.get('post_id') or (result.get('id') if len(urls)>1 else None)
        else:
            if len(urls)==1:
                cid=c.graph(token,d['id']+'/media',{'image_url':urls[0],'caption':d['caption']}).get('id')
            else:
                children=[]
                for url in urls:
                    child=c.graph(token,d['id']+'/media',{'image_url':url,'is_carousel_item':'true'}).get('id')
                    c.need(c.number(child),'CHILD_ID_MISSING')
                    children.append(child);row['children']=children.copy();save();wait(token,child)
                cid=c.graph(token,d['id']+'/media',{'media_type':'CAROUSEL','children':','.join(children),'caption':d['caption']}).get('id')
            c.need(c.number(cid),'CONTAINER_ID_MISSING')
            row['container']=cid;save();wait(token,cid)
            pid=c.graph(token,d['id']+'/media_publish',{'creation_id':cid}).get('id')
        c.need(isinstance(pid,str) and bool(re.fullmatch(r'[0-9]+(?:_[0-9]+)?',pid)),'POST_ID_MISSING')
        row.update(post_id=pid,stato='DA_VERIFICARE');save()
    except c.Block as e:
        row.update(stato='ERRORE' if isinstance(e,c.Rejected) else 'ESITO_INCERTO',errore=str(e));save()
        if isinstance(e,c.Limit):raise
        return
    c.verify(row,d,token);save()

def main():
    c.need(os.getenv('GITHUB_ACTIONS')=='true' and os.getenv('GITHUB_REPOSITORY')==c.REPO and os.getenv('GITHUB_REF')=='refs/heads/main','CLOUD_ONLY')
    cfg=json.loads(CFG.read_text());validate(cfg)
    now=dt.datetime.now(ROME);day=now.date().isoformat();event=os.getenv('GITHUB_EVENT_NAME')
    if event=='schedule' and now.hour not in (10,11):return
    live=can_write(cfg,now,event,os.getenv('MANUAL_LIVE')=='true')
    c.need(not any(os.getenv(k,'').lower()=='true' for k in ('OTHER_B2B','OTHER_TERRITORY')),'OTHER_PUBLISHER_ACTIVE')
    ledger,sha=old.read(LEDGER)
    campaigns=ledger.setdefault('campaigns',{})
    def save():
        nonlocal sha
        ledger['checked_at_utc']=dt.datetime.now(dt.timezone.utc).isoformat()
        ledger['run_id']=os.getenv('GITHUB_RUN_ID')
        sha=old.write(LEDGER,ledger,sha)
    try:
        plan=make_plan(cfg,day)
    except c.Block as e:
        ledger['status']=str(e);save();print('BLOCKED',str(e));return
    existing=campaigns.get(day)
    if existing:
        c.need(existing['plan']==plan,'FROZEN_PLAN_CHANGED')
        campaign=existing
    else:
        campaign=campaigns[day]={'plan':plan,'rows':{d['id']:{'id':d['id'],'network':d['network'],'stato':'PRONTO','post_id':None} for d in plan}}
    rows=campaign['rows']
    ledger.update(status='PREFLIGHT',dry_run=not live)
    save()
    # Read-only verification of all five channels before any new posts.
    tokens=c.system_page_tokens(os.getenv('CASE247_META_SYSTEM_USER_TOKEN'),{d['page_id'] for d in plan})
    urls=check_media(plan[0]['paths'])
    for d in plan:
        c.identity(tokens[d['page_id']],d['page_id'],d['id'] if d['network']=='instagram' else None)
        rows[d['id']]['preflight']='VERIFIED'
    ledger['status']='PREFLIGHT_OK';save()
    if not live:return
    for d in plan:
        row=rows[d['id']]
        if row['stato']=='PUBBLICATO':continue
        # Do not backfill across midnight.
        c.need(dt.datetime.now(ROME).date().isoformat()==day,'DAY_EXPIRED')
        try:publish(d,row,tokens[d['page_id']],urls,save)
        except c.Limit:raise
        except c.Block as e:
            row['errore']=str(e);save()
        time.sleep(5)
    ledger['verified_count']=sum(row['stato']=='PUBBLICATO' and bool(row.get('post_id')) and bool(row.get('permalink')) for row in rows.values())
    ledger['status']='COMPLETATO' if ledger['verified_count']==5 else 'PARZIALE'
    save()
    print('VERIFIED',ledger['verified_count'],'/5')

if __name__=='__main__':
    try:main()
    except c.Block as e:
        print('::error::'+str(e));raise SystemExit(1)
