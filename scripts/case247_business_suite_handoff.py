#!/usr/bin/env python3
"""Build a local, non-publishing Meta Business Suite handoff for the Rome date."""
import argparse
import datetime as dt
import json
import shutil
import tempfile
from pathlib import Path
from zoneinfo import ZoneInfo

ROOT = Path(__file__).resolve().parents[1]
REL = Path("campagne/case247/auto-feed")
SUITE = "https://business.facebook.com/latest/home?business_id=29413947171568227&asset_id=1402024242991896"
TZ = ZoneInfo("Europe/Rome")


def read(path):
    return json.loads(path.read_text(encoding="utf-8"))


def build(root, out, day):
    out.mkdir(parents=True, exist_ok=True)
    source = root / REL / "queue" / (day + ".json")
    report = {"date_rome": day, "provider": "META_BUSINESS_SUITE",
              "business_suite_url": SUITE, "facebook_page_id_configured": "1402024242991896",
              "instagram_user_id_configured": "17841415827906266",
              "account_access_verified": False, "published": False,
              "state": "NO_CURRENT_DAILY_QUEUE", "items": []}
    if source.is_file():
        q = read(source)
        if q.get("date") != day:
            raise ValueError("Queue date mismatch")
        if q.get("state") != "QUEUED_NOT_PUBLISHED" or q.get("external_post_id"):
            report["state"] = "ALREADY_ATTEMPTED_OR_NOT_ELIGIBLE"
        else:
            caption = q.get("caption")
            files = q.get("files")
            fmt = q.get("format")
            expected = 1 if fmt == "post" else 5 if fmt == "carousel" else 0
            if not isinstance(caption, str) or not caption.strip():
                raise ValueError("Missing caption")
            if not expected or not isinstance(files, list) or len(files) != expected or len(set(files)) != expected:
                raise ValueError("Invalid media list")
            folder = (root / REL / "ready" / day).resolve()
            assets = []
            for name in files:
                p = (root / name).resolve()
                if p.parent != folder or p.suffix.lower() != ".jpg" or not p.is_file():
                    raise ValueError("Unexpected or missing media")
                if p.read_bytes()[:2] != bytes.fromhex("ffd8"):
                    raise ValueError("Invalid JPEG")
                assets.append(p)
            dest = out / day
            dest.mkdir(exist_ok=True)
            for p in assets:
                shutil.copyfile(p, dest / p.name)
            (dest / "caption.txt").write_text(caption, encoding="utf-8")
            report["state"] = "READY_FOR_ASSISTED_REVIEW_NOT_PUBLISHED"
            report["items"].append({"content_id": "CASE247-DAILY-" + day,
                                    "platforms": ["facebook", "instagram"],
                                    "format": fmt, "selection_mode": q.get("selection_mode"),
                                    "requested_schedule_rome": q.get("scheduled_at_rome"),
                                    "media": [day + "/" + p.name for p in assets],
                                    "caption_file": day + "/caption.txt",
                                    "requires_planner_duplicate_check": True,
                                    "requires_operator_confirmation": True})
    (out / "diagnostic.json").write_text(json.dumps(report, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    (out / "ISTRUZIONI.txt").write_text(
        "CASE247 — Meta Business Suite\n" + SUITE + "\n"
        "Nessun contenuto è stato inviato o programmato da questo motore.\n"
        "Verificare nel Planner i due account configurati e cercare eventuali duplicati.\n"
        "Controllare la bozza e gli asset, quindi selezionare solo Facebook e Instagram autorizzati.\n"
        "Se l'orario indicato è trascorso, scegliere esplicitamente un nuovo orario futuro.\n"
        "Non ricaricare materiale se già pubblicato o programmato. Registrare gli ID/link reali.\n"
        "Stato: " + report["state"] + "\n", encoding="utf-8")
    return report


def self_test():
    with tempfile.TemporaryDirectory() as td:
        root = Path(td)
        day = "2026-12-11"
        out = root / "out"
        assert build(root, out, day)["state"] == "NO_CURRENT_DAILY_QUEUE"
        queue = root / REL / "queue"
        queue.mkdir(parents=True)
        folder = root / REL / "ready" / day
        folder.mkdir(parents=True)
        p = folder / "post.jpg"
        p.write_bytes(bytes.fromhex("ffd8ffd9"))
        q = {"date": day, "state": "QUEUED_NOT_PUBLISHED", "caption": "Test",
             "format": "post", "files": [p.relative_to(root).as_posix()]}
        f = queue / (day + ".json")
        f.write_text(json.dumps(q))
        result = build(root, out, day)
        assert not result["published"] and len(result["items"]) == 1
        assert (out / day / "post.jpg").is_file()
        q["external_post_id"] = "123"
        f.write_text(json.dumps(q))
        assert not build(root, root / "out2", day)["items"]
        q["external_post_id"] = None
        q["files"] = ["outside.jpg"]
        f.write_text(json.dumps(q))
        try:
            build(root, root / "out3", day)
        except ValueError:
            pass
        else:
            raise AssertionError("Unsafe path accepted")
        assert not build(root, root / "out4", "2026-12-12")["items"]
    print("Handoff self-test OK")


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--self-test", action="store_true")
    args = ap.parse_args()
    if args.self_test:
        self_test()
    else:
        print(json.dumps(build(ROOT, ROOT / "business-suite-handoff", dt.datetime.now(TZ).date().isoformat()), ensure_ascii=False))
