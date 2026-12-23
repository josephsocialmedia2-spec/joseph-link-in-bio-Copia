import datetime as dt, hashlib, io, json, os, unittest
from unittest.mock import patch
from PIL import Image
os.environ.setdefault('GITHUB_REPOSITORY','test/repo')
os.environ.setdefault('GH_TOKEN','test-only')
import case247_autopilot_asset as a
import case247_eight_slots as e
import case247_cloud as c
from case247_territorial_engine import bind_qa_asset

NOW=dt.datetime(2026,12,23,10,0,tzinfo=dt.timezone.utc)
SRC='https://cdn.shopify.com/s/files/1/0940/8662/7655/files/real.jpg'
URL='https://lasacraimmobiliare.it/products/casa-test'
MEDIA='https://josephsocialmedia2-spec.github.io/joseph-link-in-bio-Copia/campagne/case247/auto-feed/eight-assets/test.jpg'

def fixture():
    p={'id':123,'handle':'casa-test','title':'Casa test','variants':[{'available':True,'price':'125000.00'}],'images':[{'position':1,'src':SRC}]}
    q={'id':'123','town_id':'avigliana','url':URL,'price':125000,'location_status':'VERIFICATO_FONTE','availability_status':'AVAILABLE'}
    r={'id':'123','town_id':'avigliana','url':URL,'price':125000,'availability_status':'AVAILABLE','verified_by_agency':True,'verified_at':NOW.isoformat()}
    geo={i:{'lat':45.1,'lon':7.3,'bbox':[45.09,45.11,7.29,7.31]} for i in ('avigliana','almese','villar-dora')}
    towns=[{'id':i} for i in geo]
    return p,q,r,geo,towns

def product():
    p,_,r,_,_=fixture();return dict(a.design.first_photo(p),town_id='avigliana',verification='AGENCY_VERIFIED_CURRENT',availability_verified_at=r['verified_at'])

