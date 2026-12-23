#!/usr/bin/env python3
"""Approved B2B Meta image publisher. Fail closed and prevent automatic duplicates."""
# Preflight verification trigger: 2026-11-09 second token validation; push mode is always DRY_RUN=true.
import os,json,base64,re,datetime as dt,urllib.request,urllib.parse,urllib.error,time,socket
from zoneinfo import ZoneInfo
from pathlib import Path
from case247_b2b_queue_adapter import adapt, CUTOFF
L="campagne/case247/auto-feed/publish-ledger-b2b.json"
API="https://api.github.com/repos/"+os.environ["GITHUB_REPOSITORY"]+"/contents/"
GRAPH="https://graph.facebook.com/"+os.getenv("META_GRAPH_VERSION","v26.0")+"/"
MEDIA="https://josephsocialmedia2-spec.github.io/joseph-link-in-bio-Copia/"
GH=os.environ["GH_TOKEN"]
def call(url,method="GET",data=None,token=None,gh=False):
 h={"User-Agent":"case247-b2b/1.0"}
 if token:h["Authorization"]="Bearer "+token
 if data is not None:
  h["Content-Type"]="application/json" if gh else "application/x-www-form-urlencoded"
  data=json.dumps(data).encode() if gh else urllib.parse.urlencode(data).encode()
 try:
  with urllib.request.urlopen(urllib.request.Request(url,data=data,headers=h,method=method),timeout=30) as r:return json.load(r)
 except urllib.error.HTTPError as e:
  details=""
  if not gh:
   try:
    meta_error=json.loads(e.read()).get("error",{})
    code=meta_error.get("code")
    subcode=meta_error.get("error_subcode")
    if isinstance(code,int):details+=" META_CODE="+str(code)
    if isinstance(subcode,int):details+=" META_SUBCODE="+str(subcode)
    if code==190:details+=" TOKEN_EXPIRED_OR_INVALID"
   except (ValueError,AttributeError,TypeError):pass
  # Never log Meta messages, request URLs, tokens, or request bodies.
  raise RuntimeError(("GitHub" if gh else "Meta")+" API HTTP "+str(e.code)+details) from None
 except (urllib.error.URLError,TimeoutError,socket.timeout):
  raise RuntimeError(("GitHub" if gh else "Meta")+" NETWORK_ERROR_VERIFY_BEFORE_RETRY") from None
def read(path):
 try:
  r=call(API+urllib.parse.quote(path,safe="/"),token=GH,gh=True)
  sha=r["sha"]
  if not r.get('content'):
   if not re.fullmatch(r'[a-f0-9]{40}',sha):raise RuntimeError('INVALID_LEDGER_BLOB')
   r=call('https://api.github.com/repos/'+os.environ['GITHUB_REPOSITORY']+'/git/blobs/'+sha,token=GH,gh=True)
  if not r.get('content'):raise RuntimeError('LEDGER_NOT_READABLE')
  return json.loads(base64.b64decode(r["content"])),sha
 except RuntimeError as e:
  if str(e)=="GitHub API HTTP 404":return {},None
  raise
def write(path,data,sha):
 body={"message":"chore: record CASE247 B2B publication attempt","content":base64.b64encode((json.dumps(data,ensure_ascii=False,indent=2)+"\n").encode()).decode(),"branch":"main"}
 if sha:body["sha"]=sha
 return call(API+urllib.parse.quote(path,safe="/"),"PUT",body,GH,True)["content"]["sha"]
def live_authorized():
 return (os.getenv("DRY_RUN","true")=="false" and
         os.getenv("CASE247_B2B_SCHEDULE")=="true" and
         os.getenv("CASE247_B2B_DRY_RUN","true")=="false" and
         os.getenv("GITHUB_EVENT_NAME") in ("schedule","workflow_dispatch"))

def meta(path,body=None):
 if body is not None and not live_authorized():raise RuntimeError("Meta write locked")
 return call(GRAPH+path,"POST" if body is not None else "GET",body,os.environ["META_PAGE_ACCESS_TOKEN"])

REQUIRED_SCOPES={"pages_manage_posts","pages_read_engagement","instagram_basic","instagram_content_publish"}

