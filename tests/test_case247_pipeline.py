import json
import sys
import subprocess
from pathlib import Path
import pytest
ROOT=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT/"scripts"))
from case247_import_facebook_links import normalize,prepare
from case247_qa_gate import validate
from case247_valuation_sync import sync_preview

def registry():
    return json.loads((ROOT/"config/case247-territorial-social-setup.json").read_text())

def test_inventory():
    j=registry()
    assert len(j["towns"])==42
    assert sum(t["facebook"]["status"]=="verified" for t in j["towns"])==3
    assert j["central"]["facebook"]["status"]=="verified"
    assert sum(t["facebook"]["status"]=="pending_creation" for t in j["towns"])==39
    assert j["desired_instagram_professional_accounts"]==1
    assert j["central"]["instagram"]["username"]=="caseinvenditavalledisusa"
    assert j["publication_allowed"] is False

def test_links():
    assert normalize("https://m.facebook.com/TestPage?ref=abc")=="https://www.facebook.com/testpage"
    with pytest.raises(ValueError):normalize("https://example.com/test")
    with pytest.raises(ValueError):prepare(registry(),[{"town_id":"rubiana","url":"https://facebook.com/test"},{"town_id":"caprie","url":"https://facebook.com/test"}])

def test_weekly(tmp_path):
    from ztd_social_growth import weekly_tasks
    p=tmp_path/"weekly.json"
    p.write_text(json.dumps([{"kind":"organic_post","channel":"linkedin","title":"Post"},{"kind":"ads","channel":"facebook","title":"Ads"},{"kind":"organic_post","channel":"instagram","title":"New account","account_id":"123"}]))
    rows=weekly_tasks(p)
    assert len(rows)==1 and rows[0]["mode"]=="HITL"

def test_qa(tmp_path):
    from PIL import Image
    p=tmp_path/"card.png"
    Image.new("RGB",(1080,1350),"white").save(p)
    a={"file":p.name,"format":"static","url":"https://lasacraimmobiliare.it","whatsapp":"https://wa.me/393713708294","phone":"371 370 8294","town_id":"avigliana","source_town_id":"avigliana","text_boxes":[{"bounds":[100,100,800,80],"foreground":"#0A3678","background":"#FFFFFF"}]}
    seen=set()
    assert validate(a,tmp_path,{"avigliana"},seen)["status"]=="PASS"
    assert "DUPLICATE" in validate(a,tmp_path,{"avigliana"},seen)["errors"]
    assert validate(dict(a,format="reel"),tmp_path,{"avigliana"},set())["status"]=="BLOCKED"
    assert "URL" in validate(dict(a,url="https://example.com"),tmp_path,{"avigliana"},set())["errors"]
    assert validate(dict(a,text_boxes=[]),tmp_path,{"avigliana"},set())["status"]=="BLOCKED"

def test_live_block():
    p=subprocess.run([sys.executable,str(ROOT/"scripts/case247_territorial_publisher.py"),"--live"],cwd=ROOT,capture_output=True,text=True)
    assert p.returncode!=0
    assert "PUBLICATION_DISABLED" in p.stderr

def test_sync_idempotence(tmp_path):
    p={"test_mode":True,"dry_run":True,"crm_written":False,"email_sent":False,"event_id":"test-event-123"}
    ledger=tmp_path/"test.sqlite"
    assert sync_preview(p,ledger)["duplicate"] is False
    assert sync_preview(p,ledger)["duplicate"] is True
    assert sync_preview(p,ledger)["sheets_writes"]==0


def test_nine_slot_retry():
    import datetime as dt
    from case247_dry_schedule import SLOTS,dispatch_day
    calls={k:0 for k in SLOTS.values()}
    waits=[]
    def handler(k):
        calls[k]+=1
        if calls[k]<4:raise TimeoutError("synthetic transient")
        return {"publication_allowed":False}
    result=dispatch_day(dt.datetime(2026,12,22,tzinfo=dt.timezone.utc),
        {k:lambda k=k:handler(k) for k in calls},sleep=waits.append)
    assert list(calls.values())==[4]*9
    assert waits==[1,2,4]*9
    assert len(result["slots"])==9
    assert result["publication_allowed"] is False
    assert all(r["status"]=="EXECUTED" for r in result["slots"])


def test_operational_dry_dispatch(tmp_path,monkeypatch):
    import datetime as dt
    import socket
    from PIL import Image
    from case247_dry_schedule import operational_handlers,dispatch_day
    def forbidden(*args,**kwargs):
        pytest.fail("External network access attempted")
    monkeypatch.setattr(socket.socket,"connect",forbidden)
    monkeypatch.setattr(socket.socket,"connect_ex",forbidden)
    monkeypatch.chdir(ROOT)
    Image.new("RGB",(1080,1350),"white").save(tmp_path/"card.png")
    asset={"file":"card.png","format":"static","url":"https://lasacraimmobiliare.it","whatsapp":"https://wa.me/393713708294","phone":"371 370 8294","town_id":"avigliana","source_town_id":"avigliana","text_boxes":[{"bounds":[100,100,800,80],"foreground":"#0A3678","background":"#FFFFFF"}]}
    manifest=tmp_path/"manifest.json"
    manifest.write_text(json.dumps({"assets":[asset]}))
    weekly=tmp_path/"weekly.json"
    weekly.write_text(json.dumps([{"kind":"organic_post","channel":"linkedin","title":"Dry test"}]))
    receipt={"test_mode":True,"dry_run":True,"crm_written":False,"email_sent":False,"event_id":"test-event-123","test_marker":"[TEST_CASE247_IGNORE]"}
    handlers=operational_handlers(tmp_path,manifest,weekly,receipt)
    result=dispatch_day(dt.datetime(2026,12,22,tzinfo=dt.timezone.utc),handlers)
    rows={r["task"]:r["result"] for r in result["slots"]}
    assert len(rows)==9
    assert all(r["publication_allowed"] is False for r in rows.values())
    assert rows["qa"]["result"][0]["status"]=="PASS"
    assert rows["multichannel_hitl"]["result"][0]["status"]=="SIMULATED"
    assert rows["receipts_crm"]["result"]["sheets_writes"]==0
    assert rows["receipts_crm"]["result"]["email_sent"] is False
    assert rows["kpi"]["result"]==[]