class AutopilotTests(unittest.TestCase):
    def test_strict_availability(self):
        p,q,r,g,t=fixture(); ph=a.design.first_photo(p)
        self.assertTrue(a.eligible(ph,p,q,r,NOW,t,g))
        for bad in [dict(r,verified_by_agency=False),dict(r,price=1),dict(r,id='99'),dict(r,verified_at='2026-12-19T10:00:00Z'),dict(r,availability_status='UNKNOWN')]:
            self.assertFalse(a.eligible(ph,p,q,bad,NOW,t,g))
        self.assertFalse(a.eligible(ph,p,dict(q,location_status='UNKNOWN'),r,NOW,t,g))
        self.assertFalse(a.eligible(ph,p,q,r,NOW,t[:2],g))
    def test_reject_negotiation_filename_and_description(self):
        p,q,r,g,t=fixture()
        for name in ['Casa_in_trattativa.png','Casaintrattativaconbannerrosso.png','CasaVenduta.jpeg']:
            bad=dict(p,images=[{'position':1,'src':SRC.replace('real.jpg',name)}]);self.assertIsNone(a.design.first_photo(bad))
        self.assertIsNone(a.design.first_photo(dict(p,body_html='<p>IMMOBILE IN TRATTATIVA</p>')))
        self.assertTrue(a.unavailable('Casaintrattativaconbannerrosso.png'))
    def test_empty_registry_fails_before_network(self):
        with patch.object(a.design,'live_inventory') as net:
            with self.assertRaisesRegex(c.Block,'NO_AGENCY_VERIFIED_LISTINGS'):
                a.choose_verified({'last_success_at':NOW.isoformat()},{'items':[]},[],{},NOW)
            net.assert_not_called()
    def test_render_qa_measures_actual_bytes_and_source(self):
        logo=Image.new('RGBA',(400,90),'#0A3678'); photo=Image.new('RGB',(800,600),'#D8E9FC')
        raw,qa=a.render_checked('Casa e territorio','Scegli una casa con spazi adatti alle tue necessità.','Scrivici per informazioni',photo,product(),logo)
        self.assertTrue(a.sha_ok(raw,qa));self.assertFalse(a.sha_ok(raw+b'0',qa))
        self.assertEqual(len(qa['sha256']),64); self.assertEqual(qa['sha256'],hashlib.sha256(raw).hexdigest())
        self.assertEqual(qa['source_image_url'],SRC);self.assertEqual(Image.open(io.BytesIO(raw)).size,(1080,1350))
        self.assertGreaterEqual(len(qa['text_boxes']),5)
        self.assertEqual(bind_qa_asset({},source_image_url=SRC,media_url=MEDIA,asset=qa)['media_url'],MEDIA)
        with self.assertRaises(ValueError):bind_qa_asset({},source_image_url=SRC,media_url=SRC,asset=qa)
        with self.assertRaises(ValueError):bind_qa_asset({},source_image_url=SRC,media_url=MEDIA,asset=dict(qa,status='BLOCKED'))
    def test_canary_selection_skips_all_attempted(self):
        cfg=json.loads(e.CFG.read_text()); day='2026-12-23';now=dt.datetime.fromisoformat(day+'T11:10:00+01:00')
        self.assertEqual([x['hour'] for x in e.canary_slots(cfg,now,{})],[8])
        attempted={day+'-08':{'rows':{c.FB:{'stato':'INTENT'}}}}
        self.assertEqual([x['hour'] for x in e.canary_slots(cfg,now,attempted)],[10])
    def test_canary_receipt_is_not_green_job(self):
        self.assertFalse(a.canary_receipt({'status':'success','run_id':'4'}))
        sha='a'*64; pid=c.FB+'_123';link='https://www.facebook.com/123/posts/456';key='2026-12-23-08'
        row={'stato':'PUBBLICATO','post_id':pid,'permalink':link,'intent_run_id':'5'}
        ledger={'autopilot_canary':{'status':'VERIFIED','date':'2026-12-23','campaign_key':key,'run_id':'5','post_id':pid,'permalink':link,'sha256':sha},'campaigns':{key:{'autopilot_candidate':True,'qa_asset':{'status':'PASS','sha256':sha},'rows':{c.FB:row}}}}
        self.assertTrue(a.canary_receipt(ledger,dt.date(2026,12,23)))
        self.assertEqual(e.autopilot_mode('schedule','legacy',True,ledger),'full')
        self.assertEqual(e.autopilot_mode('schedule','legacy',False,ledger),'legacy')
        row['stato']='INTENT';self.assertFalse(a.canary_receipt(ledger));
        with self.assertRaises(c.Block):e.autopilot_mode('schedule','legacy',True,ledger)
    def test_real_main_canary_calls_only_central_and_persists_receipt(self):
        import contextlib,copy
        class Frozen(dt.datetime):
            @classmethod
            def now(cls,tz=None):return dt.datetime.fromisoformat('2026-12-23T11:10:00+01:00').astimezone(tz) if tz else dt.datetime.fromisoformat('2026-12-23T11:10:00+01:00').replace(tzinfo=None)
        state={'campaigns':{}}
        p,q,r,g,t=fixture(); ph=product(); ph['availability_verified_at']=NOW.isoformat()
        original_json=e.json.loads
        # Only registry contents are replaced; the real config and actual render/QA run.
        original_read=e.Path.read_text
        saved=[]; calls=[]
        def read(path,*args,**kwargs):
            if path==e.VERIFIED:return json.dumps({'items':[r]})
            if path==e.CAT:return json.dumps({'last_success_at':NOW.isoformat(),'items':[q]})
            return original_read(path,*args,**kwargs)
        def write(path,data,sha):saved.append(copy.deepcopy(data));return 'new-sha'
        def publish(d,row,token,urls,save):
            # Provider fake ONLY for offline test; production uses f.publish and c.verify.
            calls.append(d['id']);row.update(stato='INTENT',intent_run_id=os.environ['GITHUB_RUN_ID']);save()
            row.update(stato='PUBBLICATO',post_id=(d['id']+'_123' if d['network']=='facebook' else '18123456789'),permalink=('https://www.facebook.com/'+d['id']+'/posts/123' if d['network']=='facebook' else 'https://www.instagram.com/p/TEST123/'),errore=None);save()
        with contextlib.ExitStack() as stack:
            stack.enter_context(patch.dict(os.environ,{'GITHUB_ACTIONS':'true','GITHUB_REPOSITORY':c.REPO,'GITHUB_REF':'refs/heads/main','GITHUB_EVENT_NAME':'workflow_dispatch','GITHUB_RUN_ID':'123','CASE247_DISPATCH_LIVE':'true','CASE247_AUTOPILOT_MODE':'canary','CASE247_AUTOPILOT_LIVE':'false','OTHER_B2B':'false','OTHER_TERRITORY':'false'},clear=False))
            stack.enter_context(patch.object(e.dt,'datetime',Frozen));stack.enter_context(patch.object(e.Path,'read_text',read));stack.enter_context(patch.object(e.old,'read',return_value=(state,'base-sha')));stack.enter_context(patch.object(e.old,'write',side_effect=write));stack.enter_context(patch.object(e.auto,'choose_verified',return_value=(ph,Image.new('RGB',(800,600),'white'))));stack.enter_context(patch.object(e.c,'system_page_tokens',return_value={id:'test-token' for id in (c.FB,'1369886826218533','1382063551667161','1501277173066343')}));stack.enter_context(patch.object(e.c,'identity'));stack.enter_context(patch.object(e,'asset_url',return_value=MEDIA));stack.enter_context(patch.object(e,'delivery_url',return_value=MEDIA));stack.enter_context(patch.object(e.f,'publish',side_effect=publish));stack.enter_context(patch.object(e.time,'sleep'));stack.enter_context(patch('builtins.print'));e.main()
        self.assertEqual(calls,[c.FB]);self.assertTrue(a.canary_receipt(state));self.assertTrue(any(x.get('campaigns',{}).get('2026-12-23-08',{}).get('rows',{}).get(c.FB,{}).get('stato')=='INTENT' for x in saved));self.assertEqual(sum(r.get('stato')=='PUBBLICATO' for r in state['campaigns']['2026-12-23-08']['rows'].values()),1)
        # Actual main in second invocation, same frozen campaign and verified receipt; no new slot/central write.
        state['autopilot_canary']['request_id']='test-canary-request-001'
        marker={'autopilot_extend':{'date':'2026-12-23','target_ids':list(set(a.CHANNELS)-{c.FB}),'campaign_key':'2026-12-23-08','canary_request_id':'test-canary-request-001','product_id':'123','request_id':'test-extension-request-001','issued_at':'2026-12-23T11:00:00+01:00','expires_local':'2026-12-23T11:45:00+01:00'}}
        with contextlib.ExitStack() as stack:
            stack.enter_context(patch.dict(os.environ,{'GITHUB_ACTIONS':'true','GITHUB_REPOSITORY':c.REPO,'GITHUB_REF':'refs/heads/main','GITHUB_EVENT_NAME':'push','GITHUB_RUN_ID':'124','CASE247_DISPATCH_LIVE':'false','CASE247_AUTOPILOT_MODE':'legacy','CASE247_AUTOPILOT_LIVE':'false','OTHER_B2B':'false','OTHER_TERRITORY':'false'},clear=False));stack.enter_context(patch.object(e.dt,'datetime',Frozen));stack.enter_context(patch.object(e.Path,'read_text',read));stack.enter_context(patch.object(e,'read_marker',return_value=marker));stack.enter_context(patch.object(e.old,'read',return_value=(state,'base-sha')));stack.enter_context(patch.object(e.old,'write',side_effect=write));stack.enter_context(patch.object(e.auto,'choose_verified',return_value=(ph,Image.new('RGB',(800,600),'white'))));stack.enter_context(patch.object(e.c,'system_page_tokens',return_value={id:'test-token' for id in (c.FB,'1369886826218533','1382063551667161','1501277173066343')}));stack.enter_context(patch.object(e.c,'identity'));stack.enter_context(patch.object(e,'asset_url',return_value=MEDIA));stack.enter_context(patch.object(e,'delivery_url',return_value=MEDIA));stack.enter_context(patch.object(e.f,'publish',side_effect=publish));stack.enter_context(patch.object(e.time,'sleep'));stack.enter_context(patch('builtins.print'));e.main()
        self.assertEqual(len(calls),5);self.assertEqual(calls.count(c.FB),1);self.assertEqual(len(state['campaigns']),1);self.assertEqual(state['autopilot_extension']['verified_channels'],5)

    def test_dated_marker_canary_is_only_push_current_day_and_target(self):
        now=dt.datetime.fromisoformat('2026-12-23T09:49:00+01:00')
        plan={'autopilot_canary':{'date':'2026-12-23','target':c.FB,'request_id':'20261223-canary-001','product_id':'123','issued_at':'2026-12-23T09:48:00+01:00','expires_local':'2026-12-23T10:40:00+01:00'}}
        self.assertEqual(e.canary_request(plan,now,'push')['target'],c.FB)
        self.assertIsNone(e.canary_request(plan,now,'schedule'))
        self.assertIsNone(e.canary_request(plan,now+dt.timedelta(days=1),'push'))
        self.assertEqual(e.autopilot_mode('push','legacy',False,{},e.canary_request(plan,now,'push')),'canary')
        plan['autopilot_canary']['target']='999';self.assertIsNone(e.canary_request(plan,now,'push'))
    def test_canary_no_other_targets(self):
        # Single target at the real pipeline boundary; no isolated publisher.
        self.assertEqual(e.autopilot_mode('workflow_dispatch','canary',False,{}),'canary')
        self.assertEqual(e.autopilot_mode('push','canary',False,{}),'legacy')
        cfg=json.loads(e.CFG.read_text());self.assertEqual([x['id'] for x in cfg['channels'] if x['id']==c.FB],[c.FB])

if __name__=='__main__':unittest.main(verbosity=2)
