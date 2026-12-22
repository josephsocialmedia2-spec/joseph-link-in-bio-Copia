"""Read-only publisher receipt bridge, optionally append verified Reel proofs to the existing Sheet.
Never publishes or creates CRM contacts. Photo/carousel records are intentionally ignored.
"""
from __future__ import annotations
import datetime as dt, hashlib, json, os, re, sys
from pathlib import Path
from urllib.parse import urlparse
from zoneinfo import ZoneInfo
ZONES={'Avigliana','Almese','Condove','Alta Valle Susa'}
CHANNELS={'facebook':'Facebook','instagram':'Instagram','tiktok':'TikTok','linkedin':'LinkedIn','youtube':'YouTube','pinterest':'Pinterest','x':'X'}
HOSTS={'Facebook':{'facebook.com','www.facebook.com','m.facebook.com'},'Instagram':{'instagram.com','www.instagram.com'},'TikTok':{'tiktok.com','www.tiktok.com','vm.tiktok.com'},'LinkedIn':{'linkedin.com','www.linkedin.com'},'YouTube':{'youtube.com','www.youtube.com','youtu.be'},'Pinterest':{'pinterest.com','www.pinterest.com','pin.it'},'X':{'x.com','www.x.com','twitter.com','www.twitter.com'}}
HEADER=['event_id','tipo','timestamp','payload_json']

def receipt_events(publications, journal):
    """Only a typed, explicitly correlated and confirmed VIDEO/REEL receipt can count."""
    ids={e['id'] for e in journal}; reels={}; done=set(); used=set(); urls=set()
    for e in journal:
        d=e.get('data',{}); k=e.get('kind')
        if k=='REEL_CREATE' and d.get('zone') in ZONES: reels[d.get('reelId')]=d
        elif k=='REEL_DONE':done.add(d.get('reelId'))
        elif k=='SOCIAL_PUBLISHED':used.add((d.get('reelId'),d.get('network')));urls.add(d.get('url'))
    out=[]
    for r in publications:
        if r.get('format') not in ('reel','REEL') or r.get('status') not in ('PUBBLICATO','published_confirmed') or not r.get('post_id'):continue
        rid=r.get('reel_id'); zone=r.get('zone'); network=CHANNELS.get(str(r.get('network','')).lower()); url=r.get('permalink'); stamp=r.get('published_at')
        if rid not in reels or rid not in done or reels[rid]['zone']!=zone or not network or not url or not stamp:continue
        try:
            u=urlparse(url); when=dt.datetime.fromisoformat(stamp.replace('Z','+00:00')); day=when.astimezone(ZoneInfo('Europe/Rome')).date().isoformat()
            if when.tzinfo is None or day<reels[rid]['date'] or day>dt.datetime.now(ZoneInfo('Europe/Rome')).date().isoformat() or u.scheme!='https' or u.username or u.password or u.hostname not in HOSTS[network] or len(u.path)<4:continue
        except (ValueError,TypeError):continue
        key=(rid,network); eid='receipt-'+hashlib.sha256((network+'|'+str(r['post_id'])).encode()).hexdigest()[:40]
        if key in used or eid in ids or url in urls:continue
        out.append({'id':eid,'kind':'SOCIAL_PUBLISHED','at':when.isoformat(),'data':{'reelId':rid,'network':network,'date':day,'url':url,'postId':str(r['post_id'])}});used.add(key);ids.add(eid);urls.add(url)
    return out

def eight_slots_receipts(ledger):
    for campaign in ledger.get('campaigns',{}).values():
        # The existing eight-slot publisher is image-based. Do not infer a reel from a post.
        for row in campaign.get('rows',{}).values():
            yield {**row,'format':row.get('format',campaign.get('format')),'reel_id':row.get('reel_id',campaign.get('reel_id')),'zone':row.get('zone',campaign.get('zone')),'status':row.get('stato',row.get('status'))}

def social_engine_receipts(records):
    for record in records:
        for network,row in record.get('receipts',{}).items():
            yield {**row,'network':network,'format':row.get('format',record.get('format')),'reel_id':row.get('reel_id',record.get('reel_id')),'zone':row.get('zone',record.get('zone')),'status':row.get('status') or ('published_confirmed' if record.get('publisher')=='official_social_apis' else None)}

