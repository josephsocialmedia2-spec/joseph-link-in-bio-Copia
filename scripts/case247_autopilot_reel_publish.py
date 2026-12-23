"""Official Meta Reel delivery, using the existing CASE247 repo/credentials.
One immutable daily queue, a durable intent before any provider mutation, and
readback of every published ID. No CRM integration or paid API calls.
"""
from __future__ import annotations
import datetime as dt, hashlib, json, os, re, sys, time, urllib.request, urllib.error
from pathlib import Path
from urllib.parse import quote,urlsplit
import case247_cloud as c
import case247_b2b_publish as old
import case247_autopilot_asset as a
import case247_autopilot_reel as gen
import case247_five_live as f

LEDGER='campagne/case247/auto-feed/reel-publish-ledger.json'
STATIC='campagne/case247/auto-feed/eight-slot-ledger.json'
TAG='case247-autopilot-reel-media'
API='https://api.github.com/repos/'+c.REPO
MAX_VIDEO=20*1024*1024

class AssetRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self,req,fp,code,msg,headers,newurl):
        u=urlsplit(newurl);c.need(u.scheme=='https' and u.hostname in ('github.com','release-assets.githubusercontent.com','objects.githubusercontent.com','github-releases.githubusercontent.com'),'UNTRUSTED_RELEASE_REDIRECT')
        return super().redirect_request(req,fp,code,msg,headers,newurl)

def valid_media_url(url):
    u=urlsplit(str(url));return u.scheme=='https' and u.netloc=='github.com' and u.path.startswith('/'+c.REPO+'/releases/download/'+TAG+'/') and not u.query and not u.fragment

def verified_bytes(url,digest,size):
    c.need(valid_media_url(url) and isinstance(size,int) and 1<=size<=MAX_VIDEO and re.fullmatch('[a-f0-9]{64}',digest) is not None,'REEL_DELIVERY_CONTRACT')
    try:
        with urllib.request.build_opener(AssetRedirect).open(urllib.request.Request(url,headers={'User-Agent':'CASE247/1.0'}),timeout=45) as response:
            raw=response.read(size+1)
    except (OSError,ValueError):raise c.Block('REEL_DELIVERY_UNAVAILABLE') from None
    c.need(len(raw)==size and hashlib.sha256(raw).hexdigest()==digest,'REEL_DELIVERY_HASH_MISMATCH');return raw

def release_assets():
    try:return old.call(API+'/releases/tags/'+TAG,token=old.GH,gh=True)
    except RuntimeError as err:
        if str(err)!='GitHub API HTTP 404':raise
        return old.call(API+'/releases','POST',{'tag_name':TAG,'target_commitish':'main','name':'CASE247 – media Reel destinati a Meta','body':'Asset video pubblici, generati con foto ufficiali La Sacra; ricevute nel registro CASE247.','draft':False,'prerelease':True,'make_latest':'false'},old.GH,True)

def public_asset(path,row,day):
    raw=Path(path).read_bytes();qa=row['qa_asset'];sha=qa['sha256'];size=len(raw)
    c.need(size<=MAX_VIDEO and hashlib.sha256(raw).hexdigest()==sha and qa.get('status')=='PASS','REEL_LOCAL_QA_MISMATCH')
    name=day+'-'+row['slot_local'].replace(':','')+'-'+sha+'.mp4';release=release_assets();rid=str(release.get('id',''))
    c.need(c.number(rid),'RELEASE_ID_INVALID')
    asset=next((x for x in release.get('assets',[]) if x.get('name')==name),None)
    if not asset:
        url='https://uploads.github.com/repos/'+c.REPO+'/releases/'+rid+'/assets?name='+quote(name,safe='')
        req=urllib.request.Request(url,data=raw,method='POST',headers={'Authorization':'Bearer '+old.GH,'Content-Type':'video/mp4','Accept':'application/vnd.github+json','User-Agent':'CASE247/1.0'})
        try:
            with urllib.request.build_opener(c.NoRedirect).open(req,timeout=60) as res:asset=json.load(res)
        except (OSError,ValueError):raise c.Block('RELEASE_UPLOAD_UNCERTAIN_NO_RETRY') from None
    url=asset.get('browser_download_url');c.need(asset.get('name')==name and asset.get('size')==size,'RELEASE_ASSET_NOT_CONFIRMED');verified_bytes(url,sha,size);return url

