"""Private Facebook results: read-only aggregate Reel insights; never publish."""
import datetime as dt, json, os, re
from urllib.parse import quote
from ztd_sophia_engine import ROME, Sheets, plan, FB_LABELS, receipt_map, value
from ztd_sophia_dispatch import Facebook, assigned_page_token, page_registry, valid_fb_url, JHEAD
HEADER=['CHIAVE','EPISODIO','PAGINA ATTUALE','AREA','SLOT PROPOSTO ROMA','STATO','ID REEL','PERMALINK','RICEVUTA UTC (NON ORA ESATTA)','RIPRODUZIONI TOTALI LIFETIME','REACH STIMATA LIFETIME','REAZIONI PER TIPO LIFETIME','COMMENTI/CONDIVISIONI LIFETIME','ULTIMO KPI UTC','ESITO KPI']
TARGET="'FB REEL RISULTATI'!A1:O217"
METRICS=('fb_reels_total_plays','post_impressions_unique','post_video_likes_by_reaction_type','post_video_social_actions')
def metric_values(response):
    out={}
    for m in response.get('data',[]):
        n=m.get('name');vals=m.get('values')
        if n not in METRICS or m.get('period')!='lifetime' or not isinstance(vals,list) or len(vals)!=1:continue
        v=vals[0].get('value')
        if type(v) is int and v>=0:out[n]=str(v)
        elif isinstance(v,dict) and v and all(type(x) is int and x>=0 for x in v.values()):out[n]=json.dumps(v,ensure_ascii=False,sort_keys=True)
    return [out.get(n,'N.D.') for n in METRICS]
def results(snapshot,now,old=None,metrics=None):
    old=old or {};p=plan(snapshot,now);receipts=receipt_map(snapshot['receipts']);journal={}
    for e in snapshot.get('journal',[])[1:]:
        if len(e)>=6 and e[2]=='PUBBLICATO_VERIFICATO' and re.fullmatch(r'[0-9]+(?:_[0-9]+)?',str(e[3])) and valid_fb_url(e[4]):journal[e[0]]=e
    rows=[HEADER]
    for r in p['queue']:
        if r[4]!='FACEBOOK':continue
        k,ep,_,_,_,page,slot,state,id=r[:9];j=journal.get(k);native=receipts.get((ep,'FACEBOOK',page.casefold())) or []
        link=j[4] if j else value(native,7);at=j[5] if j else ''
        if state!='PUBBLICATO_VERIFICATO' or not id or not valid_fb_url(link):
            link='';at='';values=['N.D.']*4;stamp='';note='NON PUBBLICATO / NON VERIFICATO'
        else:
            previous=old.get(k);preserve=previous is not None and len(previous)==15 and previous[6]==id and previous[7]==link
            values=previous[9:13] if preserve else ['N.D.']*4;stamp=previous[13] if preserve else '';note='N.D. – nessun dato aggiornato'
            if metrics:
                try:
                    current=metrics(page,id);values=[new if new!='N.D.' else prior for new,prior in zip(current,values)]
                    if all(v=='N.D.' for v in current):note='N.D. – nessuna metrica disponibile'
                    elif any(v=='N.D.' for v in current):note='PARZIALE – precedenti mantenuti se presenti';stamp=now.astimezone(dt.timezone.utc).isoformat()
                    else:note='AGGIORNATO – metriche cumulative';stamp=now.astimezone(dt.timezone.utc).isoformat()
                except Exception:note='NON DISPONIBILE – permesso/risposta API; non stimare'
        rows.append([k,ep,page,FB_LABELS[page],slot,state,id if state=='PUBBLICATO_VERIFICATO' else '',link,at,*values,stamp,note])
    assert len(rows)==217 and all(len(row)==15 for row in rows)
    return rows

def insights_reader(pages,tokens,system,version):
    providers={};blocked=set()
    def metrics(page,vid):
        canonical=pages.get(page.casefold())
        if not canonical or canonical in blocked or not re.fullmatch('[0-9]+',vid):raise ValueError('unverified analytics identity')
        if canonical not in providers:
            try:
                token=tokens.get(canonical) or assigned_page_token(Facebook(version,system),canonical,pages)
                provider=Facebook(version,token);provider.identity(canonical);providers[canonical]=provider
            except Exception:
                blocked.add(canonical);raise
        # An individual video's insights error says nothing about another video
        # owned by the same verified page. Preserve that row's last known values
        # in results(), but let later verified receipts reach the provider.
        p=providers[canonical];data=p.graph('GET',vid+'/video_insights',{'metric':','.join(METRICS),'period':'lifetime'})
        return metric_values(data)
    return metrics

def main():
    if os.getenv('GITHUB_ACTIONS')!='true' or os.getenv('GITHUB_REF')!='refs/heads/main' or os.getenv('GITHUB_REPOSITORY')!='josephsocialmedia2-spec/joseph-link-in-bio-Copia':raise ValueError('only authorized main workflow')
    s=Sheets(os.environ['ZTD_SOPHIA_SHEET_ID'],json.loads(os.environ['ZTD_SOPHIA_SERVICE_ACCOUNT_JSON']))
    snap=s.read();old=s.req('GET','/values/'+quote(TARGET,safe='')).get('values',[])
    if not old or old[0]!=HEADER:raise ValueError('results tab not provisioned')
    pages=page_registry(json.loads(os.getenv('ZTD_SOPHIA_ADDITIONAL_PAGE_IDS_JSON') or '{}'))
    system=os.getenv('CASE247_META_SYSTEM_USER_TOKEN');tokens=json.loads(os.getenv('ZTD_SOPHIA_FB_PAGE_TOKENS_JSON') or '{}');version=os.getenv('ZTD_SOPHIA_META_VERSION') or 'v26.0'
    metrics=insights_reader(pages,tokens,system,version)
    rows=results(snap,dt.datetime.now(ROME),{r[0]:r for r in old[1:] if r},metrics)
    s.req('PUT','/values/'+quote(TARGET,safe='')+'?valueInputOption=RAW',json={'values':rows})
    actual=s.req('GET','/values/'+quote(TARGET,safe='')).get('values',[])
    if actual!=rows:raise RuntimeError('private Facebook results write not verified')
    print('FB_RESULTS_ROWS',len(rows)-1,'FB_VERIFIED',sum(r[5]=='PUBBLICATO_VERIFICATO' for r in rows[1:]))
if __name__=='__main__':main()
