import os,datetime as dt,json,unittest
from unittest.mock import patch
os.environ.setdefault('GITHUB_REPOSITORY','test/repo')
os.environ.setdefault('GH_TOKEN','test-only')
import case247_eight_slots as e
class Safety(unittest.TestCase):
    def setUp(self):self.cfg=json.loads(e.CFG.read_text())
    def test_schedule(self):
        e.validate(self.cfg)
        self.assertEqual(e.slot_for(self.cfg,dt.datetime(2026,12,13,8))['hour'],8)
        self.assertIsNone(e.slot_for(self.cfg,dt.datetime(2026,12,13,9)))
    def test_28_days(self):
        start=dt.date.fromisoformat(self.cfg['start_date'])
        all_captions=set()
        for i in range(28):
            for slot in self.cfg['slots']:
                key,title,body,angle,plan=e.build(self.cfg,slot,start+dt.timedelta(days=i))
                self.assertEqual(len(plan),5)
                for d in plan:
                    k=(d['id'],d['caption'])
                    self.assertNotIn(k,all_captions);all_captions.add(k)
                self.assertTrue(e.render(title,body,angle,slot['label']).startswith(b'\xff\xd8'))
        with self.assertRaises(e.c.Block):e.index(self.cfg,start+dt.timedelta(days=28))
    def test_catalogue_no_invented_listing(self):
        slot=self.cfg['slots'][0]
        *_,plan=e.build(self.cfg,slot,dt.date.fromisoformat(self.cfg['start_date']))
        self.assertTrue(all('da confermare' in d['caption'] and self.cfg['catalog_url'] in d['caption'] for d in plan))
    def test_exact_five(self):
        self.cfg['channels'].pop()
        with self.assertRaises(e.c.Block):e.validate(self.cfg)
    def test_count_requires_proof(self):
        self.assertEqual(e.count({'a':{'stato':'PUBBLICATO','post_id':'123'},'b':{'stato':'PUBBLICATO','post_id':'124','permalink':'https://facebook.com/p'}}),1)
    def test_delivery_public_fallback(self):
        url=e.old.MEDIA+e.ASSETS+'demo.jpg'
        with patch.object(e,'public_ready',side_effect=[False,True]):
            self.assertEqual(e.delivery_url(url,b'jpeg'),'https://raw.githubusercontent.com/'+e.c.REPO+'/main/'+e.ASSETS+'demo.jpg')
        with patch.object(e,'public_ready',return_value=False):
            self.assertIsNone(e.delivery_url(url,b'jpeg'))
        with self.assertRaises(e.c.Block):e.delivery_url('https://unrelated.invalid/demo.jpg',b'jpeg')
if __name__=='__main__':unittest.main()
