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
if __name__=="__main__":
    print(json.dumps(plan(dt.datetime.now(dt.timezone.utc)),indent=2))
