#!/usr/bin/env python3
"""CASE247 release operator for Windows 11 / Python 3.11+.
No external LLM, subscription, Meta token on PC, or commercial CRM writes.
Only the existing main, existing scheduler and its durable publication receipts.
"""
from __future__ import annotations
import argparse, base64, datetime as dt, hashlib, json, os, re, subprocess, sys, time
from pathlib import Path
from urllib.error import HTTPError, URLError
from urllib.parse import quote, urlsplit
from urllib.request import build_opener, HTTPRedirectHandler, Request
from zoneinfo import ZoneInfo
REPO='josephsocialmedia2-spec/joseph-link-in-bio-Copia'
API='https://api.github.com/repos/'+REPO
WORKFLOW='case247-eight-slots.yml'
LEDGER='campagne/case247/auto-feed/eight-slot-ledger.json'
REGISTRY='catalogo-premium/immobili-verificati.json'
REEL_LEDGER='campagne/case247/auto-feed/reel-publish-ledger.json'
IDS={'1402024242991896':'Facebook Centrale','1369886826218533':'Facebook Avigliana','1382063551667161':'Facebook Almese','1501277173066343':'Facebook Villar Dora','17841415827906266':'Instagram'}
CENTRAL='1402024242991896'
ROME=ZoneInfo('Europe/Rome')
ROOT=Path(__file__).resolve().parent
class Stop(RuntimeError):pass
class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self,*a):return None

def require(ok, message):
    if not ok:raise Stop(message)

def git(*args,cwd=None):
    r=subprocess.run(['git',*args],cwd=cwd,check=True,capture_output=True,text=True)
    return r.stdout.strip()

def github_token():
    token=os.environ.get('GH_TOKEN') or os.environ.get('GITHUB_TOKEN')
    if token:return token
    try:return subprocess.check_output(['gh','auth','token','--hostname','github.com'],text=True,stderr=subprocess.DEVNULL,timeout=10).strip()
    except (OSError,subprocess.SubprocessError):return ''

class GitHub:
    def __init__(self,token=''):self.token=token
    def call(self,path,method='GET',data=None,not_found=False):
        require(path.startswith('/') and not path.startswith('//') and '..' not in path,'Percorso GitHub non valido')
        if method!='GET':require(bool(self.token),'Accesso GitHub necessario: gh auth login (nessun token nel file)')
        headers={'Accept':'application/vnd.github+json','X-GitHub-Api-Version':'2022-11-28','User-Agent':'CASE247-Autopilot/1.0'}
        if self.token:headers['Authorization']='Bearer '+self.token
        if data is not None:headers['Content-Type']='application/json'
        req=Request(API+path,method=method,headers=headers,data=None if data is None else json.dumps(data).encode())
        try:
            with build_opener(NoRedirect).open(req,timeout=45) as r:
                raw=r.read(30*1024*1024+1);require(len(raw)<=30*1024*1024,'Risposta eccessiva');return json.loads(raw) if raw else {}
        except HTTPError as exc:
            if exc.code==404 and not_found:return None
            raise Stop(f'GitHub HTTP {exc.code}: operazione {method} non verificata') from None
        except (URLError,TimeoutError,ValueError):raise Stop(f'GitHub: risposta {method} non verificata; non ripetere una scrittura incerta') from None
    def file(self,path):
        obj=self.call('/contents/'+quote(path,safe='/')+'?ref=main');
        if obj.get('encoding')!='base64' or not obj.get('content'):
            require(re.fullmatch('[a-f0-9]{40}',str(obj.get('sha',''))),'Blob GitHub non identificato');obj=self.call('/git/blobs/'+obj['sha'])
        require(obj.get('encoding')=='base64','File GitHub non leggibile')
        return json.loads(base64.b64decode(obj['content']))
    def public_file(self,path):
        require(path in (LEDGER,REGISTRY,REEL_LEDGER),'File pubblico non autorizzato')
        url='https://raw.githubusercontent.com/'+REPO+'/main/'+path
        try:
            with build_opener(NoRedirect).open(Request(url,headers={'User-Agent':'CASE247-Autopilot/1.0'}),timeout=30) as r:
                raw=r.read(30*1024*1024+1);require(len(raw)<=30*1024*1024,'Risposta eccessiva');return json.loads(raw)
        except (HTTPError,URLError,TimeoutError,ValueError):raise Stop('File pubblico non verificabile: '+path) from None
    def variable(self,name):
        obj=self.call('/actions/variables/'+name,not_found=True);return (obj or {}).get('value','')
    def set_variable(self,name,value):
        require(name=='CASE247_AUTOPILOT_LIVE' and value=='true','Variabile non autorizzata')
        if self.variable(name)==value:return
        if self.call('/actions/variables/'+name,not_found=True) is None:self.call('/actions/variables','POST',{'name':name,'value':value})
        else:self.call('/actions/variables/'+name,'PATCH',{'name':name,'value':value})
        require(self.variable(name)==value,'Attivazione non riletta')

