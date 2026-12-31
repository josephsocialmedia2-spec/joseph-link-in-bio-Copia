import unittest
from test_ztd_sophia_engine import fixture,NOW
from ztd_sophia_metrics import results,metric_values,insights_reader
from unittest.mock import patch, Mock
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

    def test_one_reel_failure_does_not_block_same_page(self):
        d=fixture();page='case in vendita avigliana';first='LEG-1-1|FACEBOOK|'+page;second='LEG-1-2|FACEBOOK|'+page
        d['journal']=[['header'],[first,'a'*64,'PUBBLICATO_VERIFICATO','123','https://www.facebook.com/reel/123','2026-12-30T07:32:00Z',''],[second,'b'*64,'PUBBLICATO_VERIFICATO','456','https://www.facebook.com/reel/456','2026-12-30T12:32:00Z','']]
        old={r[0]:r for r in results(d,NOW,metrics=lambda p,i:['12','4','{}','N.D.']) if r[0]==first}
        p=Mock();p.graph.side_effect=[PermissionError('unavailable for this video'),{'data':[{'name':'fb_reels_total_plays','period':'lifetime','values':[{'value':27}]}]}]
        with patch('ztd_sophia_metrics.Facebook',return_value=p) as provider:
            read=insights_reader({page:'999999999'},{'999999999':'test-token'},None,'v26.0')
            output={r[0]:r for r in results(d,NOW,old,read)}
        self.assertEqual(output[first][9:13],old[first][9:13]);self.assertEqual(output[second][9],'27')
        self.assertEqual(p.graph.call_count,2);provider.assert_called_once();p.identity.assert_called_once_with('999999999')
    def test_invalid_page_identity_is_blocked_for_later_receipts(self):
        page='case in vendita avigliana';p=Mock();p.identity.side_effect=ValueError('not verified')
        with patch('ztd_sophia_metrics.Facebook',return_value=p) as provider:
            read=insights_reader({page:'999999999'},{'999999999':'test-token'},None,'v26.0')
            for i in ('123','456'):
                with self.assertRaises(ValueError):read(page,i)
        provider.assert_called_once();p.graph.assert_not_called()
