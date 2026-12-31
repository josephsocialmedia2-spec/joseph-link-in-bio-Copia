"""Explicitly gated official Facebook Reel adapter. No auto-retry after ambiguous mutation.
Runs separately from CASE247, only against the designated private SOPHIA journal.
"""
from __future__ import annotations
import datetime as dt, json, os, re, time
from urllib.parse import urlsplit, quote
from pathlib import Path
from ztd_sophia_engine import ROME, Sheets, plan, FB_PAGES
from ztd_sophia_media import probe

JOURNAL="'MOTORE SOPHIA INVII'!A1:G5000"
AUTHORIZATION="'MOTORE SOPHIA QA'!A1:J300"
JHEAD=['CHIAVE','HASH VIDEO','STATO','ID PROVIDER','PERMALINK','ORA UTC','NOTE']
AHEAD=['CHIAVE JOB','HASH MP4','FONTE RICONTROLLATA','LABIALE E VOCE','DIRITTI COMMERCIALI','APPROVAZIONE TITOLARE','PAGINA ID','FILE ID PRIVATO','RICONCILIAZIONE NATIVA','DATA ORA APPROVATA ROMA']
# Canonical Graph identities, verified with the already assigned system user:
# inventory + token identity + ownership of each existing native post.
VERIFIED_PAGES={'case in vendita avigliana':'1369886826218533','case in vendita almese':'1382063551667161','case in vendita villar dora':'1501277173066343','caseinpubblicita':'1402024242991896'}
CONTENT_TASKS={'CREATE_CONTENT','MANAGE','PROFILE_PLUS_FULL_CONTROL','PROFILE_PLUS_CREATE_CONTENT'}

def page_registry(extra=None):
    # Additional identities enter via separately verified, private configuration only.
    extra=extra or {}
    allowed={p.casefold() for p in FB_PAGES}-set(VERIFIED_PAGES)
    if not isinstance(extra,dict) or not set(extra)<=allowed:raise ValueError('invalid additional page names')
    combined={**VERIFIED_PAGES,**extra}
    if not all(isinstance(v,str) and re.fullmatch(r'[0-9]{8,25}',v) for v in combined.values()) or len(set(combined.values()))!=len(combined):raise ValueError('invalid or duplicate canonical page ID')
    return combined

def verified_destination(row,auth,pages=None):
    pages=page_registry() if pages is None else pages
    return pages.get(str(row[5]).strip().casefold())==auth[6] and auth[6] in pages.values()

def assigned_page_token(provider,page,pages=None):
    """Read only the assigned, explicitly allowlisted page's token; never print it."""
    if page not in (page_registry() if pages is None else pages).values():raise ValueError('destination not verified')
    params={'fields':'id,access_token,tasks','limit':100};seen=set()
    for _ in range(20):
        response=provider.graph('GET','me/accounts',params)
        items=response.get('data')
        if not isinstance(items,list):raise ValueError('invalid account inventory')
        for item in items:
            if str(item.get('id'))==page:
                token=item.get('access_token')
                if not isinstance(token,str) or not token or not CONTENT_TASKS.intersection(item.get('tasks') or []):raise ValueError('page content authorization missing')
                return token
        paging=response.get('paging') or {}
        if not paging.get('next'):break
        after=(paging.get('cursors') or {}).get('after')
        if not isinstance(after,str) or not after or after in seen:raise ValueError('incomplete account inventory')
        seen.add(after);params['after']=after
    raise ValueError('verified page not assigned')

def check_job(row,auth,quality,now,pages=None):
    if len(auth)!=10 or auth[0]!=row[0] or row[4]!='FACEBOOK' or row[7]!='ATTESA_API_VIDEO_ID_VERIFICATA':raise ValueError('ineligible dispatch')
    if not re.fullmatch('[a-f0-9]{64}',auth[1]) or auth[1]!=quality['sha256'] or quality['technical_qa']!='PASS':raise ValueError('hash/technical QA mismatch')
    if auth[2:6]!=['SI','SI','SI','SI'] or auth[8]!='NESSUN INVIO ESISTENTE':raise ValueError('human QA, rights, approval or prior publication gate')
    if not verified_destination(row,auth,pages) or not re.fullmatch('[A-Za-z0-9_-]{20,}',auth[7]):raise ValueError('invalid or unverified destination / file ID')
    when=dt.datetime.strptime(auth[9],'%d/%m/%Y %H:%M').replace(tzinfo=ROME)
    if when.strftime('%H:%M') not in ('08:30','13:30','18:30') or when.weekday()==6 or not (when<=now<when+dt.timedelta(minutes=35)):raise ValueError('slot outside permitted window')
    if when.strftime('%d/%m/%Y %H:%M')!=row[6]:raise ValueError('approval schedule mismatch')
    if '/file/d/'+auth[7]+'/' not in row[13]:raise ValueError('approved and staged file differ')

