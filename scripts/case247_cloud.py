"""One cloud cycle. All provider writes require a pushed intent and a full preflight."""
import datetime as dt
import json, os, re, subprocess, sys, time
import urllib.request as http, urllib.error as errors
from urllib.parse import urlencode, urlsplit
from pathlib import Path
from zoneinfo import ZoneInfo

REPO='josephsocialmedia2-spec/joseph-link-in-bio-Copia'
FB='1402024242991896'
IG='17841415827906266'
# Owner-supplied IDs for discovery only, not approval to publish.
TERRITORIAL_CONFIRMED_IDS={'1382063551667161':'Case in Vendita Almese','1369886826218533':'Case in Vendita Avigliana','1501277173066343':'Case in Vendita Villar Dora'}
STATE=Path('stato_avanzamento_case247.json')
CONFIG=Path('config/case247-cloud.json')
ROME=ZoneInfo('Europe/Rome')
SCOPES={'pages_show_list','pages_manage_posts','pages_read_engagement','instagram_basic','instagram_content_publish'}
ENV=os.environ
class Block(Exception): pass
class Rejected(Block): pass
class Limit(Block): pass

def need(ok,code):
    if not ok: raise Block(code)

def clock(cron,now):
    return not cron or cron==now.astimezone(ROME).replace(hour=21,minute=0).astimezone(dt.timezone.utc).strftime('0 %H * * *')

def git(*args):
    return subprocess.check_output(['git',*args],stderr=subprocess.PIPE,text=True).strip()

def save(s,action,row=None):
    s['verificate']=sum(p['stato']=='PUBBLICATO' and bool(p.get('post_id') and p.get('permalink')) for p in s['pagine'])
    event=dict(utc=dt.datetime.now(dt.timezone.utc).isoformat(),azione=action,ordine=row and row['ordine'],run=ENV['GITHUB_RUN_ID'])
    s['ultimo_passaggio']=action
    s['eventi'].append(event)
    tmp=STATE.with_suffix('.tmp')
    tmp.write_text(json.dumps(s,ensure_ascii=False,indent=2)+'\n',encoding='utf8')
    tmp.replace(STATE)
    git('add','--',str(STATE))
    git('-c','user.name=github-actions[bot]','-c','user.email=41898282+github-actions[bot]@users.noreply.github.com','commit','-m','CASE247 cloud checkpoint '+action,'--',str(STATE))
    for i in range(3):
        try:
            git('push','origin','HEAD:refs/heads/main')
            print(action,event['ordine'],s['verificate'],'/50',flush=True)
            return
        except subprocess.CalledProcessError:
            if i==2: raise
            git('fetch','origin','main')
            if git('rev-parse','HEAD')==git('rev-parse','FETCH_HEAD'): return
            # Do not combine a changed plan, code or ledger with an older validated run.
            changed=git('diff','--name-only','HEAD^','FETCH_HEAD','--',str(STATE),str(CONFIG),'scripts/case247_cloud.py','.github/workflows/case247_autopublish.yml')
            if changed: raise
            git('rebase','FETCH_HEAD')

class NoRedirect(http.HTTPRedirectHandler):
    def redirect_request(self,*a): return None

def graph(token,path,data=None):
    need(bool(token),'TOKEN_MISSING')
    req=http.Request('https://graph.facebook.com/v26.0/'+path,data=urlencode(data).encode() if data is not None else None,headers={'Authorization':'Bearer '+token})
    try:
        with http.build_opener(NoRedirect).open(req,timeout=30) as f: return json.load(f)
    except errors.HTTPError as e:
        try: detail=json.loads(e.read()).get('error',{})
        except Exception: detail={}
        code=detail.get('code')
        sub=detail.get('error_subcode')
        msg='HTTP_%d_META_%s_%s'%(e.code,code if type(code)==int else 0,sub if type(sub)==int else 0)
        if code==190:msg='TOKEN_EXPIRED_OR_INVALID_'+msg
        if e.code==429 or code in (4,17,32,613,80001): raise Limit(msg) from None
        if 400<=e.code<500 and e.code!=408 and code and not detail.get('is_transient'): raise Rejected(msg) from None
        raise Block(msg) from None
    except (OSError,ValueError):raise Block('NETWORK_OR_UNKNOWN_RESPONSE') from None