def receipts(ledger,day):
    results=[]; seen=set(); links=set()
    for key,camp in ledger.get('campaigns',{}).items():
        if not key.startswith(str(day)+'-'):continue
        for ident,row in camp.get('rows',{}).items():
            pid=str(row.get('post_id') or '');link=str(row.get('permalink') or '')
            host=urlsplit(link).hostname
            if ident in IDS and row.get('stato')=='PUBBLICATO' and not row.get('errore') and re.fullmatch(r'[0-9]+(?:_[0-9]+)?',pid) and urlsplit(link).scheme=='https' and host in ('www.facebook.com','facebook.com','www.instagram.com','instagram.com') and pid not in seen and link not in links:
                seen.add(pid);links.add(link);results.append({'slot':key,'channel':IDS[ident],'id':pid,'permalink':link})
    return results

def canary_proof(ledger):
    record=ledger.get('autopilot_canary')
    if not isinstance(record,dict) or record.get('status')!='VERIFIED':return None
    camp=ledger.get('campaigns',{}).get(record.get('campaign_key'),{});row=camp.get('rows',{}).get(CENTRAL,{})
    if (camp.get('autopilot_candidate') is True and row.get('stato')=='PUBBLICATO' and not row.get('errore') and
        row.get('post_id')==record.get('post_id') and row.get('permalink')==record.get('permalink') and row.get('intent_run_id')==record.get('run_id') and
        re.fullmatch(CENTRAL+r'_[0-9]+',str(record.get('post_id',''))) and urlsplit(str(row['permalink'])).hostname in ('facebook.com','www.facebook.com') and urlsplit(str(row['permalink'])).scheme=='https' and
        camp.get('qa_asset',{}).get('status')=='PASS' and camp.get('qa_asset',{}).get('sha256')==record.get('sha256') and re.fullmatch('[a-f0-9]{64}',str(record.get('sha256',''))) and re.fullmatch('[0-9]+',str(record.get('run_id','')))):
        return record
    return None

def current_verified(registry,now):
    result=[]
    for x in list(registry.get('items') or [])+list(registry.get('agency_availability_confirmations') or []):
        if not isinstance(x,dict):continue
        try:
            t=dt.datetime.fromisoformat(x['verified_at'].replace('Z','+00:00'))
            if t.tzinfo and dt.timedelta(minutes=-5)<=now-t<=dt.timedelta(hours=36) and x.get('verified_by_agency') is True and x.get('availability_status')=='AVAILABLE' and x.get('id') and x.get('town_id') and x.get('url') and float(x.get('price',0))>0:result.append(x)
        except (ValueError,TypeError,KeyError):continue
    return list({str(x['id']):x for x in result}.values())

