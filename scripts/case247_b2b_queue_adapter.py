"""Strict adapter: only explicitly approved daily CASE247 content from 2026-12-11."""
import datetime as dt
import json
from pathlib import Path
from zoneinfo import ZoneInfo

ROOT = Path(__file__).resolve().parents[1]
REL = Path("campagne/case247/auto-feed")
CUTOFF = dt.date(2026, 12, 11)
TZ = ZoneInfo("Europe/Rome")


def adapt(root=ROOT):
    jobs, excluded = [], {}
    scanned = 0
    for p in sorted((root / REL / "queue").glob("*.json")):
        try:
            day = dt.date.fromisoformat(p.stem)
        except ValueError:
            continue
        if day < CUTOFF or p.stem != day.isoformat():
            continue  # never open a legacy file
        scanned += 1
        q = json.loads(p.read_text(encoding="utf-8"))
        def skip(reason):
            excluded[day.isoformat()] = reason
        if not isinstance(q, dict) or q.get("date") != day.isoformat():
            skip("DATE_MISMATCH")
            continue
        if q.get("approved") is not True or q.get("meta_publish_enabled") is not True or not isinstance(q.get("approval"), str) or not q["approval"].strip():
            skip("EXPLICIT_APPROVAL_REQUIRED")
            continue
        if q.get("state") != "QUEUED_NOT_PUBLISHED" or any(q.get(k) for k in ("external_post_id", "permalink", "external_post_ids", "metricool_draft_id", "metricool_uuid", "metricool_status", "scheduled_external_id")):
            skip("EXTERNAL_OR_ATTEMPTED")
            continue
        if q.get("brand") != "CASE IN PUBBLICITÀ 24/7" or q.get("audience") not in ("privati", "aziende"):
            skip("BRAND_OR_AUDIENCE_INVALID")
            continue
        if q.get("platforms") != ["facebook", "instagram"] and q.get("platforms") != ["instagram", "facebook"]:
            skip("EXPLICIT_BOTH_PLATFORMS_REQUIRED")
            continue
        try:
            scheduled = dt.datetime.fromisoformat(q["scheduled_at_rome"])
            if scheduled.tzinfo is None:
                scheduled = scheduled.replace(tzinfo=TZ)
            local = scheduled.astimezone(TZ)
            if local.date() != day or local.utcoffset() != scheduled.utcoffset():
                raise ValueError("Rome schedule mismatch")
        except (ValueError, KeyError, TypeError):
            skip("SCHEDULE_INVALID")
            continue
        fmt, media, caption = q.get("format"), q.get("files"), q.get("caption")
        count = 1 if fmt == "post" else 5 if fmt == "carousel" else 0
        if not count or not isinstance(media, list) or len(media) != count or not all(isinstance(s, str) for s in media) or len(set(media)) != count or not isinstance(caption, str) or not caption.strip():
            skip("INVALID_PAYLOAD")
            continue
        expected = ["post.jpg"] if fmt == "post" else [f"slide-{i:02d}.jpg" for i in range(1, 6)]
        expected_paths = [(REL / "ready" / day.isoformat() / name).as_posix() for name in expected]
        if media != expected_paths:
            skip("MEDIA_PATH_OR_ORDER_INVALID")
            continue
        folder = (root / REL / "ready" / day.isoformat()).resolve()
        if any((root / f).resolve().parent != folder or not (root / f).is_file() or (root / f).read_bytes()[:2] != bytes.fromhex("ffd8") for f in media):
            skip("LOCAL_MEDIA_INVALID")
            continue
        cid = "CASE247-DAILY-" + day.isoformat()
        for platform in ("facebook", "instagram"):
            jobs.append({"id": cid + "-" + platform, "content_id": cid, "platform": platform,
                         "audience": q["audience"], "approved": True, "approval": q["approval"],
                         "queue_enabled": True, "scheduled_at_local": local.isoformat(),
                         "caption": caption, "format": fmt, "media_jpeg": media[0],
                         "media_files": media, "source_queue": p.relative_to(root).as_posix()})
    return {"jobs": jobs, "meta_enabled": bool(jobs), "no_automatic_meta_publish": not bool(jobs),
            "source": "auto-feed", "cutoff": CUTOFF.isoformat(), "scanned_daily_files": scanned,
            "excluded_daily_files": excluded}