def verify_reel(token,dest,row):
    ig=dest['network']=='instagram';pid=row.get('post_id');c.need(bool(pid),'VIDEO_POST_ID_MISSING')
    if ig:
        result=c.graph(token,pid+'?fields=id,permalink,owner,media_type,media_product_type')
        c.need(result.get('media_type')=='VIDEO' and result.get('media_product_type')=='REELS','NOT_A_REEL')
    else:
        # Facebook start/finish returns video_id; ensure processing/publishing complete, then verify actual post identity.
        vid=row['video_id'];result=c.graph(token,vid+'?fields=id,status,permalink_url,from')
        phase=(result.get('status') or {}).get('publishing_phase') or {}
        c.need(phase.get('status')=='complete','FACEBOOK_VIDEO_NOT_PUBLISHED')
        c.need((result.get('from') or {}).get('id')==dest['id'] and result.get('id')==vid,'FACEBOOK_VIDEO_IDENTITY')
    c.verify(row,dest,token)
    row.update(format='reel',published_at=dt.datetime.now(dt.timezone.utc).isoformat())

def publish(dest,row,token,url,raw,caption,save):
    # Resume ONLY readback when a known provider ID exists; no resend.
    if row.get('post_id'):
        verify_reel(token,dest,row);save();return
    if row.get('stato')!='PRONTO':return
    c.need((dest['id'],dest['page_id'],dest['network']) in f.ALLOWED,'UNAUTHORIZED_REEL_DESTINATION')
    if c.remote_match(token,{**dest,'caption':caption}):row['stato']='REMOTE_MATCH_REQUIRES_REVIEW';save();return
    row.update(stato='INTENT',intent_run_id=os.getenv('GITHUB_RUN_ID'),intent_at=dt.datetime.now(dt.timezone.utc).isoformat());save()
    try:
        if dest['network']=='instagram':
            cid=c.graph(token,dest['id']+'/media',{'media_type':'REELS','video_url':url,'caption':caption,'share_to_feed':'true'}).get('id');c.need(c.number(cid),'REEL_CONTAINER_ID_MISSING');row['container']=cid;save()
            for _ in range(24):
                state=c.graph(token,cid+'?fields=status_code').get('status_code')
                if state=='FINISHED':break
                c.need(state not in ('ERROR','EXPIRED','PUBLISHED'),'REEL_CONTAINER_'+str(state));time.sleep(5)
            else:raise c.Block('REEL_CONTAINER_TIMEOUT')
            pid=c.graph(token,dest['id']+'/media_publish',{'creation_id':cid}).get('id');c.need(c.number(pid),'REEL_POST_ID_MISSING');row.update(post_id=pid,stato='DA_VERIFICARE');save()
        else:
            status=c.graph(token,dest['id']+'/video_reels',{'upload_phase':'start'});vid=status.get('video_id');upload=status.get('upload_url','');u=urlsplit(upload)
            c.need(c.number(vid) and u.scheme=='https' and u.netloc=='rupload.facebook.com' and u.path.rsplit('/',1)[-1]==vid and not u.query and not u.fragment,'FACEBOOK_REEL_UPLOAD_URL_INVALID')
            row['video_id']=vid;save();req=urllib.request.Request(upload,data=raw,method='POST',headers={'Authorization':'OAuth '+token,'offset':'0','file_size':str(len(raw))})
            try:
                with urllib.request.build_opener(c.NoRedirect).open(req,timeout=90) as res: uploaded=json.load(res)
            except (OSError,ValueError):raise c.Block('FACEBOOK_REEL_UPLOAD_UNCERTAIN') from None
            c.need(uploaded.get('success') is True,'FACEBOOK_VIDEO_UPLOAD_REJECTED')
            finished=c.graph(token,dest['id']+'/video_reels',{'upload_phase':'finish','video_id':vid,'video_state':'PUBLISHED','description':caption})
            c.need(finished.get('success') is True,'FACEBOOK_REEL_FINISH_REJECTED');pid=str(finished.get('post_id') or vid);c.need(re.fullmatch(r'[0-9]+(?:_[0-9]+)?',pid) is not None,'FACEBOOK_REEL_RECEIPT_INVALID')
            row.update(post_id=pid,stato='DA_VERIFICARE');save()
        for attempt in range(12):
            try:verify_reel(token,dest,row);save();return
            except c.Limit:raise
            except c.Block:
                if attempt==11:raise
                time.sleep(5)
    except c.Block as err:
        row.update(errore=str(err));row['stato']='DA_VERIFICARE' if row.get('post_id') else 'ESITO_INCERTO';save()
        if isinstance(err,c.Limit):raise

def count(queue):
    return sum(row.get('stato')=='PUBBLICATO' and bool(row.get('post_id') and row.get('permalink')) for row in queue.get('rows',{}).values())