def error_state(exc):
 detail=str(exc)
 if "META_CODE=190" in detail or "META_CODE=102" in detail:return "TOKEN_EXPIRED"
 return "PERMISSIONS_UNVERIFIED"

def authenticate():
 # Shared System User is authoritative when configured; never log derived tokens.
 system=os.getenv("CASE247_META_SYSTEM_USER_TOKEN")
 if system:
  import case247_cloud as cloud
  page=os.getenv("META_FACEBOOK_PAGE_ID")
  ig=os.getenv("META_INSTAGRAM_USER_ID")
  if not page or not ig:return "ACCOUNT_MISMATCH","Target IDs missing"
  try:
   derived=cloud.system_page_tokens(system,{page})[page]
   cloud.identity(derived,page,ig)
   os.environ["META_PAGE_ACCESS_TOKEN"]=derived
   return "READY_TO_PUBLISH","System User derived token; read-only identity and scopes verified"
  except cloud.Block as exc:
   return ("TOKEN_EXPIRED" if str(exc).startswith("TOKEN_EXPIRED_OR_INVALID") else "PERMISSIONS_UNVERIFIED"),str(exc)
 token=os.getenv("META_PAGE_ACCESS_TOKEN")
 page_id=os.getenv("META_FACEBOOK_PAGE_ID")
 ig_id=os.getenv("META_INSTAGRAM_USER_ID")
 if not token:return "TOKEN_MISSING","META_PAGE_ACCESS_TOKEN missing"
 if not page_id or not ig_id:return "ACCOUNT_MISMATCH","Target IDs missing"
 try:
  if meta("me?fields=id").get("id")!=page_id:return "ACCOUNT_MISMATCH","Page token identity mismatch"
  page=meta(page_id+"?fields=id,instagram_business_account")
  if page.get("id")!=page_id or (page.get("instagram_business_account") or {}).get("id")!=ig_id:return "ACCOUNT_MISMATCH","Linked account mismatch"
  if meta(ig_id+"?fields=id,username").get("id")!=ig_id:return "ACCOUNT_MISMATCH","Instagram identity mismatch"
 except RuntimeError as e:return error_state(e),str(e)
 # Do not infer publish permission from identity checks. Some Page tokens cannot
 # query /me/permissions; in that case fail closed without adding credentials.
 try:
  response=meta("me/permissions")
  entries=response.get("data")
  if not isinstance(entries,list):return "PERMISSIONS_UNVERIFIED","Scope response unavailable"
  scopes={x.get("permission") for x in entries if isinstance(x,dict) and x.get("status")=="granted"}
  missing=sorted(REQUIRED_SCOPES-scopes)
  if missing:return "PERMISSIONS_UNVERIFIED","Missing/unverified scopes: "+",".join(missing)
  if not isinstance(meta(page_id+"/published_posts?fields=id&limit=1").get("data"),list):return "PERMISSIONS_UNVERIFIED","Facebook read access unverified"
  if not isinstance(meta(ig_id+"/media?fields=id&limit=1").get("data"),list):return "PERMISSIONS_UNVERIFIED","Instagram read access unverified"
  if not isinstance(meta(ig_id+"/content_publishing_limit?fields=config,quota_usage").get("data"),list):return "PERMISSIONS_UNVERIFIED","Instagram publishing limit unavailable"
 except RuntimeError as e:return error_state(e),str(e)
 return "READY_TO_PUBLISH","Read-only identity, scopes and access checks passed; live write not tested"