def dispatch(row,auth,media,now,journal,provider,pages=None):
    q=probe(media);check_job(row,auth,q,now,pages)
    key=row[0];digest=q['sha256']
    if journal.exists(key):return 'ALREADY_INTENDED_NO_RETRY'
    provider.identity(auth[6]);provider.verify_absent(auth[6],row[11])
    journal.append(key,digest,'INTENT','','','Before provider mutation')
    # Any exception from this point stays blocked, even across workflow retries.
    vid,link=provider.publish(auth[6],row[11],Path(media).read_bytes(),lambda id:journal.append(key,digest,'PROVIDER_ID',id,'','Reconcile only'))
    if not re.fullmatch('[0-9]+(?:_[0-9]+)?',vid) or not valid_fb_url(link):raise ValueError('unverified receipt')
    journal.append(key,digest,'PUBBLICATO_VERIFICATO',vid,link,'Native readback confirmed');return 'PUBBLICATO_VERIFICATO'

def valid_fb_url(url):
    u=urlsplit(str(url));return u.scheme=='https' and u.hostname in ('facebook.com','www.facebook.com','m.facebook.com') and not u.username and not u.password and len(u.path)>2

class PrivateJournal:
    def __init__(self,sheets):self.sheets=sheets
    def entries(self):
        rows=self.sheets.req('GET','/values/'+quote(JOURNAL,safe='')).get('values',[])
        if not rows or rows[0]!=JHEAD:raise ValueError('journal not provisioned')
        return rows[1:]
    def exists(self,key):return any(r and r[0]==key for r in self.entries())
    def append(self,key,digest,state,id,url,note):
        row=[key,digest,state,id,url,dt.datetime.now(dt.timezone.utc).isoformat(),note]
        self.sheets.req('POST','/values/'+quote(JOURNAL,safe='')+':append?valueInputOption=RAW&insertDataOption=INSERT_ROWS',json={'values':[row]})
        if row not in self.entries():raise RuntimeError('journal append not confirmed')

class Facebook:
    def __init__(self,version,token):
        if not re.fullmatch(r'v\d{2}\.0',version) or not token:raise ValueError('official Meta version / token required')
        import requests
        self.session=requests.Session();self.version=version;self.token=token
    def graph(self,method,edge,fields=None):
        if not re.fullmatch(r'(?:me|[0-9]+)(?:/[a-z_]+)?',edge):raise ValueError('invalid Graph edge')
        kw={'params' if method=='GET' else 'data':fields or {}}
        r=self.session.request(method,'https://graph.facebook.com/'+self.version+'/'+edge,headers={'Authorization':'Bearer '+self.token},timeout=40,allow_redirects=False,**kw)
        if r.status_code!=200:raise RuntimeError('Meta rejected operation HTTP '+str(r.status_code))
        d=r.json()
        if 'error' in d:raise RuntimeError('Meta returned error')
        return d
    def identity(self,page):
        if str(self.graph('GET','me',{'fields':'id,name'}).get('id'))!=page:raise ValueError('OAuth page identity mismatch')
    def verify_absent(self,page,caption):
        # Reconcile the official videos, native schedule and Reel list separately.
        # Compare the episode question independent of territory caption variations.
        line=caption.splitlines()[0]
        question=line.split(' | ',1)[-1].strip().casefold()
        if not question:raise ValueError('missing episode question')
        for edge,field in (('videos','description'),('scheduled_posts','message'),('video_reels','description')):
            data=self.graph('GET',page+'/'+edge,{'fields':'id,'+field,'limit':100})
            items=data.get('data')
            if not isinstance(items,list) or (data.get('paging') or {}).get('next'):raise ValueError('remote list not fully reconciled')
            if any(question in str(x.get(field,'')).casefold() for x in items):raise ValueError('matching native publication')
    def publish(self,page,caption,raw,save_id):
        start=self.graph('POST',page+'/video_reels',{'upload_phase':'start'});vid=str(start.get('video_id',''));u=urlsplit(str(start.get('upload_url','')))
        if not vid.isdigit() or u.scheme!='https' or u.netloc!='rupload.facebook.com' or u.path.rsplit('/',1)[-1]!=vid or u.query or u.fragment:raise ValueError('invalid Meta upload instruction')
        save_id(vid)
        r=self.session.post(start['upload_url'],data=raw,headers={'Authorization':'OAuth '+self.token,'offset':'0','file_size':str(len(raw))},timeout=90,allow_redirects=False)
        if r.status_code!=200 or r.json().get('success') is not True:raise RuntimeError('video upload not confirmed')
        result=self.graph('POST',page+'/video_reels',{'upload_phase':'finish','video_id':vid,'video_state':'PUBLISHED','description':caption,'is_ai_generated':'true'})
        if result.get('success') is not True:raise RuntimeError('publication confirmation not returned')
        for _ in range(12):
            check=self.graph('GET',vid,{'fields':'id,status,permalink_url,from'})
            if str(check.get('id'))==vid and str((check.get('from') or {}).get('id'))==page and (check.get('status') or {}).get('publishing_phase',{}).get('status')=='complete' and valid_fb_url(check.get('permalink_url')):return vid,check['permalink_url']
            time.sleep(5)
        raise RuntimeError('native readback not complete; never resend')

