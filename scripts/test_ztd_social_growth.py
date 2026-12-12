import os,unittest,json
from unittest.mock import patch
os.environ.setdefault('GITHUB_REPOSITORY','test/repo')
os.environ.setdefault('GH_TOKEN','test-only')
import ztd_social_growth as g
class Growth(unittest.TestCase):
    def setUp(self):
        self.cfg=json.loads(g.CFG.read_text());self.ch=self.cfg['channels'][0]
    def test_exact_targets(self):
        g.validate(self.cfg)
        self.cfg['channels'].pop()
        with self.assertRaises(g.c.Block):g.validate(self.cfg)
    def test_zero_is_valid(self):
        with patch.object(g.c,'graph',return_value={'id':self.ch['id'],'followers_count':0}) as call:
            row=g.measure(self.ch,'test')
        self.assertEqual(row['followers'],0)
        self.assertEqual(call.call_args.args[1],self.ch['id']+'?fields=id%2Cfollowers_count')
        self.assertEqual(len(call.call_args.args),2)
    def test_unknown_not_zero(self):
        for val in (None,-1,False,'0'):
            with patch.object(g.c,'graph',return_value={'id':self.ch['id'],'followers_count':val}):
                self.assertIsNone(g.measure(self.ch,'test')['followers'])
    def test_wrong_identity(self):
        with patch.object(g.c,'graph',return_value={'id':'wrong','followers_count':20}):
            self.assertIsNone(g.measure(self.ch,'test')['followers'])
    def test_read_failure(self):
        with patch.object(g.c,'graph',side_effect=g.c.Block('TEST_FAILURE')):
            self.assertIsNone(g.measure(self.ch,'test')['followers'])
    def test_preserve_verified_count(self):
        self.assertEqual(g.merge({'2026-12-12':{'1':{'id':'1','followers':4}}},'2026-12-12',[{'id':'1','followers':None,'status':'ERROR'}])['2026-12-12']['1']['followers'],4)
    def test_confirmed_posts_only(self):
        ledger={'campaigns':{'2026-12-12-08':{'rows':{'1':{'stato':'PUBBLICATO','post_id':'123','permalink':'https://example.com'}}},'2026-12-12-10':{'rows':{'1':{'stato':'PRONTO'}}},'2026-12-11-08':{'rows':{'1':{'stato':'PUBBLICATO','post_id':'456','permalink':'https://example.com'}}}}}
        self.assertEqual(g.published(ledger,'2026-12-12',['1','2']),{'1':1,'2':0})
if __name__=='__main__':unittest.main()
