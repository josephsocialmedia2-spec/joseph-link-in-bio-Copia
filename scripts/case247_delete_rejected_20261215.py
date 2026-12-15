"""One-time owner-authorized removal of the exact rejected CASE247 Facebook post."""
import os, json, datetime as dt
from pathlib import Path
from urllib.request import Request, build_opener
import case247_cloud as c
import case247_b2b_publish as old

REPO='josephsocialmedia2-spec/joseph-link-in-bio-Copia'
PAGE='1402024242991896'
POST='1402024242991896_122119820589539346'
KEY='2026-12-15-15'
LEDGER='campagne/case247/auto-feed/acquisition-ledger.json'
def main():
    c.need(os.getenv('GITHUB_ACTIONS')=='true' and os.getenv('GITHUB_REPOSITORY')==REPO and os.getenv('GITHUB_REF')=='refs/heads/main' and os.getenv('GITHUB_EVENT_NAME')=='push','DELETE_NOT_AUTHORIZED')
    cfg=json.loads(Path('config/case247-owner-acquisition.json').read_text())
    c.need(next(s for s in cfg['slots'] if s['hour']==15).get('withdrawn') is True,'ASSET_NOT_WITHDRAWN')
    ledger,rev=old.read(LEDGER)
    row=ledger['campaigns'][KEY]['rows'][PAGE]
    c.need(row.get('post_id')==POST and row.get('id')==PAGE and row.get('network')=='facebook','DELETE_TARGET_MISMATCH')
    if row.get('stato')=='ELIMINATO' and row.get('delete_confirmed') is True:
        print('ALREADY_DELETED',POST); return
    token=c.system_page_tokens(os.getenv('CASE247_META_SYSTEM_USER_TOKEN'),{PAGE})[PAGE]
    c.identity(token,PAGE)
    c.verify(row,{'id':PAGE,'network':'facebook'},token)
    request=Request('https://graph.facebook.com/v26.0/'+POST,headers={'Authorization':'Bearer '+token},method='DELETE')
    try:
        with build_opener(c.NoRedirect).open(request,timeout=30) as f: result=json.load(f)
    except Exception as exc:
        print('DELETE_UNCONFIRMED',type(exc).__name__); raise SystemExit(1) from None
    c.need(result.get('success') is True,'DELETE_NOT_CONFIRMED')
    row.update(stato='ELIMINATO',delete_confirmed=True,deleted_at_utc=dt.datetime.now(dt.timezone.utc).isoformat(),media_verified=False,media_status='WITHDRAWN_BY_OWNER')
    ledger['checked_at_utc']=dt.datetime.now(dt.timezone.utc).isoformat()
    old.write(LEDGER,ledger,rev)
    print('META_DELETE_CONFIRMED',POST)
if __name__=='__main__':main()