def system_page_tokens(system_token,wanted):
    """Derive tokens only for the explicit destination page IDs, in RAM.
    Meta /me/accounts returns assigned pages; never trust or follow next URLs.
    """
    wanted=set(wanted)
    if not wanted:
        return {}
    need(bool(system_token),'SYSTEM_USER_TOKEN_MISSING')
    need(all(number(pid) for pid in wanted),'INVALID_PAGE_ID')
    base='me/accounts?'+urlencode({'fields':'id,access_token','limit':100})
    found={}
    after=None
    seen=set()
    for _ in range(100):
        obj=checked_read(system_token,base+('&'+urlencode({'after':after}) if after else ''),'SYSTEM_USER_ACCOUNTS')
        items=obj.get('data')
        need(isinstance(items,list),'SYSTEM_USER_ACCOUNT_LIST_INVALID')
        for item in items:
            pid=item.get('id')
            token=item.get('access_token')
            if pid in wanted and isinstance(token,str) and token:
                found[pid]=token
        if wanted<=found.keys():
            return found
        paging=obj.get('paging') or {}
        if not paging.get('next'):
            break
        after=(paging.get('cursors') or {}).get('after')
        need(isinstance(after,str) and bool(after) and after not in seen,'SYSTEM_USER_ACCOUNT_LIST_INCOMPLETE')
        seen.add(after)
    raise Block('SYSTEM_USER_PAGE_ASSIGNMENT_OR_TOKEN_MISSING')

def checked_read(token,path,label):
    # Fixed labels only: never print request URLs, response bodies or tokens.
    print('META_READ '+label,flush=True)
    try:
        result=graph(token,path)
    except Block as exc:
        print('META_READ_FAILED '+label+' '+str(exc),flush=True)
        raise
    print('META_READ_OK '+label,flush=True)
    return result

def page_scopes(token):
    try:
        entries=checked_read(token,'me/permissions','PAGE_PERMISSIONS').get('data',[])
        return {x['permission'] for x in entries if x.get('status')=='granted'}
    except Rejected as exc:
        # Page tokens may reject the user-only permissions edge.
        # Meta's official debug_token endpoint is a read-only alternative.
        system=ENV.get('CASE247_META_SYSTEM_USER_TOKEN')
        if not system or str(exc)!='HTTP_400_META_100_0':
            raise
        debug=checked_read(system,'debug_token?'+urlencode({'input_token':token}),'PAGE_TOKEN_DEBUG').get('data',{})
        need(debug.get('is_valid') is True and str(debug.get('app_id'))=='1639756567549382','PAGE_TOKEN_DEBUG_INVALID_OR_APP_MISMATCH')
        scopes=debug.get('scopes')
        need(isinstance(scopes,list) and all(isinstance(x,str) for x in scopes),'PERMISSIONS_UNVERIFIED')
        return set(scopes)

def identity(token,fb,ig=None):
    me=checked_read(token,'me?fields=id,instagram_business_account','PAGE_IDENTITY')
    need(me.get('id')==fb,'PAGE_MISMATCH')
    scopes=page_scopes(token)
    need(SCOPES<=scopes,'PERMISSIONS_UNVERIFIED')
    print('META_SCOPE_CHECK_OK',flush=True)
    need(isinstance(checked_read(token,fb+'/published_posts?fields=id&limit=1','FB_HISTORY').get('data'),list),'FB_READ')
    if ig:
        need((me.get('instagram_business_account') or {}).get('id')==ig,'IG_LINK')
        need(checked_read(token,ig+'?fields=id','IG_IDENTITY').get('id')==ig,'IG_ID')
        need(isinstance(checked_read(token,ig+'/media?fields=id&limit=1','IG_HISTORY').get('data'),list),'IG_READ')
        quota=checked_read(token,ig+'/content_publishing_limit?fields=config,quota_usage','IG_QUOTA').get('data',[])
        need(quota and quota[0]['quota_usage']<quota[0]['config']['quota_total'],'IG_QUOTA')

