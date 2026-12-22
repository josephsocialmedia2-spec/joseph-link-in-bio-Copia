"""Read-only aggregate account metrics; no social mutations."""
import datetime as dt,json,os
from pathlib import Path
from zoneinfo import ZoneInfo
from urllib.parse import urlencode
import case247_cloud as c
CFG=Path('config/ztd-social-growth.json')
OUT='gestione/ztd/social-growth/metrics.json'
def measure(d,token):
    fields='id,followers_count' if d['network']=='instagram' else 'id,followers_count,fan_count'
    row={'id':d['id'],'followers':None,'likes':None,'status':'UNAVAILABLE'}
    try:
        x=c.graph(token,d['id']+'?'+urlencode({'fields':fields}))
        c.need(str(x.get('id'))==d['id'],'ACCOUNT_MISMATCH')
        for src,dst in [('followers_count','followers'),('fan_count','likes')]:
            if type(x.get(src)) is int and x[src]>=0:row[dst]=x[src]
        row['status']='VERIFIED' if row['followers'] is not None else 'FIELD_UNAVAILABLE'
    except c.Limit:raise
    except c.Block as e:row['status']=str(e)
    return row
def weekly_tasks(path):
    """Import assisted exports using explicit normalized columns, never browser scraping."""
    import csv, re
    if not path:
        return []
    p=Path(path)
    if p.suffix.lower()=='.csv':
        with p.open(encoding='utf-8-sig',newline='') as f:
            rows=list(csv.DictReader(f))
    else:
        rows=json.loads(p.read_text(encoding='utf-8'))
        if isinstance(rows,dict): rows=rows['tasks']
    out=[]; seen=set()
    for row in rows:
        kind=str(row.get('kind','')).strip().lower()
        channel=str(row.get('channel','')).strip().lower()
        title=str(row.get('title','')).strip()
        if kind not in {'organic_post','organic_reel','organic_story','organic_engagement','organic_insights','organic_carousel'}:continue
        if str(row.get('paid','false')).lower() not in {'false','0','no',''}:continue
        if re.search(r'\b(ads?|advertising|inserzion\w*|sponsoriz\w*|boost|paid|nuov\w* account|new account)\b',title,re.I):continue
        if channel not in {'facebook','instagram','tiktok','linkedin','youtube','facebook_groups'} or not title:continue
        if channel=='instagram' and str(row.get('account_id','17841415827906266'))!='17841415827906266':continue
        due=str(row.get('due_date','')).strip()
        if due: dt.date.fromisoformat(due)
        key=(channel,kind,title.casefold(),due)
        if key in seen:continue
        seen.add(key)
        out.append({'channel':channel,'kind':kind,'title':title,'due_date':due or None,
                    'progress':row.get('progress'),'mode':'HITL' if channel in {'tiktok','linkedin','youtube','facebook_groups'} or kind=='organic_engagement' else 'DRAFT',
                    'publication_allowed':False,'source':'assisted_import'})
    return out

def main():
    import case247_b2b_publish as old
    c.need(os.getenv('GITHUB_ACTIONS')=='true' and os.getenv('GITHUB_REPOSITORY')==c.REPO and os.getenv('GITHUB_REF')=='refs/heads/case247/migration-dry-run-20261222','CLOUD_ONLY')
    cfg=json.loads(CFG.read_text())
    channels=cfg['channels']
    c.need({x['id'] for x in channels}=={'1402024242991896','17841415827906266','1369886826218533','1382063551667161','1501277173066343'},'TARGET_ALLOWLIST')
    tokens=c.system_page_tokens(os.getenv('CASE247_META_SYSTEM_USER_TOKEN'),{d['page_id'] for d in channels})
    rows=[measure(d,tokens[d['page_id']]) for d in channels]
    now=dt.datetime.now(ZoneInfo('Europe/Rome'))
    data,sha=old.read(OUT)
    history=data.setdefault('history',{})
    history[now.date().isoformat()]=rows
    for k in sorted(history)[:-90]:del history[k]
    data.update(checked_at=now.isoformat(),rows=rows,run_id=os.getenv('GITHUB_RUN_ID'))
    data['weekly_tasks']=weekly_tasks(os.getenv('CASE247_META_WEEKLY_IMPORT'))
    data['weekly_plan_source']='ASSISTED_IMPORT_ONLY'
    data['publication_allowed']=False
    if cfg.get('publication_allowed') is not False: raise RuntimeError('DRY_RUN_REQUIRED')
    print(json.dumps(data,ensure_ascii=False))
    print('FOLLOWER_METRICS_VERIFIED',sum(x['status']=='VERIFIED' for x in rows),'/',len(rows))
if __name__=='__main__':main()
