import os,unittest,datetime as dt,copy
os.environ.setdefault('GITHUB_REPOSITORY','test/repo')
os.environ.setdefault('GH_TOKEN','test-only')
from case247_b2b_publish import eligible
class Safety(unittest.TestCase):
 def setUp(self):
  self.now=dt.datetime(2026,11,3,19,10,tzinfo=dt.timezone.utc)
  self.j={'id':'x-facebook','content_id':'x','platform':'facebook','approved':True,'audience':'aziende','scheduled_at_local':'2026-11-03T20:00:00+01:00'}
 def select(self,j=None,records=None,mode='due',cid=''):
  return eligible({'jobs':[j or self.j]},records or {},self.now,mode,cid)
 def test_due(self):self.assertEqual(len(self.select()),1)
 def test_uncertain_attempt_blocks_retry(self):self.assertEqual(self.select(records={'x-facebook':{'status':'ATTEMPTED_VERIFY_BEFORE_RETRY'}}),[])
 def test_content_platform_duplicate(self):
  other=dict(self.j,id='other')
  with self.assertRaises(RuntimeError):eligible({'jobs':[self.j,other]}, {}, self.now)
 def test_changed_job_id_still_blocked(self):
  self.assertEqual(self.select(records={"old":{"content_id":"x","platform":"facebook"}}),[])
 def test_stale_manual_blocked(self):
  self.assertEqual(self.select(dict(self.j,scheduled_at_local="2026-11-02T20:00:00+01:00"),mode="next",cid="x"),[])
 def test_old_not_backfilled(self):self.assertEqual(self.select(dict(self.j,scheduled_at_local='2026-11-02T20:00:00+01:00')),[])
 def test_future_not_due(self):self.assertEqual(self.select(dict(self.j,scheduled_at_local='2026-11-04T20:00:00+01:00')),[])
 def test_recovery_explicit_only(self):
  old=dict(self.j,scheduled_at_local="2026-11-03T20:00:00+01:00",id="CASE247-009-facebook",content_id="CASE247-009")
  self.now=dt.datetime(2026,11,6,9,40,tzinfo=dt.timezone.utc)
  self.assertEqual(len(self.select(old,mode="recover",cid="CASE247-009")),1)
  self.assertEqual(self.select(old,mode="recover",cid="CASE247-012"),[])
  self.assertEqual(self.select(old,mode="recover",cid=""),[])
 def test_recovery_rejects_unapproved_ids(self):
  self.now=dt.datetime(2026,11,6,9,40,tzinfo=dt.timezone.utc)
  self.assertEqual(self.select(mode="recover",cid="x"),[])
 def test_recovery_rejects_prior_post(self):
  self.now=dt.datetime(2026,11,6,9,40,tzinfo=dt.timezone.utc)
  old=dict(self.j,id="CASE247-009-facebook",content_id="CASE247-009")
  self.assertEqual(self.select(old,records={"CASE247-009-facebook":{"status":"PUBLISHED"}},mode="recover",cid="CASE247-009"),[])
 def test_explicit_now_requires_id(self):
  self.assertEqual(self.select(mode='next'),[])
  self.assertEqual(len(self.select(mode='next',cid='x')),1)
 def test_unapproved_excluded(self):self.assertEqual(self.select(dict(self.j,approved=False)),[])
 def test_privati_supported(self):self.assertEqual(len(self.select(dict(self.j,audience='privati'))),1)
 def test_existing_meta_id_blocks(self):self.assertEqual(self.select(dict(self.j,external_post_id='123')),[])
 def test_summer_offset(self):
  with self.assertRaises(RuntimeError):self.select(dict(self.j,scheduled_at_local='2026-07-03T20:00:00+01:00'))