def number(x):return isinstance(x,str) and re.fullmatch('[1-9][0-9]{1,30}',x)
def plan(s,c):
    ds=c['destinations']
    need(c['cycle']==s['cycle'] and len(ds)==50 and len(s['pagine'])==50,'NEED_50_DESTINATIONS')
    seen=set()
    for i,(p,d) in enumerate(zip(s['pagine'],ds),1):
        need(p['ordine']==d['ordine']==i and d['network'] in ('facebook','instagram'),'ORDER_OR_NETWORK')
        need(number(d['id']) and number(d['page_id']) and d['id'] not in seen,'DUPLICATE_OR_INVALID_ID')
        seen.add(d['id'])
        need((d['network']=='facebook')==(d['id']==d['page_id']),'INVALID_PARENT')
        need(d.get('approved') is True and d['content_id'] and d['caption'].strip(),'NOT_APPROVED')
        need(p['id'] in (None,d['id']) and p['contenuto'] in (None,d['content_id']),'TARGET_CHANGED')
        u=urlsplit(d['image_url'])
        need(u.scheme=='https' and u.netloc=='josephsocialmedia2-spec.github.io' and u.path.startswith('/joseph-link-in-bio-Copia/') and '..' not in u.path and not u.query and not u.fragment,'MEDIA_ORIGIN')
        need('/editorial-queue/' not in u.path,'LEGACY_EDITORIAL_QUEUE_BLOCKED')
        need(dt.datetime.fromisoformat(d['valid_until'])>dt.datetime.now(dt.timezone.utc) or p['stato']=='PUBBLICATO','APPROVAL_EXPIRED')
    return ds

def remote_match(token,d):
    """Inspect actual remote history; incomplete traversal fails closed.
    Never follow provider next URLs, which may contain access tokens.
    """
    ig=d['network']=='instagram'
    field='caption' if ig else 'message'
    edge='media' if ig else 'published_posts'
    base=d['id']+'/'+edge+'?'+urlencode({'fields':'id,'+field,'limit':100})
    normalize=lambda s:' '.join((s or '').split())
    expected=normalize(d['caption'])
    after=None
    seen=set()
    for _ in range(100):
        obj=graph(token,base+('&'+urlencode({'after':after}) if after else ''))
        items=obj.get('data')
        need(isinstance(items,list),'REMOTE_HISTORY_INVALID')
        if any(normalize(item.get(field))==expected for item in items):
            return True
        paging=obj.get('paging') or {}
        if not paging.get('next'):
            return False
        after=(paging.get('cursors') or {}).get('after')
        need(isinstance(after,str) and bool(after) and after not in seen,'REMOTE_HISTORY_INCOMPLETE')
        seen.add(after)
    raise Block('REMOTE_HISTORY_INCOMPLETE')

def retry_allowed(p,d):
    # A provider rejection may be permanent. Only an explicit fresh retry approval
    # after correction can re-arm a rejected write. Ambiguous writes never re-arm.
    if p.get('stato')!='ERRORE':
        return True
    approval=d.get('retry_approval')
    return isinstance(approval,str) and bool(approval.strip()) and approval!=p.get('last_retry_approval')

def media(url):
    try:
        with http.build_opener(NoRedirect).open(http.Request(url,method='HEAD'),timeout=20) as f:
            need(f.headers.get_content_type()=='image/jpeg' and 0<int(f.headers.get('Content-Length','0'))<=8*1024*1024,'MEDIA_INVALID')
    except (ValueError,OSError): raise Block('MEDIA_UNAVAILABLE') from None

def verify(p,d,t):
    ig=d['network']=='instagram'
    field='permalink' if ig else 'permalink_url'
    owner='owner' if ig else 'from'
    post=graph(t,p['post_id']+'?fields=id,'+field+','+owner)
    link=post.get(field,'')
    need(post.get('id')==p['post_id'] and (post.get(owner) or {}).get('id')==d['id'],'POST_IDENTITY_UNCONFIRMED')
    url=urlsplit(link)
    host='instagram.com' if ig else 'facebook.com'
    need(url.scheme=='https' and url.hostname in (host,'www.'+host) and url.path not in ('','/'),'PERMALINK_UNCONFIRMED')
    p.update(permalink=link,stato='PUBBLICATO',errore=None)

