"""REGIA SOPHIA: private Sheets queue, content gates and immutable dispatch decisions.
No external publishing or billable generation by default. Existing native schedules are authoritative.
"""
from __future__ import annotations
import argparse, datetime as dt, hashlib, json, os, re, sys
from collections import Counter
from pathlib import Path
from urllib.parse import quote, urlsplit
from zoneinfo import ZoneInfo
ROME=ZoneInfo('Europe/Rome')
START=dt.date(2026,12,30)
TIMES=('08:30','13:30','18:30')
EID=re.compile(r'LEG-[1-6]-[1-6]$')
APPROVED='APPROVATO DAL TITOLARE'
CHANNELS=(('FACEBOOK',None),('INSTAGRAM','@caseinvenditavalledisusa'),('TIKTOK','@caseinvenditavalledisusa'),('YOUTUBE SHORTS','@joseph_real_estate'),('YOUTUBE SHORTS','@joseph-malafronte'),('LINKEDIN','Joseph Malafronte'))
# Stable legacy destination names remain the receipt keys even when pages are renamed.
# The proposed territorial label is editorial only, never an identity proof.
FB_LABELS={
 'Case in vendita Avigliana':'Rivoli e Avigliana',
 'Case in vendita Almese':'Almese e Valmessa',
 'Case in vendita Villar Dora':'Villar Dora e Sacra',
 'Case in Vendita Caprie':'Caprie e Media Valle di Susa',
 'Case in Vendita Rubiana':'Rubiana e Val della Torre',
 'CASEINPUBBLICITA':'Susa e Alta Valle',
}
FB_PAGES=tuple(FB_LABELS)
NETWORK_DESTINATIONS=tuple(('FACEBOOK',page) for page in FB_PAGES)+tuple((n,d) for n,d in CHANNELS if n!='FACEBOOK')
JOB_COUNT=36*len(NETWORK_DESTINATIONS)
SOURCES={'notariato.it','www.notariato.it','agenziaentrate.gov.it','www.agenziaentrate.gov.it','normattiva.it','www.normattiva.it','www.finanze.gov.it','finanze.gov.it','www.gazzettaufficiale.it','gazzettaufficiale.it','www.fiscooggi.it','fiscooggi.it','www.cortedicassazione.it','cortedicassazione.it','www.mef.gov.it','mef.gov.it'}
HEADER=['CHIAVE','EPISODIO','AVATAR','CICLO','CANALE','DESTINAZIONE','DATA ORA ROMA (PROPOSTA)','STATO MOTORE','ID RICEVUTA','AZIONE','HASH COPIONE','CAPTION ADATTATA','FONTE','MEDIA PRIVATO','ULTIMO CONTROLLO ROMA']
TABS={'episodes':"'36 REEL NORMATIVA'!A1:Q37",'launch':"'LANCIO 36 REEL'!A1:O37",'receipts':"'USCITE SOCIAL VERIFICATE'!A1:I500",'journal':"'MOTORE SOPHIA INVII'!A1:G5000",'qa':"'MOTORE SOPHIA QA'!A1:J300"}

def value(row,i): return str(row[i]).strip() if i<len(row) and row[i] is not None else ''
def unique_rows(rows):
    out={}
    for r in rows[1:]:
        k=value(r,0)
        if not k: continue
        if not EID.fullmatch(k) or k in out: raise ValueError('episode key missing, malformed or duplicate')
        out[k]=r
    if len(out)!=36: raise ValueError('36 unique episodes required')
    return out

def due_date(n):
    if n not in range(1,13): raise ValueError('day outside 12-day calendar')
    day=START
    for _ in range(n-1):
        day+=dt.timedelta(days=1)
        if day.weekday()==6: day+=dt.timedelta(days=1)
    return day

def https_domain(u,allowed):
    p=urlsplit(u);return p.scheme=='https' and p.hostname in allowed and not p.username and not p.password

def approved(row,launch):
    return (value(row,13).startswith(APPROVED) and value(launch,7)=='MP4 VERIFICATO E APPROVATO' and https_domain(value(launch,9),{'drive.google.com'}))