def eligible(q, records, now, mode="due", content_id=""):
 jobs=q.get("jobs",[])
 ids=[j["id"] for j in jobs]
 if len(ids)!=len(set(ids)):raise RuntimeError("Duplicate job IDs")
 keys=[(j["content_id"],j["platform"]) for j in jobs]
 attempted={(r.get("content_id"),r.get("platform")) for r in records.values()}
 if len(keys)!=len(set(keys)):raise RuntimeError("Duplicate content/platform")
 if mode not in ("due","next","recover"):raise RuntimeError("Unknown publishing mode")
 result=[]
 for j in jobs:
  if j.get("approved") is not True or j.get("audience") not in ("aziende","privati") or j.get("platform") not in ("facebook","instagram"):continue
  if (j["content_id"],j["platform"]) in attempted:continue
  if j["id"] in records or j.get("external_post_id") or j.get("permalink"):continue
  scheduled=dt.datetime.fromisoformat(j["scheduled_at_local"])
  if scheduled.tzinfo is None:raise RuntimeError("Schedule must include timezone")
  local=scheduled.astimezone(ZoneInfo("Europe/Rome"))
  if local.utcoffset()!=scheduled.utcoffset():raise RuntimeError("Wrong Rome UTC offset")
  age=(now-scheduled.astimezone(dt.timezone.utc)).total_seconds()
  if mode=="recover":
   # Explicitly approved recovery, never automatic: closed allow-list.
   if not content_id or j["content_id"]!=content_id or content_id not in ("CASE247-009","CASE247-011","CASE247-012"):continue
  elif mode=="next":
   if local.date()!=now.astimezone(ZoneInfo("Europe/Rome")).date():continue
   if not content_id or j["content_id"]!=content_id:continue
  elif not 0<=age<=3600:continue
  result.append(j)
 return result

def verify_image(job):
 path=job.get("media_jpeg", "")
 if not path.startswith("campagne/case247/auto-feed/ready/") or ".." in path.split("/") or not path.endswith(".jpg"):raise RuntimeError("Invalid media path")
 if not Path(path).is_file() or Path(path).read_bytes()[:2]!=b"\xff\xd8":raise RuntimeError("JPEG missing from checkout")
 image=MEDIA+urllib.parse.quote(path,safe="/")
 with urllib.request.urlopen(image,timeout=30) as r:
  if r.status!=200 or r.read()!=Path(path).read_bytes():raise RuntimeError("Public JPEG unavailable")
 return image


def load_queues():
 return adapt()

def verify_media(job):
 return [verify_image(dict(job,media_jpeg=p)) for p in job.get("media_files",[job["media_jpeg"]])]

def wait_container(cid):
 for _ in range(10):
  state=meta(cid+"?fields=status_code").get("status_code")
  if state=="FINISHED":return
  if state in ("ERROR","EXPIRED"):raise RuntimeError("Instagram container "+state)
  time.sleep(3)
 raise RuntimeError("Instagram container not ready; verify before retry")

def send_media(job,urls,page_id,ig_id,record,checkpoint):
 if job["platform"]=="facebook":
  if len(urls)==1:return meta(page_id+"/photos",{"url":urls[0],"caption":job["caption"],"published":"true"})
  attached=[]
  for url in urls:
   photo=meta(page_id+"/photos",{"url":url,"published":"false"})
   attached.append({"media_fbid":photo["id"]})
   record["attached_media"]=attached.copy()
   checkpoint()
  return meta(page_id+"/feed",{"message":job["caption"],"attached_media":json.dumps(attached),"published":"true"})
 if len(urls)==1:
  container=meta(ig_id+"/media",{"image_url":urls[0],"caption":job["caption"]})
 else:
  children=[]
  for url in urls:
   child=meta(ig_id+"/media",{"image_url":url,"is_carousel_item":"true"})["id"]
   children.append(child);record["child_container_ids"]=children.copy();checkpoint()
   wait_container(child)
  container=meta(ig_id+"/media",{"media_type":"CAROUSEL","children":",".join(children),"caption":job["caption"]})
 record["container_id"]=container["id"];checkpoint()
 wait_container(container["id"])
 return meta(ig_id+"/media_publish",{"creation_id":container["id"]})