class RemoteSafety(unittest.TestCase):
 def setUp(self):
  self.job={"platform":"instagram","caption":"Test caption"}
 def test_match_blocks_republication(self):
  from unittest.mock import patch
  from case247_b2b_publish import remote_matches
  with patch('case247_b2b_publish.meta',return_value={"data":[{"id":"existing","caption":"Test  caption","permalink":"https://www.instagram.com/p/existing/"}]}):
   self.assertEqual(remote_matches(self.job,"123")[0]["external_post_id"],"existing")
 def test_cursor_does_not_replay_token_url(self):
  from unittest.mock import patch
  from case247_b2b_publish import remote_matches
  with patch('case247_b2b_publish.meta',side_effect=[{"data":[],"paging":{"next":"https://untrusted.invalid/?access_token=SECRET","cursors":{"after":"abc"}}},{"data":[]}]) as api:
   self.assertEqual(remote_matches(self.job,"123"),[])
   self.assertIn('after=abc',api.call_args.args[0]);self.assertNotIn('SECRET',api.call_args.args[0])
 def test_incomplete_history_blocks(self):
  from unittest.mock import patch
  from case247_b2b_publish import remote_matches
  with patch('case247_b2b_publish.meta',return_value={"data":[],"paging":{"next":"somewhere"}}):
   with self.assertRaises(RuntimeError):remote_matches(self.job,"123")
 def test_network_failure_blocks(self):
  from unittest.mock import patch
  from case247_b2b_publish import remote_matches
  with patch('case247_b2b_publish.meta',side_effect=RuntimeError('NETWORK_ERROR')):
   with self.assertRaises(RuntimeError):remote_matches(self.job,"123")
 def test_unknown_mode_blocked(self):
  with self.assertRaises(RuntimeError):eligible({"jobs":[]},{},dt.datetime.now(dt.timezone.utc),'typo')
 def test_future_calendar_is_unapproved(self):
  import json
  from pathlib import Path
  q=json.loads(Path('campagne/case247/editorial-queue/2026-11-07_2026-12-06/queue.json').read_text())
  self.assertEqual(len(q['jobs']),120)
  self.assertEqual(eligible(q,{},dt.datetime(2026,11,7,19,tzinfo=dt.timezone.utc)),[])
class FailureRecovery(unittest.TestCase):
 def test_uncertain_post_never_sent_twice(self):
  import case247_b2b_publish as pub
  from unittest.mock import patch
  from pathlib import Path
  import tempfile
  today=dt.datetime.now(dt.timezone.utc).astimezone(pub.ZoneInfo("Europe/Rome"))
  job={"id":"new-facebook","content_id":"new","platform":"facebook","audience":"aziende","approved":True,"queue_enabled":True,"scheduled_at_local":today.isoformat(),"caption":"approved text","media_jpeg":"campagne/case247/auto-feed/ready/test/a.jpg"}
  ledger={"records":{p:{"source":"meta_graph_api","status":"PUBLISHED","permalink":"https://example.test/old","platform":p,"target_id":target,"content_id":"old"} for p,target in (("facebook","page"),("instagram","ig"))}};posts=[]
  def read(path):return copy.deepcopy(ledger) if path==pub.L else {},'sha'
  def write(path,data,sha):
   if path==pub.L:ledger.update(copy.deepcopy(data))
   return 'next-sha'
  def meta(path,body=None):
   if body is not None:posts.append(path);raise RuntimeError('NETWORK_ERROR_AFTER_POST')
   if path.startswith('me?'):return {"id":"page"}
   if path.startswith('page?'):return {"id":"page","instagram_business_account":{"id":"ig"}}
   return {"id":"ig","username":"test"}
  env={"META_PAGE_ACCESS_TOKEN":"test-only","META_FACEBOOK_PAGE_ID":"page","META_INSTAGRAM_USER_ID":"ig","PUBLISH_MODE":"next","CONTENT_ID":"new","GITHUB_EVENT_NAME":"workflow_dispatch","DRY_RUN":"false","CASE247_B2B_DRY_RUN":"false","CASE247_B2B_SCHEDULE":"true"}
  with patch.dict(os.environ,env),patch.object(pub,'load_queues',return_value={"jobs":[job],"meta_enabled":True,"no_automatic_meta_publish":False}),patch.object(pub,'authenticate',return_value=('READY_TO_PUBLISH','test')),patch.object(pub,'read',side_effect=read),patch.object(pub,'write',side_effect=write),patch.object(pub,'meta',side_effect=meta),patch.object(pub,'verify_image',return_value='https://example.test/a.jpg'),patch.object(pub,'remote_matches',return_value=[]),patch.object(pub,'save_status'),patch('builtins.print'):
   with self.assertRaises(RuntimeError):pub.main()
   self.assertEqual(ledger['records'][job['id']]['status'],'ATTEMPTED_VERIFY_BEFORE_RETRY')
   with self.assertRaises(RuntimeError):pub.main()
  self.assertEqual(len(posts),1)
 def test_known_id_reconciled_without_post(self):
  import case247_b2b_publish as pub
  from unittest.mock import patch
  job={"id":"job","platform":"instagram"};records={"job":{"status":"PUBLISHED_UNVERIFIED","external_post_id":"123","target_id":"ig"}}
  with patch.dict(os.environ,{"META_INSTAGRAM_USER_ID":"ig"}),patch.object(pub,'remote_matches',return_value=[{"external_post_id":"123","permalink":"https://www.instagram.com/p/test/"}]),patch.object(pub,'write',return_value='new'),patch.object(pub,'meta') as api:
   self.assertEqual(pub.reconcile_known_posts([job],records,'old'),'new')
   self.assertEqual(records['job']['status'],'PUBLISHED');api.assert_not_called()