def control(gh):
    now=dt.datetime.now(ROME);missing=[]
    def public(path):
        try:return gh.file(path)
        except Stop:return gh.public_file(path)
    def optional(path):
        try:return gh.call(path,not_found=True) or {}
        except Stop:missing.append(path);return {}
    ledger=public(LEDGER);registry=public(REGISTRY);workflow=optional('/actions/workflows/'+WORKFLOW);last_run=ledger.get('run_id');run=optional('/actions/runs/'+str(last_run)) if str(last_run).isdigit() else None
    branch=(optional('/git/ref/heads/main').get('object') or {}).get('sha')
    try:reels=public(REEL_LEDGER)
    except Stop:reels={};missing.append(REEL_LEDGER)
    queue=reels.get('days',{}).get(now.date().isoformat(),{}).get('queue',{})
    real_ids=set();ready=0;complete=0
    for q in queue.values():
        if q.get('qa_asset',{}).get('status')=='PASS' and q.get('qa_asset',{}).get('sha256')==q.get('sha256'):ready+=1
        valid=[x for id,x in q.get('rows',{}).items() if id in IDS and x.get('stato')=='PUBBLICATO' and x.get('format')=='reel' and x.get('post_id') and x.get('permalink')]
        real_ids.update(str(x['post_id']) for x in valid);complete+=len({x['post_id'] for x in valid})==5
    rows=receipts(ledger,now.date());proof=canary_proof(ledger)
    return {'checked_at':now.isoformat(),'branch':branch,'mode':'CONTROLLO','receipt_count':len(rows),'channels':{name:sum(r['channel']==name for r in rows) for name in IDS.values()},'receipts':rows,'ledger_last_run':last_run,'ledger_last_check':ledger.get('checked_at_utc'),'run_conclusion':(run or {}).get('conclusion'),'scheduler_state':workflow.get('state'),'strict_canary':proof,'verified_inventory_count':len(current_verified(registry,now)),'reels':{'rendered_qa':ready,'complete_five_channels':complete,'unique_receipts':len(real_ids),'last_run':reels.get('run_id'),'last_check':reels.get('checked_at_utc')},'unavailable_checks':missing,'note':'Ricevute del registro, non tutte verificate nella bacheca pubblica. Nessuna scrittura.'}

def install(repo_dir,patch_path,apply_push=False):
    repo_dir=Path(repo_dir).resolve(); patch_path=Path(patch_path).resolve()
    require(repo_dir.is_dir(),'Clone esistente richiesto (usa --repo)')
    origin=git('remote','get-url','origin',cwd=repo_dir)
    require(origin.rstrip('/').removesuffix('.git') in ('https://github.com/'+REPO,'git@github.com:'+REPO),'Repository non autorizzato')
    require(git('branch','--show-current',cwd=repo_dir)=='main','Branch main richiesto')
    require(not git('status','--porcelain',cwd=repo_dir),'Modifiche locali presenti: non sovrascrivo')
    git('fetch','origin','main',cwd=repo_dir); require(git('rev-parse','HEAD',cwd=repo_dir)==git('rev-parse','origin/main',cwd=repo_dir),'main non allineato: aggiorna senza forzare')
    require(patch_path.is_file(),'Patch non presente nel pacchetto')
    paths=[]
    for line in patch_path.read_text(encoding='utf-8').splitlines():
        if line.startswith('+++ b/'):paths.append(line[6:])
    require(paths and all(re.fullmatch(r'(?:scripts/(?:case247_[A-Za-z0-9_]+|test_case247_[A-Za-z0-9_]+)\.(?:py|cjs)|\.github/workflows/case247-[a-z-]+\.yml|gestione/menu-operativo/[A-Za-z0-9_.-]+|CASE247_AUTOPILOT\.py)',p) for p in paths),'Patch contiene file fuori perimetro')
    testcmd=[sys.executable,'-m','unittest','discover','-s','scripts','-p','test_case247_autopilot_asset.py','-v']
    reverse=subprocess.run(['git','apply','--reverse','--check',str(patch_path)],cwd=repo_dir,capture_output=True).returncode==0
    if reverse:
        subprocess.run(testcmd,cwd=repo_dir,check=True);return {'mode':'INSTALLAZIONE','status':'PATCH_GIA_PRESENTE','sha':git('rev-parse','HEAD',cwd=repo_dir)}
    git('apply','--check',str(patch_path),cwd=repo_dir);git('apply',str(patch_path),cwd=repo_dir)
    try:
        for pattern in ('test_case247_autopilot_asset.py','test_case247_eight_slots.py','test_case247_five_live.py','test_case247_territorial*.py'):
            subprocess.run([sys.executable,'-m','unittest','discover','-s','scripts','-p',pattern,'-v'],cwd=repo_dir,check=True)
    except (subprocess.CalledProcessError,OSError) as exc:raise Stop('Test falliti: patch locale conservata, nessun push') from exc
    if not apply_push:return {'mode':'INSTALLAZIONE','status':'PATCH_APPLICATA_TEST_SUPERATI','note':'Nessun commit o push; usa a parte --push solo su clone pulito con patch non applicata.'}
    # The patch itself is the verified, finite change set. Never stage untracked data or secrets.
    git('apply','--reverse','--check',str(patch_path),cwd=repo_dir)
    git('add','--',*paths,cwd=repo_dir);git('commit','-m','CASE247: integra asset QA, canary unico e controllo operativo',cwd=repo_dir);git('push','origin','HEAD:main',cwd=repo_dir)
    new=git('rev-parse','HEAD',cwd=repo_dir);git('fetch','origin','main',cwd=repo_dir);require(git('rev-parse','origin/main',cwd=repo_dir)==new,'Commit remoto non confermato')
    return {'mode':'INSTALLAZIONE','status':'PUSH_VERIFICATO','sha':new}