def remote_matches(job,target):
 """Read complete account history before write; ambiguous caption matches block posting.
 Do not follow paging.next: it can contain credentials. Use only opaque cursors.
 """
 facebook=job["platform"]=="facebook"
 edge="published_posts" if facebook else "media"
 fields="id,message,permalink_url,full_picture" if facebook else "id,caption,permalink,media_url"
 path=target+"/"+edge+"?"+urllib.parse.urlencode({"fields":fields,"limit":100})
 matches=[];cursor=None;seen=set()
 normalize=lambda x:" ".join((x or "").split())
 for _ in range(100):
  response=meta(path+("&after="+urllib.parse.quote(cursor,safe="") if cursor else ""))
  if not isinstance(response.get("data"),list):raise RuntimeError("Invalid Meta history response")
  for post in response["data"]:
   if normalize(post.get("message" if facebook else "caption"))==normalize(job["caption"]):
    matches.append({"external_post_id":post.get("id"),"permalink":post.get("permalink_url" if facebook else "permalink"),"image_comparison":"REQUIRES_REVIEW_META_REENCODES_IMAGES"})
  paging=response.get("paging",{})
  if not paging.get("next"):return matches
  cursor=paging.get("cursors",{}).get("after")
  if not cursor or cursor in seen:raise RuntimeError("Incomplete Meta history; publishing blocked")
  seen.add(cursor)
 raise RuntimeError("Meta history pagination limit; publishing blocked")

def reconcile_known_posts(jobs,records,sha):
 """Read-only reconciliation of uncertain writes, never repeat a POST."""
 by_id={j["id"]:j for j in jobs}
 for jid,record in records.items():
  if record.get("status")!="PUBLISHED_UNVERIFIED" or not record.get("external_post_id") or jid not in by_id:continue
  job=by_id[jid]
  expected=os.getenv("META_FACEBOOK_PAGE_ID" if job["platform"]=="facebook" else "META_INSTAGRAM_USER_ID")
  if not expected or record.get("target_id")!=expected:continue
  matches=remote_matches(job,expected)
  matched=next((m for m in matches if str(m.get("external_post_id"))==str(record["external_post_id"]) and m.get("permalink")),None)
  if matched:
   record.update(status="PUBLISHED",permalink=matched["permalink"],verified_at_utc=dt.datetime.now(dt.timezone.utc).isoformat())
   sha=write(L,{"schema_version":1,"records":records},sha)
 return sha

def save_status(report,records):
 report["records"]=records
 report["checked_at_utc"]=dt.datetime.now(dt.timezone.utc).isoformat()
 Path("b2b-diagnostic.json").write_text(json.dumps(report,indent=2))
 _,status_sha=read("campagne/case247/auto-feed/b2b-status.json")
 write("campagne/case247/auto-feed/b2b-status.json",report,status_sha)

