"""ZTD Social Growth: read-only daily measurement of the five owned channels."""
import datetime as dt, json, os
from pathlib import Path
from urllib.parse import urlencode
from zoneinfo import ZoneInfo
import case247_cloud as c
import case247_b2b_publish as old

CFG=Path('config/ztd-social-growth.json')
OUT='campagne/case247/social-growth/public-metrics.json'
PUBLISH_LEDGER='campagne/case247/auto-feed/eight-slot-ledger.json'
ALLOWED={('1402024242991896','1402024242991896','facebook'),('17841415827906266','1402024242991896','instagram'),('1369886826218533','1369886826218533','facebook'),('1382063551667161','1382063551667161','facebook'),('1501277173066343','1501277173066343','facebook')}
ROME=ZoneInfo('Europe/Rome')
def validate(cfg):
    ids=[(x['id'],x['page_id'],x['network']) for x in cfg['channels']]
    c.need(len(ids)==5 and set(ids)==ALLOWED,'GROWTH_TARGET_ALLOWLIST')
def measure(ch,token):
    result={'id':ch['id'],'followers':None,'status':'UNAVAILABLE'}
    try:
        node=c.graph(token,ch['id']+'?'+urlencode({'fields':'id,followers_count'}))
        c.need(node.get('id')==ch['id'],'GROWTH_ID_MISMATCH')
        n=node.get('followers_count')
        if type(n)==int and n>=0:result.update(followers=n,status='VERIFIED')
        else:result['status']='FIELD_UNAVAILABLE'
    except c.Limit:raise
    except c.Block as e:result['status']=str(e)
    return result
def published(ledger,day,ids):
    result=dict.fromkeys(ids,0)
    for k,v in ledger.get('campaigns',{}).items():
        if not k.startswith(day+'-'):continue
        for pid,row in v.get('rows',{}).items():
            if pid in result and row.get('stato')=='PUBBLICATO' and row.get('post_id') and row.get('permalink'):result[pid]+=1
    return result
def merge(history,day,rows):
    # A failed daily retry cannot overwrite a previously verified count.
    prior=history.get(day,{})
    for row in rows:
        prev=prior.get(row['id'])
        if row['followers'] is None and prev and prev.get('followers') is not None:
            row=dict(prev,last_attempt_status=row['status'])
        prior[row['id']]=row
    history[day]=prior
    return {k:history[k] for k in sorted(history)[-90:]}
def main():
    c.need(os.getenv('GITHUB_ACTIONS')=='true' and os.getenv('GITHUB_REPOSITORY')==c.REPO and os.getenv('GITHUB_REF')=='refs/heads/main','CLOUD_ONLY')
    cfg=json.loads(CFG.read_text());validate(cfg)
    now=dt.datetime.now(ROME);day=now.date().isoformat()
    data,sha=old.read(OUT);ledger,_=old.read(PUBLISH_LEDGER)
    rows=[]
    try:tokens=c.system_page_tokens(os.getenv('CASE247_META_SYSTEM_USER_TOKEN'),{x['page_id'] for x in cfg['channels']})
    except c.Block as e:
        rows=[{'id':x['id'],'followers':None,'status':str(e)} for x in cfg['channels']]
    else:
        for x in cfg['channels']:
            try:rows.append(measure(x,tokens[x['page_id']]))
            except c.Limit as e:
                rows.extend({'id':y['id'],'followers':None,'status':'META_RATE_LIMIT'} for y in cfg['channels'] if y['id'] not in {z['id'] for z in rows})
                break
    for row in rows:row['measured_at']=now.isoformat()
    data.update(schema=1,checked_at=now.isoformat(),run_id=os.getenv('GITHUB_RUN_ID'),source='Meta Graph API read-only; no private insights',history=merge(data.get('history',{}),day,rows),publication_snapshot={'date':day,'checked_at':ledger.get('checked_at_utc'),'counts':published(ledger,day,[x['id'] for x in cfg['channels']])})
    old.write(OUT,data,sha)
    n=sum(x['followers'] is not None for x in rows)
    print('GROWTH_FOLLOWERS_VERIFIED',n,'/5',flush=True)
    if n==0:raise c.Block('NO_FOLLOWER_COUNTS_VERIFIED')
if __name__=='__main__':
    try:main()
    except c.Block as e:print('::error::'+str(e));raise SystemExit(1)