def receipt_map(rows):
    m={}
    for r in rows[1:]:
        if not value(r,0): continue
        k=(value(r,0),value(r,2).upper(),value(r,3).casefold())
        if k in m: raise ValueError('duplicate receipts: manual reconciliation required')
        m[k]=r
    return m

def receipt_state(r,now):
    if not r: return None
    state=value(r,5).upper()
    if state.startswith('PROGRAMMATO DA '):
        try: when=dt.datetime.strptime(value(r,4),'%d/%m/%Y %H:%M').replace(tzinfo=ROME)
        except ValueError: return 'RICONCILIARE_RICEVUTA'
        if value(r,2).upper() in ('TIKTOK','YOUTUBE SHORTS') and not value(r,6): return 'RICONCILIARE_RICEVUTA'
        return 'PROGRAMMATO_NATIVO' if when>=now else 'DA_VERIFICARE_USCITA_NATIVA'
    if state.startswith('PUBBLICATO'):
        hosts={'FACEBOOK':{'facebook.com','www.facebook.com','m.facebook.com'},'INSTAGRAM':{'instagram.com','www.instagram.com'},'TIKTOK':{'tiktok.com','www.tiktok.com','vm.tiktok.com'},'YOUTUBE SHORTS':{'youtube.com','www.youtube.com','youtu.be'},'LINKEDIN':{'linkedin.com','www.linkedin.com'}}
        return 'PUBBLICATO_VERIFICATO' if value(r,6) and https_domain(value(r,7),hosts.get(value(r,2).upper(),set())) else 'RICONCILIARE_RICEVUTA'
    if state.startswith(('INTENT','ESITO INCERTO','IN ELABORAZIONE')): return 'RICONCILIARE_RICEVUTA'
    if state.startswith('NON PROGRAMMATO'): return 'BLOCCO_CANALE'
    return None

def analytics_windows(published_at):
    """Only an actual publication timestamp can start reporting windows."""
    if not published_at: return {'24h':None,'7gg':None}
    actual=dt.datetime.fromisoformat(published_at)
    if actual.tzinfo is None:raise ValueError('publication must have a timezone')
    actual=actual.astimezone(dt.timezone.utc)
    return {'24h':(actual+dt.timedelta(hours=24)).astimezone(ROME).isoformat(),'7gg':(actual+dt.timedelta(days=7)).astimezone(ROME).isoformat()}

def caption_for(network,ep,dest):
    question=value(ep,3);source=value(ep,6)
    # Separate editorial framing per platform, without inventing property facts or legal advice.
    contact='Per informazioni: 371 370 8294. Proposte immobiliari: https://lasacraimmobiliare.it/'
    source_line='Fonte: '+source+'\nInformazione generale; per il caso personale consulta il professionista competente.\nVideo generato con IA.'
    if network=='FACEBOOK':
        opening=f'{FB_LABELS[dest]} | {question}\nUna domanda utile per chi sta progettando un cambiamento di casa nel territorio di {FB_LABELS[dest]}.';cta='Scrivi CASA per informazioni sul territorio.';tags='#ValleDiSusa #ImmobiliareLaSacra'
    elif network=='INSTAGRAM':
        opening=question+'\nUna risposta da salvare per il momento in cui dovrai prendere una decisione sulla casa.';cta='Salva il video per quando dovrai prendere una decisione sulla casa.';tags='#Casa #ValleDiSusa #ImmobiliareLaSacra'
    elif network=='TIKTOK':
        opening=question+'\nLa risposta in breve, senza formule complicate.';cta='Hai un dubbio immobiliare? Scrivi CASA.';tags='#DomandeImmobiliari #ValleDiSusa #Casa'
    elif network=='YOUTUBE SHORTS':
        opening=question+'\nGuida breve alla casa: cosa sapere prima di decidere.';cta='Trovi le proposte e i contatti anche nella descrizione del canale.';tags='#Shorts #ValleDiSusa #ImmobiliareLaSacra'
    elif network=='LINKEDIN':
        opening='Informazione immobiliare | '+question+'\nUn punto da chiarire con il professionista competente prima di definire il progetto.';cta='Per un confronto sul percorso di valorizzazione immobiliare, contattami.';tags='#MercatoImmobiliare #ValleDiSusa'
    else: raise ValueError('unsupported channel')
    return '\n'.join((opening,source_line,cta,contact,tags))