def send(s,p,d,t):
    if p.get('post_id'):
        verify(p,d,t)
        return
    need(p['stato'] not in ('INTENT','ESITO_INCERTO','REMOTE_MATCH_REQUIRES_REVIEW'),'RECONCILE_BEFORE_RETRY')
    need(s['dry_run'] is False and s['fase']==2,'DRY_RUN_LOCK')
    need(retry_allowed(p,d),'PERMANENT_REJECTION_REQUIRES_CORRECTION')
    if remote_match(t,d):
        p['stato']='REMOTE_MATCH_REQUIRES_REVIEW'
        save(s,'REMOTE_MATCH',p)
        raise Block('REMOTE_MATCH_REQUIRES_REVIEW')
    if p.get('stato')=='ERRORE':
        p['last_retry_approval']=d['retry_approval']
    need(dt.datetime.fromisoformat(d['valid_until'])>dt.datetime.now(dt.timezone.utc),'APPROVAL_EXPIRED')
    ig=d['network']=='instagram'
    if ig:
        if not p.get('container'):
            obj=graph(t,d['id']+'/media',{'image_url':d['image_url'],'caption':d['caption']})
            need(number(obj.get('id')),'CONTAINER_MISSING')
            p['container']=obj['id']
            save(s,'CONTAINER',p)
        for _ in range(8):
            status=graph(t,p['container']+'?fields=status_code').get('status_code')
            if status=='FINISHED':break
            if status in ('ERROR','EXPIRED'):
                p.pop('container')
                raise Block('CONTAINER_'+status)
            if status=='PUBLISHED':
                p['stato']='ESITO_INCERTO'
                raise Block('RECONCILE_BEFORE_RETRY')
            time.sleep(5)
        else:raise Block('CONTAINER_PENDING')
        path,data='/media_publish',{'creation_id':p['container']}
    else:
        path,data='/photos',{'caption':d['caption'],'url':d['image_url'],'published':'true'}
    p['stato']='INTENT'
    save(s,'INTENT',p)
    try:
        result=graph(t,d['id']+path,data)
        pid=result.get('id' if ig else 'post_id')
        need(isinstance(pid,str) and re.fullmatch('[0-9]+(_[0-9]+)?',pid),'POST_ID_MISSING')
    except Rejected:
        p['stato']='ERRORE'
        raise
    except Block:
        p['stato']='ESITO_INCERTO'
        raise
    p.update(post_id=pid,stato='DA_VERIFICARE')
    save(s,'POST_ID',p)
    verify(p,d,t)

def census_assigned(system_token):
    """Read-only CASE247 inventory; never persist access tokens or unrelated assets."""
    need(bool(system_token),'SYSTEM_USER_TOKEN_MISSING')
    base='me/accounts?'+urlencode({'fields':'id,name,access_token','limit':100})
    after=None
    cursors=set()
    pages={}
    for _ in range(100):
        obj=checked_read(system_token,base+('&'+urlencode({'after':after}) if after else ''),'CENSUS_ASSIGNED_PAGES')
        items=obj.get('data')
        need(isinstance(items,list),'CENSUS_RESPONSE_INVALID')
        for item in items:
            pid=item.get('id')
            if number(pid):
                pages[pid]=item
        paging=obj.get('paging') or {}
        if not paging.get('next'):
            break
        after=(paging.get('cursors') or {}).get('after')
        need(isinstance(after,str) and bool(after) and after not in cursors,'CENSUS_PAGINATION_INCOMPLETE')
        cursors.add(after)
    else:
        raise Block('CENSUS_PAGINATION_INCOMPLETE')
    result={'assigned_facebook_count':len(pages),'case247_candidates':[],
            'unrelated_or_unmatched_count':0,'verified_read_only_count':0,
            'required_destinations':50,'complete':True,
            'checked_at_utc':dt.datetime.now(dt.timezone.utc).isoformat()}
    for pid,item in sorted(pages.items(),key=lambda x:(x[0]!=FB,x[0])):
        name=item.get('name') or ''
        # A brand match is a candidate, not an approval to publish.
        normalized=' '.join(name.casefold().split()) if isinstance(name,str) else ''
        if pid!=FB and pid not in TERRITORIAL_CONFIRMED_IDS and not normalized.startswith('case in pubblicit'):
            result['unrelated_or_unmatched_count']+=1
            continue
        token=item.get('access_token')
        entry={'facebook_id':pid,'facebook_name':name if isinstance(name,str) else '',
               'instagram_id':None,'facebook_status':'UNVERIFIED','instagram_status':'NOT_DISCOVERED',
               'publication_approved':False}
        try:
            me=checked_read(token,'me?fields=id,instagram_business_account','CENSUS_PAGE_LINK')
            need(me.get('id')==pid,'CENSUS_PAGE_MISMATCH')
            ig=(me.get('instagram_business_account') or {}).get('id')
            if number(ig):
                entry['instagram_id']=ig
            identity(token,pid)
            entry['facebook_status']='VERIFIED_READ_ONLY'
            if entry['instagram_id']:
                identity(token,pid,entry['instagram_id'])
                entry['instagram_status']='VERIFIED_READ_ONLY'
        except Limit:
            result['complete']=False
            entry['error']='RATE_LIMIT'
            result['case247_candidates'].append(entry)
            break
        except Block as exc:
            entry['error']=str(exc)
        result['case247_candidates'].append(entry)
    verified={(network,pid) for row in result['case247_candidates']
              for network,pid,status in [('facebook',row['facebook_id'],row['facebook_status']),
                                         ('instagram',row['instagram_id'],row['instagram_status'])]
              if pid and status=='VERIFIED_READ_ONLY'}
    result['verified_read_only_count']=len(verified)
    result['missing_to_50']=max(0,50-len(verified))
    return result