def merge_into_sheet(receipts, sheet_id, credentials):
    # No worksheet creation, no contacts, no CRM master edits. Explicitly provisioned service identity only.
    from google.oauth2.service_account import Credentials
    from google.auth.transport.requests import AuthorizedSession
    import urllib.parse
    auth=Credentials.from_service_account_info(credentials,scopes=['https://www.googleapis.com/auth/spreadsheets'])
    session=AuthorizedSession(auth);base='https://sheets.googleapis.com/v4/spreadsheets/'+sheet_id
    def request(method,path,**kwargs):
        res=session.request(method,base+path,timeout=30,**kwargs);res.raise_for_status();return res.json()
    meta=request('GET','?fields=sheets(properties(title))');tabs={x['properties']['title'] for x in meta['sheets']}
    if not {'Rubrica','Farming','Passaparola','CASE247_Operazioni'}<=tabs:raise RuntimeError('Original CRM or operational journal missing; no writes')
    path='/values/'+urllib.parse.quote('CASE247_Operazioni!A1:D',safe='');raw=request('GET',path).get('values',[])
    if not raw or raw[0]!=HEADER:raise RuntimeError('Invalid event ledger schema; no writes')
    journal=[{'id':r[0],'kind':r[1],'at':r[2],'data':json.loads(r[3])} for r in raw[1:] if r]
    candidates=receipt_events(receipts,journal)
    if not candidates:return 0
    # Verify using the same JS reducer as all 12 modules. Refuse invalid events deterministically.
    import subprocess
    script="const C=require('./gestione/menu-operativo/core.js');const fs=require('fs');const x=JSON.parse(fs.readFileSync(0,'utf8'));const result=C.reduce([...x.journal,...x.candidates]);process.stdout.write(JSON.stringify(x.candidates.filter(e=>!result.rejected.some(r=>r.id===e.id))));"
    accepted=json.loads(subprocess.run(['node','-e',script],input=json.dumps({'journal':journal,'candidates':candidates}),text=True,capture_output=True,check=True).stdout)
    if not accepted:return 0
    # Never blindly retry an ambiguous write. The next run reconciles stable receipt IDs.
    request('POST','/values/'+urllib.parse.quote('CASE247_Operazioni!A:D',safe='')+':append?valueInputOption=RAW&insertDataOption=INSERT_ROWS',json={'values':[[e['id'],e['kind'],e['at'],json.dumps(e['data'],ensure_ascii=False)] for e in accepted]})
    reread=request('GET',path).get('values',[]);confirmed={r[0] for r in reread[1:] if r}
    if not all(e['id'] in confirmed for e in accepted):raise RuntimeError('Receipt append not confirmed; reconcile before retry')
    return len(accepted)

def main():
    # Migration branch: no writes to the production CRM, even with valid credentials.
    configured=bool(os.getenv('CASE247_SHEETS_ID') and os.getenv('CASE247_SHEETS_SERVICE_ACCOUNT_JSON'))
    print(json.dumps({"publication_allowed":False,"status":"DRY_RUN",
                      "sheets_credentials_configured":configured,"sheets_writes":0}))
    return

def legacy_live_main():
    path=Path('campagne/case247/auto-feed/eight-slot-ledger.json');ledger=json.loads(path.read_text()) if path.exists() else {}
    releases=[]
    # Public publisher receipt records in GitHub releases; use official API and a scoped workflow token.
    if os.getenv('GITHUB_TOKEN'):
        import urllib.request
        from urllib.error import HTTPError
        repo='josephsocialmedia2-spec/joseph-link-in-bio-Copia'
        req=urllib.request.Request('https://api.github.com/repos/'+repo+'/releases?per_page=100',headers={'Authorization':'Bearer '+os.environ['GITHUB_TOKEN'],'Accept':'application/vnd.github+json'})
        with urllib.request.urlopen(req,timeout=30) as f:
            for release in json.load(f):
                if not release.get('tag_name','').startswith('joseph-staging-'):continue
                try:record=json.loads(release.get('body') or '{}')
                except ValueError:continue
                if isinstance(record,dict):releases.append(record)
    receipts=[*eight_slots_receipts(ledger),*social_engine_receipts(releases)]
    sid=os.getenv('CASE247_SHEETS_ID'); raw=os.getenv('CASE247_SHEETS_SERVICE_ACCOUNT_JSON')
    if not sid or not raw:print('NOT_CONFIGURED: no authorized Sheets service identity; zero writes');return
    if not re.fullmatch(r'[A-Za-z0-9_-]{20,}',sid):raise RuntimeError('Invalid configured CRM ID')
    print('CONFIRMED_REEL_RECEIPTS_APPENDED',merge_into_sheet(receipts,sid,json.loads(raw)))
if __name__=='__main__':
    try:main()
    except Exception as e:print('Receipt sync failed:',type(e).__name__,file=sys.stderr);raise SystemExit(1)