def graphic_gate(ledger):
    ext=ledger.get('autopilot_extension') or {};cam=ledger.get('campaigns',{}).get(ext.get('campaign_key'),{});rows=cam.get('rows',{})
    return a.canary_receipt(ledger) and ext.get('status')=='VERIFIED' and set(rows)==set(a.CHANNELS) and count(cam)==5 and ext.get('sha256')==cam.get('qa_asset',{}).get('sha256')

def reel_receipt_gate(ledger):
    p=ledger.get('first_reel_verified') or {};q=ledger.get('days',{}).get(p.get('date'),{}).get('queue',{}).get(p.get('slot'),{});rows=q.get('rows',{})
    return (p.get('count')==5 and p.get('sha256')==q.get('sha256') and set(rows)==set(a.CHANNELS) and count(q)==5 and len({r.get('post_id') for r in rows.values()})==5 and len({r.get('permalink') for r in rows.values()})==5 and all(r.get('format')=='reel' for r in rows.values()))

def trigger_allowed(marker,event,now,ledger):
    if not isinstance(marker,dict) or set(marker.get('target_ids') or [])!=set(a.CHANNELS) or len(marker.get('target_ids') or [])!=5:return False
    if event=='schedule':return reel_receipt_gate(ledger) and marker.get('enable_after_verified') is True
    if event!='push' or not isinstance(marker,dict):return False
    try:
        issued=dt.datetime.fromisoformat(marker['issued_at']);expires=dt.datetime.fromisoformat(marker['expires_local']);return bool(marker['date']==now.date().isoformat() and issued.tzinfo and expires.tzinfo and issued<=now<expires and expires-issued<=dt.timedelta(hours=1) and marker.get('request_id') and not ledger.get('requests',{}).get(marker['request_id']))
    except (KeyError,TypeError,ValueError):return False

