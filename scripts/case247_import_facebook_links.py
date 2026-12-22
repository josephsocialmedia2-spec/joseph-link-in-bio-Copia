"""Prepare Facebook URL candidates; never verify ownership or publish."""
import argparse
import json
import re
from pathlib import Path
from urllib.parse import urlsplit, parse_qs

def normalize(url):
    p = urlsplit(url.strip())
    if p.scheme != "https" or p.netloc.lower() not in {"facebook.com", "www.facebook.com", "m.facebook.com"}:
        raise ValueError("Expected HTTPS Facebook page URL")
    path = p.path.strip("/")
    if path == "profile.php":
        ids = parse_qs(p.query).get("id", [])
        if len(ids) != 1 or not ids[0].isdigit():
            raise ValueError("Invalid public profile ID")
        return "https://www.facebook.com/profile.php?id=" + ids[0]
    if not re.fullmatch(r"[A-Za-z0-9.]+", path) or path.lower() in {"groups", "share", "reel", "watch", "login", "events", "marketplace"}:
        raise ValueError("Expected direct page URL")
    return "https://www.facebook.com/" + path.lower()

def prepare(registry, rows):
    towns = {t["town_id"]: t for t in registry["towns"]}
    known = {}
    for town, fb in [("central", registry["central"]["facebook"])] + [(k, v["facebook"]) for k,v in towns.items()]:
        if fb.get("url"):
            known[normalize(fb["url"])] = town
    result = {}
    for row in rows:
        town = row["town_id"]
        if town not in towns:
            raise ValueError("Unknown town: " + town)
        url = normalize(row["url"])
        if url in known and known[url] != town:
            raise ValueError("URL assigned to another town")
        if towns[town]["facebook"]["status"] == "verified":
            if known.get(url) == town:
                continue
            raise ValueError("Cannot replace verified page")
        if town in result and result[town]["url"] != url:
            raise ValueError("Conflicting URLs for town")
        known[url] = town
        result[town] = {"town_id": town, "url": url, "provider_id": None,
                        "status": "pending_verification", "publishing_enabled": False}
    return {"publication_allowed": False, "candidates": list(result.values())}

if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("input", type=Path, help="JSON array of town_id and url")
    parser.add_argument("--registry", type=Path, default=Path(__file__).resolve().parents[1] / "config/case247-territorial-social-setup.json")
    args = parser.parse_args()
    print(json.dumps(prepare(json.loads(args.registry.read_text(encoding="utf-8")),
                             json.loads(args.input.read_text(encoding="utf-8"))), indent=2))