def census_owned_case247(system_token,assigned):
    """Read-only portfolio ownership lookup. Store only CASE247 IDs and counts."""
    if not system_token:
        return {'status':'SYSTEM_TOKEN_MISSING','complete':False}
    result={'status':'OK','complete':False,'owned_count':0,
            'case247_owned':[],'unassigned_case247':[]}
    base='29413947171568227/owned_pages?'+urlencode({'fields':'id,name','limit':100})
    after=None
    cursors=set()
    pages={}
    try:
        for _ in range(100):
            obj=checked_read(system_token,base+('&'+urlencode({'after':after}) if after else ''),'PORTFOLIO_OWNED_PAGES')
            items=obj.get('data')
            need(isinstance(items,list),'PORTFOLIO_RESPONSE_INVALID')
            for item in items:
                pid=item.get('id')
                if number(pid):
                    pages[pid]=item.get('name')
            paging=obj.get('paging') or {}
            if not paging.get('next'):
                result['complete']=True
                break
            after=(paging.get('cursors') or {}).get('after')
            need(isinstance(after,str) and bool(after) and after not in cursors,'PORTFOLIO_PAGINATION_INCOMPLETE')
            cursors.add(after)
        need(result['complete'],'PORTFOLIO_PAGINATION_INCOMPLETE')
    except Limit as exc:
        result.update(status='RATE_LIMIT',error=str(exc),complete=False)
    except Block as exc:
        result.update(status='UNVERIFIED',error=str(exc),complete=False)
    result['owned_count']=len(pages)
    # Unrelated names/IDs are not retained; match alone never authorizes publishing.
    assigned_ids={row['facebook_id'] for row in assigned.get('case247_candidates',[])}
    for pid,name in sorted(pages.items()):
        normalized=re.sub(r'[^a-z0-9]','',name.casefold()) if isinstance(name,str) else ''
        if pid!=FB and pid not in TERRITORIAL_CONFIRMED_IDS and not normalized.startswith('caseinpubblicit'):
            continue
        result['case247_owned'].append(pid)
        if pid not in assigned_ids:
            result['unassigned_case247'].append(pid)
    return result