class CurrentQueueSafety(unittest.TestCase):
 def setUp(self):
  import tempfile
  from pathlib import Path
  self.tmp=tempfile.TemporaryDirectory();self.addCleanup(self.tmp.cleanup)
  self.root=Path(self.tmp.name)
  from case247_b2b_queue_adapter import REL
  self.rel=REL
  self.queue=self.root/REL/"queue";self.queue.mkdir(parents=True)
 def create(self,day="2026-12-11",fmt="post",**overrides):
  import json
  d=self.root/self.rel/"ready"/day;d.mkdir(parents=True,exist_ok=True)
  names=["post.jpg"] if fmt=="post" else [f"slide-{i:02d}.jpg" for i in range(1,6)]
  for name in names:(d/name).write_bytes(bytes.fromhex("ffd8ffd9"))
  q={"date":day,"brand":"CASE IN PUBBLICITÀ 24/7","format":fmt,"approved":True,"approval":"Owner explicit approval test","meta_publish_enabled":True,"platforms":["facebook","instagram"],"audience":"privati","state":"QUEUED_NOT_PUBLISHED","scheduled_at_rome":day+"T10:00:00","caption":"test","files":[(self.rel/"ready"/day/name).as_posix() for name in names]}
  q.update(overrides);(self.queue/(day+".json")).write_text(json.dumps(q));return q
 def adapt(self):
  from case247_b2b_queue_adapter import adapt
  return adapt(self.root)
 def test_legacy_not_even_parsed(self):
  (self.queue/"2026-12-09.json").write_text("invalid json")
  self.assertEqual(self.adapt()["scanned_daily_files"],0)
 def test_missing_approval(self):
  self.create(approved=False,selection_mode="MORNING_APPROVAL")
  self.assertEqual(self.adapt()["jobs"],[])
 def test_auto_fallback_not_approval(self):
  self.create(approval="",selection_mode="AUTOMATIC_FALLBACK")
  self.assertEqual(self.adapt()["jobs"],[])
 def test_disabled_queue(self):
  self.create(meta_publish_enabled=False)
  self.assertEqual(self.adapt()["jobs"],[])
 def test_valid_post_two_channels(self):
  self.create();jobs=self.adapt()["jobs"]
  self.assertEqual([j["platform"] for j in jobs],["facebook","instagram"])
  self.assertEqual(jobs[0]["scheduled_at_local"],"2026-12-11T10:00:00+01:00")
 def test_carousel_order(self):
  self.create(fmt="carousel");jobs=self.adapt()["jobs"]
  self.assertEqual(len(jobs[0]["media_files"]),5)
  self.assertTrue(jobs[0]["media_files"][-1].endswith("slide-05.jpg"))
 def test_existing_external_post(self):
  self.create(external_post_id="123");self.assertFalse(self.adapt()["jobs"])
 def test_metricool_excluded(self):
  self.create(metricool_status="SCHEDULED_AUTO_PUBLISH");self.assertFalse(self.adapt()["jobs"])
 def test_bad_path(self):
  self.create(files=["../../bad.jpg"]);self.assertFalse(self.adapt()["jobs"])
 def test_explicit_platforms(self):
  self.create(platforms=["facebook"]);self.assertFalse(self.adapt()["jobs"])
 def test_date_mismatch(self):
  self.create(scheduled_at_rome="2026-12-12T10:00:00");self.assertFalse(self.adapt()["jobs"])