def main():
 q=load_queues(); ledger,sha=read(L); records=ledger.get("records",{})
 now=dt.datetime.now(dt.timezone.utc)
 mode=os.getenv("PUBLISH_MODE","due")
 if mode not in ("due","next"):raise RuntimeError("Legacy recovery disabled")
 jobs=eligible(q,records,now,mode,os.getenv("CONTENT_ID",""))
 all_b2b=q.get("jobs",[])
 auth,detail=authenticate()
 missing=[k for k in ("META_PAGE_ACCESS_TOKEN","META_FACEBOOK_PAGE_ID","META_INSTAGRAM_USER_ID") if not os.getenv(k)]
 report={"checked_at_utc":now.isoformat(),"approved_jobs":len(all_b2b),"eligible_jobs":len(jobs),
         "missing_configuration":missing,"mode":mode,"dry_run":not live_authorized(),
         "queue_enabled":q.get("meta_enabled") is True and q.get("no_automatic_meta_publish") is False,
         "schedule_requested":os.getenv("CASE247_B2B_SCHEDULE")=="true",
         "repository_dry_run_lock":os.getenv("CASE247_B2B_DRY_RUN","true")!="false",
         "authentication":auth,"authentication_detail":detail,
         "queue_source":"auto-feed","cutoff":CUTOFF.isoformat(),
         "scanned_daily_files":q.get("scanned_daily_files",0),
         "excluded_daily_files":q.get("excluded_daily_files",{}),
         "pending_jobs":len(q.get("excluded_daily_files",{}))*2,
         "media_checks":{},"meta_write_attempted":False}
 for job in jobs:
  try:verify_media(job);report["media_checks"][job["id"]]="AVAILABLE"
  except Exception:report["media_checks"][job["id"]]="UNAVAILABLE"
 channels={}
 for r in records.values():
  target=os.getenv("META_FACEBOOK_PAGE_ID" if r.get("platform")=="facebook" else "META_INSTAGRAM_USER_ID")
  if r.get("source")=="meta_graph_api" and r.get("status")=="PUBLISHED" and r.get("permalink") and target and r.get("target_id")==target:
   channels.setdefault(r.get("content_id"),set()).add(r.get("platform"))
 pilot_verified=any(pair=={"facebook","instagram"} for pair in channels.values())
 report["historical_two_channel_pilot_verified"]=pilot_verified
 report["ready_for_live"]=bool(auth=="READY_TO_PUBLISH" and report["queue_enabled"] and jobs and pilot_verified and all(report["media_checks"].get(j["id"])=="AVAILABLE" for j in jobs))
 report["publication_allowed"]=bool(live_authorized() and report["ready_for_live"])
 save_status(report,records)
 print(json.dumps(report,indent=2))
 if not live_authorized():
  print("DRY RUN:",auth,"; no Meta writes")
  return
 if not report["ready_for_live"]:raise RuntimeError("Live preflight blocked")
 if not jobs:return
 sha=reconcile_known_posts(q["jobs"],records,sha)
 jobs=eligible(q,records,now,mode,os.getenv("CONTENT_ID",""))
 if not jobs:return
 cid=min(jobs,key=lambda j:j["scheduled_at_local"])["content_id"]
 jobs=[j for j in jobs if j["content_id"]==cid]
 print("Selected",cid,[j["platform"] for j in jobs])
 missing=[k for k in ("META_PAGE_ACCESS_TOKEN","META_FACEBOOK_PAGE_ID","META_INSTAGRAM_USER_ID") if not os.getenv(k)]
 if missing:raise RuntimeError("Meta configuration missing: "+", ".join(missing))
 page_id=os.environ["META_FACEBOOK_PAGE_ID"];ig_id=os.environ["META_INSTAGRAM_USER_ID"]
 page=meta(page_id+"?fields=id,instagram_business_account")
 if page.get("id")!=page_id or page.get("instagram_business_account",{}).get("id")!=ig_id:raise RuntimeError("Meta account mismatch")
 for job in jobs:
  jid=job["id"]; urls=verify_media(job)
  identity={"source":"meta_graph_api","platform":job["platform"],"content_id":job["content_id"],"target_id":page_id if job["platform"]=="facebook" else ig_id}
  matches=remote_matches(job,identity["target_id"])
  if matches:
   records[jid]={**identity,"status":"REMOTE_MATCH_REQUIRES_REVIEW","matches":matches,"at_utc":dt.datetime.now(dt.timezone.utc).isoformat()}
   sha=write(L,{"schema_version":1,"records":records},sha)
   save_status(report,records)
   print("Existing Meta content detected; blocked duplicate",jid)
   continue
  records[jid]={**identity,"status":"ATTEMPTED_VERIFY_BEFORE_RETRY","at_utc":dt.datetime.now(dt.timezone.utc).isoformat(),"external_post_id":None}
  sha=write(L,{"schema_version":1,"records":records},sha)
  try:
   def checkpoint():
    nonlocal sha
    sha=write(L,{"schema_version":1,"records":records},sha)
   report["meta_write_attempted"]=True
   response=send_media(job,urls,page_id,ig_id,records[jid],checkpoint)
   postid=response.get("post_id") or response.get("id")
   if not postid:raise RuntimeError("Missing Meta post ID")
   records[jid].update({"status":"PUBLISHED_UNVERIFIED","at_utc":dt.datetime.now(dt.timezone.utc).isoformat(),"external_post_id":postid})
   sha=write(L,{"schema_version":1,"records":records},sha)
   field="permalink_url" if job["platform"]=="facebook" else "permalink"
   check=meta(str(postid)+"?fields=id,"+field)
   if str(check.get("id"))!=str(postid) or not check.get(field):raise RuntimeError("Published post could not be verified")
   records[jid].update(status="PUBLISHED",permalink=check[field])
   sha=write(L,{"schema_version":1,"records":records},sha)
   print("PUBLISHED",jid,postid)
  except Exception as e:
   print("VERIFY MANUALLY before retry",jid,type(e).__name__)
   raise
  finally:
   save_status(report,records)
if __name__=="__main__":main()
