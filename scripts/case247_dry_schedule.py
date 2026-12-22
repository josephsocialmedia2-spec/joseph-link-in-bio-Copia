"""Branch-only planner; no network writes or publication."""
import datetime as dt
import json
import time

def execute_slot(slot, handlers, *, sleep=time.sleep):
    if slot not in SLOTS.values() or slot not in handlers:
        raise ValueError('UNREGISTERED_SLOT')
    for attempt in range(4):
        try:
            return handlers[slot]()
        except (TimeoutError, ConnectionError):
            if attempt == 3:
                raise
            sleep(2 ** attempt)

from zoneinfo import ZoneInfo
SLOTS={"03:00":"meta_inventory","04:00":"creative","06:00":"qa","07:00":"benchmark","09:30":"groups_hitl","12:00":"receipts_crm","16:30":"multichannel_hitl","21:00":"health","23:00":"kpi"}
def plan(now):
    local=now.astimezone(ZoneInfo("Europe/Rome"))
    return {"publication_allowed":False,"timezone":"Europe/Rome","date":local.date().isoformat(),
            "slots":[{"local":t,"utc":dt.datetime.combine(local.date(),dt.time.fromisoformat(t),ZoneInfo("Europe/Rome")).astimezone(dt.timezone.utc).isoformat(),"task":v,"status":"PLANNED"} for t,v in SLOTS.items()]}
def dispatch_day(now, handlers, *, sleep=time.sleep):
    """Execute the nine registered handlers in Rome slot order, without publication."""
    if set(handlers)!=set(SLOTS.values()):
        raise ValueError("INCOMPLETE_HANDLER_REGISTRY")
    result=plan(now)
    for row in result["slots"]:
        row["result"]=execute_slot(row["task"],handlers,sleep=sleep)
        row["status"]="EXECUTED"
    return result

def operational_handlers(workdir, manifest, weekly_import, receipt):
    """Offline operational entrypoints only; never invoke legacy live mains."""
    from pathlib import Path
    from ztd_social_growth import weekly_tasks
    from case247_territorial_engine import normalize_changes
    from case247_qa_gate import validate
    from case247_territorial_publisher import dry_run_manifest
    from case247_reel_receipts import receipt_events
    from case247_valuation_sync import sync_preview
    root=Path(workdir)
    root.mkdir(parents=True,exist_ok=True)
    manifest=Path(manifest)
    def assets():
        return json.loads(manifest.read_text())["assets"]
    def qa():
        seen=set()
        return [validate(a,manifest.parent,{a["town_id"]},seen) for a in assets()]
    def tasks():
        return weekly_tasks(weekly_import)
    def sync():
        return sync_preview(receipt,root/"dry.sqlite")
    def safe(value):
        return {"publication_allowed":False,"result":value}
    return {
        "meta_inventory":lambda:safe(tasks()),
        "creative":lambda:safe(normalize_changes([],{})),
        "qa":lambda:safe(qa()),
        "benchmark":lambda:safe(tasks()),
        "groups_hitl":lambda:safe([t for t in tasks() if t["mode"]=="HITL"]),
        "receipts_crm":lambda:safe(sync()),
        "multichannel_hitl":lambda:safe(dry_run_manifest(manifest)),
        "health":lambda:safe(qa()),
        "kpi":lambda:safe(receipt_events([],[])),
    }

if __name__=="__main__":
    print(json.dumps(plan(dt.datetime.now(dt.timezone.utc)),indent=2))