def main():
    c.need(os.getenv('GITHUB_ACTIONS')=='true' and os.getenv('GITHUB_REPOSITORY')==c.REPO and os.getenv('GITHUB_REF')=='refs/heads/main','CLOUD_ONLY')
    now=dt.datetime.now(c.ROME);day=now.date().isoformat();event=os.getenv('GITHUB_EVENT_NAME');marker=json.loads(Path('config/case247-trigger.json').read_text()).get('autopilot_reels',{});ledger,sha=old.read(LEDGER)
    if not trigger_allowed(marker,event,now,ledger):print('REEL_LIVE_NOT_AUTHORIZED');return
    static,_=old.read(STATIC);c.need(graphic_gate(static),'FIVE_CHANNEL_GRAPHIC_GATE_NOT_VERIFIED');c.need(not any(os.getenv(k,'').lower()=='true' for k in ('OTHER_B2B','OTHER_TERRITORY')),'CONCURRENT_PUBLISHER_ACTIVE')
    plan=json.loads(Path('config/case247-eight-slots.json').read_text());f.validate(plan);channels=plan['channels'];registry=json.loads(Path('catalogo-premium/immobili-verificati.json').read_text());catalog=json.loads(Path('immobili/catalogo.json').read_text());towns=json.loads(Path('config/case247-territorio.json').read_text())['towns'];geo=json.loads(Path('config/case247-geo-verified.json').read_text())['towns'];verified={str(x['id']):x for x in list(registry.get('items') or [])+list(registry.get('agency_availability_confirmations') or []) if isinstance(x,dict) and 'id' in x};by={str(p['id']):p for p in catalog['items']};products=gen.d.live_inventory();index={str(p['id']):p for p in products}
    stamp=dt.datetime.fromisoformat(catalog['last_success_at'].replace('Z','+00:00'));c.need(stamp.tzinfo is not None and dt.timedelta(minutes=-5)<=dt.datetime.now(dt.timezone.utc)-stamp<=dt.timedelta(hours=36),'CATALOG_NOT_FRESH')
    if event=='push':c.need(set(marker.get('approved_product_ids') or [])==set(verified) and len(verified)==3,'REEL_PILOT_INVENTORY_NOT_EXACT')
    out=Path(os.environ.get('RUNNER_TEMP','/tmp'))/'CASE247_AUTOPILOT_REELS';out.mkdir(parents=True,exist_ok=True)
    def save():
        nonlocal sha
        ledger.update(checked_at_utc=dt.datetime.now(dt.timezone.utc).isoformat(),run_id=os.getenv('GITHUB_RUN_ID'));sha=old.write(LEDGER,ledger,sha)
    tokens=c.system_page_tokens(os.getenv('CASE247_META_SYSTEM_USER_TOKEN'),{d['page_id'] for d in channels})
    for dest in channels:c.identity(tokens[dest['page_id']],dest['page_id'],dest['id'] if dest['network']=='instagram' else None)
    daily=ledger.setdefault('days',{}).get(day)
    if not daily:
        rows=gen.generate(Path.cwd(),Path.home()/'Downloads'/'CASE247_MUSICA',out,dt.datetime.now(dt.timezone.utc));c.need(len(rows)==3,'LESS_THAN_THREE_QA_VERIFIED_REELS')
        c.need(len({r['sha256'] for r in rows})==3 and len({r['product_id'] for r in rows})==3,'DUPLICATE_REEL')
        prior={q['sha256'] for dd in ledger['days'].values() for q in dd.get('queue',{}).values()};c.need(not prior.intersection(r['sha256'] for r in rows),'PREVIOUS_REEL_DUPLICATE')
        queue={}
        for row in rows:
            row['media_url']=public_asset(out/row['file'],row,day);row['rows']={d['id']:{'id':d['id'],'network':d['network'],'stato':'PRONTO','post_id':None,'sha256':row['sha256']} for d in channels};queue[row['slot_local']]=row
        daily=ledger['days'][day]={'queue':queue,'status':'READY_3_QA_MEDIA'};save()
    due=[(slot,q) for slot,q in sorted(daily['queue'].items()) if slot<=now.strftime('%H:%M') and count(q)<5]
    if not due:print('NO_REEL_DUE');return
    if event=='push':
        due=due[:1];ledger.setdefault('requests',{})[marker['request_id']]={'status':'INTENT','slot':due[0][0],'date':day};save()
    for slot,q in due:
        c.need(dt.datetime.now(c.ROME).date().isoformat()==day,'REEL_DAY_EXPIRED');pid=q['product_id'];prod=index.get(pid);ph=gen.d.first_photo(prod) if prod else None
        c.need(ph and pid in by and pid in verified and a.eligible(ph,prod,by[pid],verified[pid],dt.datetime.now(dt.timezone.utc),towns,geo) and ph['url']==q['source_image_url'],'REEL_AVAILABILITY_CHANGED')
        raw=verified_bytes(q['media_url'],q['sha256'],q['qa_asset']['size_bytes']);
        # Central first, then the other four only if the central real Reel is verified.
        for dest in sorted(channels,key=lambda d:0 if d['id']==c.FB else 1):
            row=q['rows'][dest['id']]
            if row['stato']=='PUBBLICATO':continue
            if dest['id']!=c.FB:c.need(q['rows'][c.FB]['stato']=='PUBBLICATO','REEL_CENTRAL_NOT_VERIFIED')
            caption=dest['locality']+' | '+q.get('editorial_angle','Reel')+' | '+q['title']+' — '+gen.d.display_price(ph['price'])+'\nScopri la proprietà e richiedi informazioni a Immobiliare La Sacra. Disponibilità e condizioni da confermare con l’agenzia. '+ph['origin']+'\nWhatsApp https://wa.me/393713708294\n#ImmobiliareLaSacra #ValleDiSusa #CaseInVendita'
            publish(dest,row,tokens[dest['page_id']],q['media_url'],raw,caption,save)
        if count(q)==5:
            q['state']='PUBBLICATO';ledger['first_reel_verified']={'date':day,'slot':slot,'sha256':q['sha256'],'run_id':os.getenv('GITHUB_RUN_ID'),'count':5}
            if event=='push':ledger['requests'][marker['request_id']]['status']='VERIFIED'
        else:q['state']='PARZIALE_RECONCILE';save();raise c.Block('REEL_FIVE_RECEIPTS_MISSING')
        daily['status']='REAL_RECEIPTS_'+str(sum(count(x) for x in daily['queue'].values()));save()

if __name__=='__main__':
    if '--check-trigger' in sys.argv:
        ledger,_=old.read(LEDGER);marker=json.loads(Path('config/case247-trigger.json').read_text()).get('autopilot_reels',{})
        allow=trigger_allowed(marker,os.getenv('GITHUB_EVENT_NAME'),dt.datetime.now(c.ROME),ledger)
        with open(os.environ['GITHUB_OUTPUT'],'a',encoding='utf-8') as fp:fp.write('authorized='+('true' if allow else 'false')+'\n')
        print('REEL_TRIGGER_AUTHORIZED' if allow else 'REEL_TRIGGER_BLOCKED');sys.exit(0)
    try:main()
    except (c.Block,RuntimeError,OSError,ValueError) as err:print('REEL_BLOCKED',str(err) if isinstance(err,c.Block) else type(err).__name__);sys.exit(1)
