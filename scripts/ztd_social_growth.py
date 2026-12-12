"""Read-only aggregate account metrics; no social mutations."""
import datetime as dt,json,os
from pathlib import Path
from zoneinfo import ZoneInfo
from urllib.parse import urlencode
import case247_cloud as c
import case247_b2b_publish as old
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
def main():
    c.need(os.getenv('GITHUB_ACTIONS')=='true' and os.getenv('GITHUB_REPOSITORY')==c.REPO and os.getenv('GITHUB_REF')=='refs/heads/main','CLOUD_ONLY')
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
    old.write(OUT,data,sha)
    print('FOLLOWER_METRICS_VERIFIED',sum(x['status']=='VERIFIED' for x in rows),'/',len(rows))
if __name__=='__main__':main()