def plan(snapshot,now):
    if now.tzinfo is None: raise ValueError('aware time required')
    now=now.astimezone(ROME);eps=unique_rows(snapshot['episodes']);launch=unique_rows(snapshot['launch']);receipts=receipt_map(snapshot['receipts'])
    production=[];rows=[];slots=set();keys=set();journal={};qa_slots={};page_slots=set()
    for a in snapshot.get('qa',[])[1:]:
        k=value(a,0);d=value(a,9)
        if not k or not d:continue
        if k in qa_slots:raise ValueError('duplicate Facebook calendar row')
        parts=k.split('|');valid_names={x.casefold() for x in FB_PAGES}
        if len(parts)!=3 or parts[1]!='FACEBOOK' or parts[0] not in eps or parts[2] not in valid_names:raise ValueError('invalid Facebook calendar key')
        slot=dt.datetime.strptime(d,'%d/%m/%Y %H:%M').replace(tzinfo=ROME)
        if slot.weekday()==6 or slot.strftime('%H:%M') not in TIMES:raise ValueError('invalid Facebook calendar slot')
        pk=(parts[2],slot)
        if pk in page_slots:raise ValueError('colliding Facebook page slot')
        page_slots.add(pk);qa_slots[k]=slot
    for entry in snapshot.get('journal',[])[1:]:
        if entry and value(entry,0): journal[value(entry,0)]=entry
    for code,ep in sorted(eps.items()):
        l=launch[code];script=value(ep,4);src=value(ep,6);avatar=value(ep,1);cycle=value(ep,2)
        if not script or not avatar or not cycle or not https_domain(src,SOURCES):raise ValueError('source/script gate '+code)
        if avatar!=value(l,1) or cycle!=value(l,2): raise ValueError('mismatched episode metadata')
        n=int(value(l,3));slot=value(l,4)
        if slot not in TIMES or (n,slot) in slots:raise ValueError('colliding/unapproved slot')
        slots.add((n,slot));when=dt.datetime.combine(due_date(n),dt.time.fromisoformat(slot),ROME)
        can_review=approved(ep,l);media=value(l,9) if can_review else '';digest=hashlib.sha256(script.encode()).hexdigest()
        code_status='VIDEO_APPROVATO' if can_review else ('DA_REVISIONE' if value(ep,12).startswith('https://') and 'NON RENDERIZZATO' not in value(ep,11) else 'DA_RENDER_3_PER_GIORNO')
        production.append({'episode':code,'avatar':avatar,'cycle':cycle,'script':script,'source':src,'norm':value(ep,5),'check':value(ep,8),'script_sha256':digest,'status':code_status,'due':when.isoformat(),'required':['fonte aggiornata','identita avatar','voce italiana e labiale','diritti commerciali confermati','MP4 9:16','hash media','approvazione titolare']})
        for network,destination in NETWORK_DESTINATIONS:
            if not destination: raise ValueError('missing destination')
            key=code+'|'+network+'|'+destination.casefold()
            if key in keys: raise ValueError('duplicate dispatch key')
            keys.add(key);r=receipts.get((code,network,destination.casefold()));s=receipt_state(r,now)
            job_when=qa_slots.get(key,when) if network=='FACEBOOK' else when
            j=journal.get(key)
            if j and not s:
                if value(j,2)=='PUBBLICATO_VERIFICATO' and value(j,3) and https_domain(value(j,4),{'facebook.com','www.facebook.com','m.facebook.com'}): s='PUBBLICATO_VERIFICATO'
                else:s='RICONCILIARE_RICEVUTA'
            if s: action='Mai reinviare alla cieca; verifica nativa se scaduto' if s!='BLOCCO_CANALE' else 'Ricerca slot libero; controlla la quota'
            elif not can_review: s='ATTESA_VIDEO_APPROVATO';action='Render privato e revisione titolare; nessuna uscita'
            elif network=='FACEBOOK':s='ATTESA_API_VIDEO_ID_VERIFICATA';action='Verifica pagina, token e autorizzazione Reel; non inviare due volte'
            else:s='ATTESA_API_UFFICIALE';action='Verifica OAuth sul profilo esatto e agenda nativa'
            rows.append([key,code,avatar,cycle,network,destination,job_when.strftime('%d/%m/%Y %H:%M'),s,value(r or [],6) or value(j or [],3),action,digest,caption_for(network,ep,destination),src,media,now.strftime('%d/%m/%Y %H:%M')])
    if len(rows)!=JOB_COUNT:raise ValueError('396 expected destination jobs')
    pending=[p for p in production if p['status']=='DA_RENDER_3_PER_GIORNO']
    return {'header':HEADER,'queue':rows,'production':production,'next_production':pending[:3],'counts':dict(Counter(r[7] for r in rows)),'episode_counts':dict(Counter(p['status'] for p in production))}

