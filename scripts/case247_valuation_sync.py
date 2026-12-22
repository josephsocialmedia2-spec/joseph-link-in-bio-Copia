"""Dry-run only: no Sheets writes and no commercial CRM changes."""
import argparse
import hashlib
import json
import os
import sqlite3
from pathlib import Path

def verify_sheets_connection():
    """Authenticate against the existing CRM with a read-only OAuth scope."""
    from google.oauth2.service_account import Credentials
    from google.auth.transport.requests import AuthorizedSession
    import re
    sid=os.environ["CASE247_SHEETS_ID"]
    if not re.fullmatch(r"[A-Za-z0-9_-]{20,}",sid):
        raise ValueError("INVALID_SHEET_ID")
    credentials=Credentials.from_service_account_info(
        json.loads(os.environ["CASE247_SHEETS_SERVICE_ACCOUNT_JSON"]),
        scopes=["https://www.googleapis.com/auth/spreadsheets.readonly"])
    with AuthorizedSession(credentials) as session:
        response=session.get("https://sheets.googleapis.com/v4/spreadsheets/"+sid,
            params={"fields":"sheets(properties(title))"},timeout=30)
        response.raise_for_status()
        tabs={s["properties"]["title"] for s in response.json()["sheets"]}
        if not {"Rubrica","Farming","Passaparola","CASE247_Operazioni"}<=tabs:
            raise RuntimeError("ORIGINAL_CRM_SCHEMA_MISMATCH")
    return {"connection":"VERIFIED_READ_ONLY","sheets_writes":0,"publication_allowed":False}

def sync_preview(payload, ledger):
    if payload.get("test_mode") is not True or payload.get("dry_run") is not True:
        raise ValueError("TEST_ONLY")
    if payload.get("crm_written") is not False or payload.get("email_sent") is not False:
        raise ValueError("UNSAFE_RECEIPT")
    event=payload.get("event_id")
    if not isinstance(event,str) or not 8<=len(event)<=100:
        raise ValueError("EVENT_ID_REQUIRED")
    key=hashlib.sha256(event.encode()).hexdigest()
    configured=bool(os.getenv("CASE247_SHEETS_ID") and os.getenv("CASE247_SHEETS_SERVICE_ACCOUNT_JSON"))
    with sqlite3.connect(ledger) as db:
        db.execute("CREATE TABLE IF NOT EXISTS dry_receipts (event_hash TEXT PRIMARY KEY)")
        cur=db.execute("INSERT OR IGNORE INTO dry_receipts VALUES (?)",(key,))
        duplicate=cur.rowcount==0
    return {"event_hash":key,"duplicate":duplicate,"status":"SIMULATED",
            "test_marker":"[TEST_CASE247_IGNORE]","publication_allowed":False,
            "sheets_credentials_configured":configured,"sheets_writes":0,"email_sent":False}

if __name__=="__main__":
    p=argparse.ArgumentParser()
    p.add_argument("receipt",type=Path)
    p.add_argument("--ledger",type=Path,required=True)
    p.add_argument("--verify-sheets",action="store_true")
    a=p.parse_args()
    result=sync_preview(json.loads(a.receipt.read_text(encoding="utf-8")),a.ledger)
    if a.verify_sheets:result.update(verify_sheets_connection())
    print(json.dumps(result))