class DiagnosticSafety(unittest.TestCase):
 def setUp(self):
  import case247_b2b_publish as pub
  from unittest.mock import patch
  self.pub=pub;self.patch=patch
  self.env={"CASE247_META_SYSTEM_USER_TOKEN":"","META_PAGE_ACCESS_TOKEN":"test-only","META_FACEBOOK_PAGE_ID":"page","META_INSTAGRAM_USER_ID":"ig"}
 def response(self,path,body=None):
  if body is not None:raise AssertionError("Unexpected write")
  if path=="me?fields=id":return {"id":"page"}
  if path.startswith("page?"):return {"id":"page","instagram_business_account":{"id":"ig"}}
  if path.startswith("ig?"):return {"id":"ig"}
  if path=="me/permissions":return {"data":[{"permission":p,"status":"granted"} for p in self.pub.REQUIRED_SCOPES]}
  return {"data":[]}
 def auth(self,response=None,**env):
  with self.patch.dict(os.environ,{**self.env,**env}),self.patch.object(self.pub,"meta",side_effect=response or self.response):return self.pub.authenticate()[0]
 def test_expired(self):
  def error(*a,**kw):raise RuntimeError("Meta API HTTP 401 META_CODE=190 META_SUBCODE=463 TOKEN_EXPIRED_OR_INVALID")
  self.assertEqual(self.auth(error),"TOKEN_EXPIRED")
 def test_missing(self):self.assertEqual(self.auth(META_PAGE_ACCESS_TOKEN=""),"TOKEN_MISSING")
 def test_mismatch(self):self.assertEqual(self.auth(lambda *a:{"id":"wrong"}),"ACCOUNT_MISMATCH")
 def test_unverified_permissions(self):
  def denied(path,body=None):return {"data":[]} if path=="me/permissions" else self.response(path,body)
  self.assertEqual(self.auth(denied),"PERMISSIONS_UNVERIFIED")
 def test_ready_read_only(self):self.assertEqual(self.auth(),"READY_TO_PUBLISH")
 def test_system_user_priority(self):
  import case247_cloud as cloud
  with self.patch.dict(os.environ,{**self.env,"CASE247_META_SYSTEM_USER_TOKEN":"mock-system"}),self.patch.object(cloud,"system_page_tokens",return_value={"page":"mock-derived"}) as derive,self.patch.object(cloud,"identity") as identity,self.patch.object(self.pub,"meta") as api:
   self.assertEqual(self.pub.authenticate()[0],"READY_TO_PUBLISH")
   derive.assert_called_once_with("mock-system",{"page"})
   identity.assert_called_once_with("mock-derived","page","ig")
   api.assert_not_called()
 def test_double_lock_and_push(self):
  with self.patch.dict(os.environ,{"DRY_RUN":"false","CASE247_B2B_SCHEDULE":"true","CASE247_B2B_DRY_RUN":"false","GITHUB_EVENT_NAME":"schedule"}):
   self.assertTrue(self.pub.live_authorized())
   for key,value in (("DRY_RUN","true"),("CASE247_B2B_SCHEDULE","false"),("CASE247_B2B_DRY_RUN","true"),("GITHUB_EVENT_NAME","push")):
    with self.patch.dict(os.environ,{key:value}):self.assertFalse(self.pub.live_authorized())
 def test_post_rejected_in_simulation(self):
  with self.patch.dict(os.environ,{"DRY_RUN":"true"}),self.patch.object(self.pub,"call") as call:
   with self.assertRaises(RuntimeError):self.pub.meta("page/photos",{"url":"test"})
   call.assert_not_called()
 def test_dry_run_no_ledger_write(self):
  with self.patch.dict(os.environ,{**self.env,"DRY_RUN":"true"}),self.patch.object(self.pub,"load_queues",return_value={"jobs":[]}),self.patch.object(self.pub,"read",return_value=({"records":{}},"sha")),self.patch.object(self.pub,"authenticate",return_value=("TOKEN_EXPIRED","test")),self.patch.object(self.pub,"write") as write,self.patch.object(self.pub,"save_status") as save,self.patch.object(self.pub,"meta") as meta,self.patch("builtins.print"):
   self.pub.main()
   self.assertEqual(save.call_args.args[0]["authentication"],"TOKEN_EXPIRED")
   self.assertFalse(save.call_args.args[0]["publication_allowed"])
   write.assert_not_called();meta.assert_not_called()
 def test_carousel_facebook(self):
  with self.patch.object(self.pub,"meta",side_effect=[{"id":"1"},{"id":"2"},{"id":"post"}]) as meta:
   r=self.pub.send_media({"platform":"facebook","caption":"caption"},["u1","u2"],"page","ig",{},lambda:None)
   self.assertEqual(r["id"],"post")
   self.assertEqual(meta.call_args.args[0],"page/feed")
   self.assertEqual(meta.call_args_list[0].args[1]["published"],"false")
 def test_carousel_instagram(self):
  with self.patch.object(self.pub,"meta",side_effect=[{"id":"1"},{"id":"2"},{"id":"parent"},{"id":"post"}]) as meta,self.patch.object(self.pub,"wait_container") as wait:
   r=self.pub.send_media({"platform":"instagram","caption":"caption"},["u1","u2"],"page","ig",{},lambda:None)
   self.assertEqual(r["id"],"post")
   self.assertEqual(meta.call_args_list[2].args[1]["children"],"1,2")
   self.assertEqual(wait.call_count,3)

if __name__=='__main__':unittest.main()