def run_canary(gh,state_path):
    now=dt.datetime.now(ROME); ledger=gh.file(LEDGER)
    require(not (canary_proof(ledger) and canary_proof(ledger).get('date')==now.date().isoformat()),'Canary odierno già verificato: nessun duplicato')
    require(bool(current_verified(gh.file(REGISTRY),now)),'Nessuna disponibilità immobiliare confermata nel registro corrente: canary non avviato')
    for other in ('CASE247_B2B_SCHEDULE','CASE247_TERRITORIAL_LIVE'):
        require(gh.variable(other).lower()!='true','Secondo publisher attivo: non avvio per evitare duplicazioni')
    workflow=gh.call('/actions/workflows/'+WORKFLOW);require(workflow.get('state')=='active','Workflow non attivo')
    if state_path.exists():
        old=json.loads(state_path.read_text(encoding='utf-8'))
        require(old.get('date')!=str(now.date()) or old.get('status') in ('VERIFIED','NO_DISPATCH'),'Dispatch odierno in attesa: verifica senza ripetere')
    prior={r['id'] for r in gh.call('/actions/workflows/'+WORKFLOW+'/runs?event=workflow_dispatch&per_page=20').get('workflow_runs',[])}
    # Persist a dispatch intent locally BEFORE API call. Never repeat on timeout.
    state={'status':'DISPATCH_INTENT','date':str(now.date()),'at':now.isoformat(),'previous_run_ids':sorted(prior)};state_path.write_text(json.dumps(state),encoding='utf-8')
    gh.call('/actions/workflows/'+WORKFLOW+'/dispatches','POST',{'ref':'main','inputs':{'live':'true','autopilot_mode':'canary'}})
    state['status']='DISPATCH_ACCEPTED';state_path.write_text(json.dumps(state),encoding='utf-8')
    for _ in range(60):
        proof=canary_proof(gh.file(LEDGER))
        if proof and proof.get('date')==str(now.date()) and int(proof['run_id']) not in prior:
            run=gh.call('/actions/runs/'+proof['run_id']);
            if run.get('conclusion')=='success' and run.get('event')=='workflow_dispatch':
                state.update(status='VERIFIED',proof=proof);state_path.write_text(json.dumps(state),encoding='utf-8');return state
        time.sleep(10)
    raise Stop('Ricevuta reale non verificata entro 10 minuti; conserva INTENT e non inviare di nuovo')