def run(s):
    s.update(dry_run=True,fase=1,stato='COLLAUDO',prossimo='Verifica token e piano',errore=None)
    save(s,'DRY_RUN')
    t=ENV.get('META_PAGE_ACCESS_TOKEN')
    try:
        identity(t,FB,IG)
    except Block as exc:
        system_token=ENV.get('CASE247_META_SYSTEM_USER_TOKEN')
        expired=str(exc).startswith('TOKEN_EXPIRED_OR_INVALID_')
        if not system_token or not (expired or str(exc)=='TOKEN_MISSING'):
            raise
        t=system_page_tokens(system_token,{FB})[FB]
        identity(t,FB,IG)
    save(s,'META_OK')
    config=json.loads(CONFIG.read_text())
    if len(config.get('destinations',[]))!=50:
        s['inventario_meta']=census_assigned(ENV.get('CASE247_META_SYSTEM_USER_TOKEN'))
        save(s,'META_INVENTORY')
        if s['inventario_meta']['complete']:
            s['inventario_portfolio']=census_owned_case247(ENV.get('CASE247_META_SYSTEM_USER_TOKEN'),s['inventario_meta'])
            save(s,'PORTFOLIO_INVENTORY')
        need(s['inventario_meta']['complete'],'INVENTORY_RATE_LIMIT')
    ds=plan(s,config)
    tokens=json.loads(ENV.get('CASE247_PAGE_TOKENS') or '{}')
    need(isinstance(tokens,dict),'PAGE_TOKEN_MAP_INVALID')
    tokens[FB]=t
    need(not any(ENV.get(k,'').lower()=='true' for k in ('OTHER_B2B','OTHER_TERRITORY')),'OTHER_PUBLISHER_ACTIVE')
    missing={d['page_id'] for p,d in zip(s['pagine'],ds) if p['stato']!='PUBBLICATO' and not tokens.get(d['page_id'])}
    if missing and ENV.get('CASE247_META_SYSTEM_USER_TOKEN'):
        tokens.update(system_page_tokens(ENV['CASE247_META_SYSTEM_USER_TOKEN'],missing))
    need(all(tokens.get(pid) for pid in missing),'PAGE_TOKENS_MISSING')
    bad=False
    for p,d in zip(s['pagine'],ds):
        if p['stato']=='PUBBLICATO':continue
        try:
            token=tokens.get(d['page_id'])
            identity(token,d['page_id'],d['id'] if d['network']=='instagram' else None)
            media(d['image_url'])
            if not p.get('post_id'):
                need(p['stato'] not in ('INTENT','ESITO_INCERTO','REMOTE_MATCH_REQUIRES_REVIEW'),'RECONCILE_BEFORE_RETRY')
                need(retry_allowed(p,d),'PERMANENT_REJECTION_REQUIRES_CORRECTION')
                if remote_match(token,d):
                    p['stato']='REMOTE_MATCH_REQUIRES_REVIEW'
                    raise Block('REMOTE_MATCH_REQUIRES_REVIEW')
            p.update(id=d['id'],contenuto=d['content_id'],errore=None)
            if p['stato']=='DA_IDENTIFICARE':p['stato']='PRONTO'
            save(s,'CHECK_OK',p)
        except Block as e:
            p['errore']=str(e)
            save(s,'CHECK_FAILED',p)
            if isinstance(e,Limit):raise
            bad=True
        time.sleep(2)
    need(not bad,'PREFLIGHT_FAILED')
    s.update(stato='COLLAUDO_OK',prossimo='Ciclo 1-50')
    save(s,'PREFLIGHT_OK')
    if ENV.get('REQUEST_LIVE')!='true' or ENV.get('GITHUB_EVENT_NAME') not in ('schedule','workflow_dispatch'):return
    s.update(dry_run=False,fase=2,stato='IN_CORSO')
    for p,d in zip(s['pagine'],ds):
        if p['stato']=='PUBBLICATO':continue
        if not p.get('post_id') and p['stato'] in ('INTENT','ESITO_INCERTO','REMOTE_MATCH_REQUIRES_REVIEW'):continue
        p['tentativi']+=1
        save(s,'ATTEMPT',p)
        try:
            send(s,p,d,tokens[d['page_id']])
            save(s,'VERIFIED',p)
        except Block as e:
            p['errore']=str(e)
            save(s,'FAILED',p)
            if isinstance(e,Limit):raise
        time.sleep(30)
    need(s['verificate']==50,'PARTIAL_RETRY_NEXT_CYCLE')
    s.update(stato='COMPLETATO',prossimo=None)

def main():
    if '--clock' in sys.argv:
        ok=clock(ENV.get('CRON'),dt.datetime.now(ROME))
        with open(ENV['GITHUB_OUTPUT'],'a') as f:print('run='+str(ok).lower(),file=f)
        return 0
    need(ENV.get('GITHUB_REPOSITORY')==REPO and ENV.get('GITHUB_REF')=='refs/heads/main' and ENV.get('GITHUB_ACTIONS')=='true','CLOUD_ONLY')
    s=json.loads(STATE.read_text())
    need(s['repository']==REPO and len(s['pagine'])==50,'STATE')
    if s['verificate']==50 and all(p['stato']=='PUBBLICATO' and p.get('post_id') and p.get('permalink') for p in s['pagine']):return 0
    rc=0
    try:run(s)
    except subprocess.CalledProcessError:
        print('CHECKPOINT_FAILED - review remote ledger before retry')
        return 1
    except Exception as e:
        msg=str(e) if isinstance(e,Block) else type(e).__name__
        print('::error::'+msg)
        s.update(stato='BLOCCATO' if s['fase']==1 else 'PARZIALE',errore=msg,prossimo='Riconciliare e riprovare solo le voci non verificate')
        rc=1
    s.update(dry_run=True,dry_run_richiesto=True)
    save(s,s['stato'])
    return rc
if __name__=='__main__':sys.exit(main())