class Sheets:
    def __init__(self,id,credentials):
        from google.oauth2.service_account import Credentials
        from google.auth.transport.requests import AuthorizedSession
        if not re.fullmatch(r'[A-Za-z0-9_-]{20,}',id):raise ValueError('invalid spreadsheet ID')
        self.base='https://sheets.googleapis.com/v4/spreadsheets/'+id
        self.session=AuthorizedSession(Credentials.from_service_account_info(credentials,scopes=['https://www.googleapis.com/auth/spreadsheets']))
    def req(self,method,path,**kwargs):
        reply=self.session.request(method,self.base+path,timeout=30,**kwargs);reply.raise_for_status();return reply.json()
    def read(self):
        out={}
        for name,range_ in TABS.items():out[name]=self.req('GET','/values/'+quote(range_,safe='')).get('values',[])
        return out
    def write_projection(self,result):
        # Only overwrite the dedicated projection (fixed length, no receipts or master tabs touched).
        target=f"'MOTORE SOPHIA'!A1:O{JOB_COUNT+1}";rows=[result['header'],*result['queue']]
        if len(rows)!=JOB_COUNT+1 or any(len(r)!=15 for r in rows):raise ValueError('projection shape')
        old=self.req('GET','/values/'+quote(target,safe='')).get('values',[])
        if not old or old[0]!=HEADER:raise ValueError('projection tab not provisioned or wrong header')
        self.req('PUT','/values/'+quote(target,safe='')+'?valueInputOption=RAW',json={'values':rows})
        restored=self.req('GET','/values/'+quote(target,safe='')).get('values',[])
        if restored!=rows:raise RuntimeError('private projection write not verified')

def main():
    p=argparse.ArgumentParser();p.add_argument('--snapshot',type=Path);p.add_argument('--out',type=Path);p.add_argument('--now');p.add_argument('--write-projection',action='store_true');args=p.parse_args()
    now=dt.datetime.fromisoformat(args.now) if args.now else dt.datetime.now(ROME)
    sheets=None
    if args.snapshot: data=json.loads(args.snapshot.read_text())
    else:
        sid=os.getenv('ZTD_SOPHIA_SHEET_ID');raw=os.getenv('ZTD_SOPHIA_SERVICE_ACCOUNT_JSON')
        if not sid or not raw:print('NOT_CONFIGURED: ZTD_SOPHIA_SHEET_ID / ZTD_SOPHIA_SERVICE_ACCOUNT_JSON. No writes or uploads.');return 2
        sheets=Sheets(sid,json.loads(raw));data=sheets.read()
    result=plan(data,now)
    if args.out:args.out.write_text(json.dumps(result,ensure_ascii=False,indent=2));args.out.chmod(0o600)
    if args.write_projection:
        if sheets is None:raise ValueError('cannot write from untrusted snapshot')
        sheets.write_projection(result)
    # Public Actions logs contain aggregate counts only, never scripts, credentials, IDs or URLs.
    print(json.dumps({'counts':result['counts'],'episodes':result['episode_counts'],'next_render_count':len(result['next_production']),'paid_calls':0,'social_mutations':0},ensure_ascii=False));return 0
if __name__=='__main__':
    try:raise SystemExit(main())
    except Exception as e:print('MOTORE_BLOCKED:',type(e).__name__,file=sys.stderr);raise SystemExit(1)
