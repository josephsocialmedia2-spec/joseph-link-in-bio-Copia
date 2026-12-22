import json,time,subprocess
from pathlib import Path
import requests
out=Path("evidence");out.mkdir(exist_ok=True)
url="http://127.0.0.1:8000"
headers={"Origin":"https://josephsocialmedia2-spec.github.io"}
p={"test_mode":True,"dry_run":True,"test_marker":"[TEST_CASE247_IGNORE]","event_id":"phase4-test-001","town_id":"avigliana","address":"Indirizzo sintetico","name":"Cliente Test","email":"case247@example.invalid","phone":"0000000000","sqm":80,"privacy":True,"property_type":"Appartamento"}
proc=subprocess.Popen(["deno","run","--allow-net=127.0.0.1:8000,0.0.0.0:8000","supabase/functions/case247-valuation-intake/index.ts"])
results=[]
try:
    for _ in range(30):
        try:requests.get(url,headers=headers,timeout=1);break
        except requests.RequestException:
            if proc.poll() is not None:raise RuntimeError("Deno exited before readiness")
            time.sleep(1)
    else:raise RuntimeError("Deno readiness timeout")
    for name,payload,status,duplicate in [("invalid",dict(p,sqm=-1),422,None),("honeypot",dict(p,website="bot"),422,None),("first",p,201,False),("duplicate",p,200,True)]:
        r=requests.post(url,json=payload,headers=headers,timeout=10);data=r.json()
        ok=r.status_code==status and (duplicate is None or (data.get("duplicate")==duplicate and data.get("email_sent") is False and data.get("crm_written") is False))
        results.append({"test":name,"status":r.status_code,"pass":ok})
    assert all(x["pass"] for x in results)
finally:
    proc.terminate();proc.wait(timeout=10)
    (out/"e2e.json").write_text(json.dumps({"scope":"local Edge HTTP; no production persistence","results":results},indent=2))
