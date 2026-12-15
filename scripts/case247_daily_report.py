"""Read-only aggregate report. Acquisition requires separate media verification."""
import argparse, datetime as dt, json
from pathlib import Path
from zoneinfo import ZoneInfo

ROOT=Path('campagne/case247/auto-feed')
CHANNELS=('1402024242991896','17841415827906266','1369886826218533','1382063551667161','1501277173066343')
ORDINARY=(8,10,12,14,16,18,20,21)
ACQUISITION=(10,15,22)

def proof(row,media=False):
    return row.get('stato')=='PUBBLICATO' and bool(row.get('post_id') and row.get('permalink')) and (not media or row.get('media_verified') is True)

def summary(day,ordinary,acquisition):
    by_channel={c:0 for c in CHANNELS}; result={}; total=0
    for name,hours,ledger,media in [('Promozione immobili',ORDINARY,ordinary,False),('Acquisizione proprietari',ACQUISITION,acquisition,True)]:
        count=0; slots=[]; campaigns=ledger.get('campaigns',{})
        for h in hours:
            entry=campaigns.get(f'{day}-{h:02d}',{}); rows=entry.get('rows',{}); details=[]
            plan={d.get('id'):d.get('caption') for d in entry.get('plan',[])}
            for ch in CHANNELS:
                row=rows.get(ch,{}); ok=proof(row,media); count+=int(ok); by_channel[ch]+=int(ok)
                details.append(dict(channel=ch,verified=ok,state=row.get('stato','MANCANTE'),media_status=row.get('media_status'),error=row.get('errore'),permalink=row.get('permalink'),caption=plan.get(ch)))
            effective=11 if not media and h==10 and day>='2026-12-15' else h
            slots.append(dict(hour=effective,ledger_hour=h,verified=sum(d['verified'] for d in details),rows=details,image_url=entry.get('image_url')))
        result[name]=dict(verified=count,target=len(hours)*5,slots=slots); total+=count
    return dict(date=day,verified=total,target=55,percent=round(100*total/55,2),channels=by_channel,campaigns=result)

def load(name):
    path=ROOT/name
    if not path.exists():return {}
    return json.loads(path.read_text())

def main():
    p=argparse.ArgumentParser();p.add_argument('--date',default=dt.datetime.now(ZoneInfo('Europe/Rome')).date().isoformat());a=p.parse_args();dt.date.fromisoformat(a.date)
    print(json.dumps(summary(a.date,load('eight-slot-ledger.json'),load('acquisition-ledger.json')),ensure_ascii=False,indent=2))
if __name__=='__main__':main()