def activate(gh):
    ledger=gh.file(LEDGER);proof=canary_proof(ledger);require(proof,'Canary Meta reale mancante; non attivo')
    run=gh.call('/actions/runs/'+proof['run_id']);require(run.get('conclusion')=='success' and (run.get('event')=='workflow_dispatch' or (run.get('event')=='push' and proof.get('trigger')=='push' and ledger.get('autopilot_requests',{}).get(proof.get('request_id'),{}).get('status')=='VERIFIED')),'Run del canary non verificato')
    extension=ledger.get('autopilot_extension') or {};camp=ledger.get('campaigns',{}).get(extension.get('campaign_key'),{});rows=camp.get('rows',{});require(extension.get('status')=='VERIFIED' and extension.get('sha256')==proof.get('sha256') and extension.get('campaign_key')==proof.get('campaign_key') and set(rows)==set(IDS) and all(r.get('stato')=='PUBBLICATO' and r.get('post_id') and r.get('permalink') and not r.get('errore') for r in rows.values()) and len({r.get('post_id') for r in rows.values()})==5,'Estensione a cinque canali non certificata')
    require(len(current_verified(gh.file(REGISTRY),dt.datetime.now(ROME)))>=8,'Servono almeno 8 immobili distinti confermati per il ciclo completo; non interrompo il motore precedente')
    for other in ('CASE247_B2B_SCHEDULE','CASE247_TERRITORIAL_LIVE'):require(gh.variable(other).lower()!='true','Publisher concorrente attivo')
    cfg=gh.file('config/case247-eight-slots.json');require(len(cfg.get('channels',[]))==5 and {x['id'] for x in cfg['channels']}==set(IDS),'Whitelist non esatta')
    gh.set_variable('CASE247_AUTOPILOT_LIVE','true')
    return {'mode':'ATTIVAZIONE','status':'PROGRAMMAZIONE_GRAFICA_STRETTA_ABILITATA','canary':proof,'five_channels':list(IDS),'reels':'COLLAUDO_LIVE_SEPARATO_NON_VERIFICATO'}

def main(argv=None):
    p=argparse.ArgumentParser(description=__doc__);mode=p.add_mutually_exclusive_group(); mode.add_argument('--control',action='store_true');mode.add_argument('--install',action='store_true');mode.add_argument('--canary',action='store_true');mode.add_argument('--activate',action='store_true')
    p.add_argument('--repo');p.add_argument('--patch',default=str(ROOT/'CASE247_RELEASE.patch'));p.add_argument('--push',action='store_true');p.add_argument('--report',default='CASE247_REPORT.json');p.add_argument('--state',default='CASE247_CANARY_STATE.json');opts=p.parse_args(argv);report={}
    try:
        if opts.install:
            require(opts.repo,'Indica il clone esistente con --repo');report=install(opts.repo,opts.patch,opts.push)
        else:
            require(not opts.push,'--push è disponibile soltanto con --install');gh=GitHub(github_token())
            report=run_canary(gh,Path(opts.state)) if opts.canary else activate(gh) if opts.activate else control(gh)
        code=0
    except (Stop,subprocess.CalledProcessError,OSError,ValueError,KeyError) as exc:
        # Avoid dumping Git or HTTP exceptions that can include credentials.
        report={'status':'BLOCCATO','message':str(exc) if isinstance(exc,Stop) else type(exc).__name__,'checked_at':dt.datetime.now(ROME).isoformat()};code=2
    Path(opts.report).write_text(json.dumps(report,indent=2,ensure_ascii=False)+'\n',encoding='utf-8');print(json.dumps(report,indent=2,ensure_ascii=False));return code

if __name__=='__main__':raise SystemExit(main())