def has_verified_canary(entries):
    return any(len(r)>=5 and r[2]=='PUBBLICATO_VERIFICATO' and bool(re.fullmatch(r'[0-9]+(?:_[0-9]+)?',str(r[3]))) and valid_fb_url(r[4]) and '|FACEBOOK|' in r[0] for r in entries)

def run_live():
    # Keep the existing feature flag off until private access and a reconciled media pilot.
    if os.getenv('ZTD_SOPHIA_LIVE_FB')!='true':print('LIVE_FB_DISABLED');return
    if os.getenv('GITHUB_ACTIONS')!='true' or os.getenv('GITHUB_REF')!='refs/heads/main' or os.getenv('GITHUB_REPOSITORY')!='josephsocialmedia2-spec/joseph-link-in-bio-Copia':raise ValueError('only the authorized main workflow')
    from google.oauth2.service_account import Credentials
    from google.auth.transport.requests import AuthorizedSession
    import tempfile
    sid=os.environ['ZTD_SOPHIA_SHEET_ID'];creds=json.loads(os.environ['ZTD_SOPHIA_SERVICE_ACCOUNT_JSON']);tokens=json.loads(os.getenv('ZTD_SOPHIA_FB_PAGE_TOKENS_JSON') or '{}');system=os.getenv('CASE247_META_SYSTEM_USER_TOKEN');version=os.getenv('ZTD_SOPHIA_META_VERSION') or 'v26.0';s=Sheets(sid,creds);now=dt.datetime.now(ROME)
    pages=page_registry(json.loads(os.getenv('ZTD_SOPHIA_ADDITIONAL_PAGE_IDS_JSON') or '{}'))
    snapshot=s.read();q=plan(snapshot,now);raw=snapshot['qa']
    if not raw or raw[0]!=AHEAD:raise ValueError('private approval register missing')
    authorization={}
    for x in raw[1:]:
        if not x or not x[0]:continue
        if x[0] in authorization:raise ValueError('duplicate private approval')
        authorization[x[0]]=x
    journal=PrivateJournal(s);drive=AuthorizedSession(Credentials.from_service_account_info(creds,scopes=['https://www.googleapis.com/auth/drive.readonly']));count=0;blocked=0
    # Until a real receipt exists, at most ONE upload may be attempted per invocation.
    # After the first verified canary, each independently authorized page may send
    # its single due episode. A page failure cannot trigger a duplicate or block others.
    pilot=not has_verified_canary(journal.entries());attempted=set()
    for row in q['queue']:
        a=authorization.get(row[0])
        if row[4]!='FACEBOOK' or row[7]!='ATTESA_API_VIDEO_ID_VERIFICATA' or not a or len(a)!=10 or a[2:6]!=['SI']*4 or a[8]!='NESSUN INVIO ESISTENTE':continue
        when=dt.datetime.strptime(a[9],'%d/%m/%Y %H:%M').replace(tzinfo=ROME)
        if not when<=now<when+dt.timedelta(minutes=35):continue
        if not verified_destination(row,a,pages) or not re.fullmatch('[A-Za-z0-9_-]{20,}',a[7]) or journal.exists(row[0]):continue
        page=a[6]
        if page in attempted:continue
        attempted.add(page)
        try:
            token=tokens.get(page)
            if not token:
                if not system:raise ValueError('missing token')
                token=assigned_page_token(Facebook(version,system),page,pages)
            with tempfile.TemporaryDirectory() as tmp:
                path=Path(tmp)/'approved.mp4';resp=drive.get('https://www.googleapis.com/drive/v3/files/'+a[7]+'?alt=media',timeout=90,stream=True);resp.raise_for_status();size=0
                with path.open('wb') as f:
                    for block in resp.iter_content(65536):
                        size+=len(block)
                        if size>30*1024*1024:raise ValueError('approved asset too large')
                        f.write(block)
                result=dispatch(row,a,path,dt.datetime.now(ROME),journal,Facebook(version,token),pages)
                if result=='PUBBLICATO_VERIFICATO':count+=1
        except Exception as exc:
            blocked+=1
            print('FB_PAGE_BLOCKED',type(exc).__name__)
        if pilot:break
    print('FB_CONFIRMED_COUNT',count,'FB_BLOCKED_COUNT',blocked)
    if blocked:raise RuntimeError('one or more eligible page operations blocked; reconcile journal before retry')
if __name__=='__main__':
    try:run_live()
    except Exception as e:print('DISPATCH_BLOCKED:',type(e).__name__);raise SystemExit(1)
