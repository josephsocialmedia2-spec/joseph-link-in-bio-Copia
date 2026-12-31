import unittest
from test_ztd_sophia_engine import fixture,NOW
from ztd_sophia_metrics import results,metric_values
class Metrics(unittest.TestCase):
    def test_no_invented_metrics(self):
        rows=results(fixture(),NOW);self.assertEqual(len(rows),217);self.assertTrue(all(r[9:13]==['N.D.']*4 for r in rows[1:]))
    def test_reel_lifetime_and_real_zero(self):
        self.assertEqual(metric_values({'data':[{'name':'fb_reels_total_plays','period':'lifetime','values':[{'value':0}]},{'name':'post_video_social_actions','period':'day','values':[{'value':44}]}]}),['0','N.D.','N.D.','N.D.'])
    def test_real_receipt_and_missing_permission(self):
        d=fixture();key='LEG-1-1|FACEBOOK|case in vendita avigliana'
        d['journal']=[['header'],[key,'a'*64,'PUBBLICATO_VERIFICATO','123','https://www.facebook.com/reel/123','2026-12-30T07:32:00Z','']]
        r=next(r for r in results(d,NOW,metrics=lambda p,i:['12','4','{}','N.D.']) if r[0]==key)
        self.assertEqual(r[6:9],['123','https://www.facebook.com/reel/123','2026-12-30T07:32:00Z'])
        self.assertEqual(r[9:13],['12','4','{}','N.D.'])
        def blocked(p,i):raise PermissionError()
        new=next(x for x in results(d,NOW,{key:r},blocked) if x[0]==key)
        self.assertEqual(new[9:13],r[9:13])
