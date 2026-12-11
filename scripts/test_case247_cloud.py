import unittest, json, datetime as dt
from unittest.mock import patch,Mock
import case247_cloud as c
class Tests(unittest.TestCase):
    def setUp(self):
        self.s=json.loads(c.STATE.read_text())
        self.s.update(fase=2,dry_run=False)
        self.ds=[dict(id=str(i+100),page_id=str(i+100),network='facebook',ordine=i+1,approved=True,content_id=str(i),caption='Test',image_url='https://josephsocialmedia2-spec.github.io/joseph-link-in-bio-Copia/a.jpg',valid_until='2099-01-01T00:00:00Z') for i in range(50)]
        self.p=dict(stato='PRONTO',post_id=None)
        for p in self.s['pagine']:p.update(id=None,contenuto=None,stato='DA_IDENTIFICARE',post_id=None)
    def test_clock(self):
        for m,h in [(1,20),(7,19)]:
            now=dt.datetime(2026,m,10,12,tzinfo=dt.timezone.utc)
            for k in (19,20):self.assertEqual(c.clock('0 %d * * *'%k,now),h==k)
    def test_plan(self):
        conf=dict(cycle=self.s['cycle'],destinations=self.ds)
        self.assertEqual(len(c.plan(self.s,conf)),50)
        self.ds[1]['id']='100'
        with self.assertRaises(c.Block):c.plan(self.s,conf)
        self.ds.pop()
        with self.assertRaises(c.Block):c.plan(self.s,conf)
    def test_dry(self):
        self.s['dry_run']=True
        with patch.object(c,'graph') as g, self.assertRaises(c.Block):c.send(self.s,self.p,self.ds[0],'')
        g.assert_not_called()
    def test_no_replay(self):
        with patch.object(c,'save'),patch.object(c,'remote_match',return_value=False),patch.object(c,'graph',side_effect=c.Block('unknown')) as g:
            for i in range(2):
                with self.assertRaises(c.Block):c.send(self.s,self.p,self.ds[0],'')
            self.assertEqual(g.call_count,1)
    def test_verify(self):
        with patch.object(c,'save'),patch.object(c,'remote_match',return_value=False),patch.object(c,'graph',side_effect=[{'post_id':'100_2'},{'id':'100_2','from':{'id':'100'},'permalink_url':'https://facebook.com/test'}]):
            c.send(self.s,self.p,self.ds[0],'')
            self.assertEqual(self.p['stato'],'PUBBLICATO')
    def test_explicit_failure(self):
        with patch.object(c,'save'),patch.object(c,'remote_match',return_value=False),patch.object(c,'graph',side_effect=c.Rejected('denied')),self.assertRaises(c.Rejected):
            c.send(self.s,self.p,self.ds[0],'')
        self.assertEqual(self.p['stato'],'ERRORE')
    def test_token(self):
        with self.assertRaisesRegex(c.Block,'TOKEN_MISSING'):c.identity('',c.FB,c.IG)
    def test_no_push_publish(self):
        with patch.object(c,'save'),patch.object(c,'identity'),patch.object(c,'media'),patch.object(c,'remote_match',return_value=False),patch.object(c,'plan',return_value=self.ds),patch.object(c,'census_assigned',return_value={'complete':True}),patch.object(c,'census_owned_case247',return_value={'complete':True}),patch.object(c.time,'sleep'),patch.dict(c.ENV,{'GITHUB_EVENT_NAME':'push','REQUEST_LIVE':'true','CASE247_PAGE_TOKENS':json.dumps({d['page_id']:'test' for d in self.ds})}),patch.object(c,'send') as send:
            c.run(self.s)
            send.assert_not_called()
    def test_existing_remote_caption_blocks_before_post(self):
        with patch.object(c,'save'),patch.object(c,'remote_match',return_value=True),patch.object(c,'graph') as g:
            with self.assertRaisesRegex(c.Block,'REMOTE_MATCH'):
                c.send(self.s,self.p,self.ds[0],'')
            self.assertEqual(self.p['stato'],'REMOTE_MATCH_REQUIRES_REVIEW')
            g.assert_not_called()
    def test_remote_history_pagination_uses_only_cursor(self):
        response=[{'data':[],'paging':{'next':'https://example.invalid/?access_token=secret','cursors':{'after':'opaque'}}},{'data':[{'message':' Test  '}]}]
        with patch.object(c,'graph',side_effect=response) as g:
            self.assertTrue(c.remote_match('test',self.ds[0]))
            self.assertIn('after=opaque',g.call_args.args[1])
            self.assertNotIn('secret',g.call_args.args[1])
    def test_remote_history_incomplete_blocks(self):
        with patch.object(c,'graph',return_value={'data':[],'paging':{'next':'any'}}):
            with self.assertRaisesRegex(c.Block,'REMOTE_HISTORY_INCOMPLETE'):
                c.remote_match('test',self.ds[0])
    def test_permanent_rejection_requires_fresh_approval(self):
        p={'stato':'ERRORE','last_retry_approval':'previous'}
        self.assertFalse(c.retry_allowed(p,{}))
        self.assertFalse(c.retry_allowed(p,{'retry_approval':'previous'}))
        self.assertTrue(c.retry_allowed(p,{'retry_approval':'corrected'}))
    def test_system_user_only_requested_pages_and_cursor(self):
        responses=[{'data':[{'id':'100','access_token':'a'},{'id':'999','access_token':'unrelated'}],'paging':{'next':'https://example.invalid/?access_token=hidden','cursors':{'after':'opaque'}}},{'data':[{'id':'101','access_token':'b'}]}]
        with patch.object(c,'graph',side_effect=responses) as g:
            self.assertEqual(c.system_page_tokens('system',{'100','101'}),{'100':'a','101':'b'})
            self.assertIn('after=opaque',g.call_args.args[1])
            self.assertNotIn('hidden',g.call_args.args[1])
    def test_system_user_missing_assignment(self):
        with patch.object(c,'graph',return_value={'data':[{'id':'999','access_token':'unrelated'}]}):
            with self.assertRaisesRegex(c.Block,'SYSTEM_USER_PAGE_ASSIGNMENT'):
                c.system_page_tokens('system',{'100'})
    def test_legacy_media_blocked(self):
        self.ds[0]['image_url']='https://josephsocialmedia2-spec.github.io/joseph-link-in-bio-Copia/campagne/case247/editorial-queue/2026-11-01_2026-11-04/a.jpg'
        with self.assertRaisesRegex(c.Block,'LEGACY_EDITORIAL_QUEUE'):
            c.plan(self.s,{'cycle':self.s['cycle'],'destinations':self.ds})
    def test_page_scope_debug_alternative(self):
        debug={'data':{'is_valid':True,'app_id':'1639756567549382','scopes':list(c.SCOPES)}}
        with patch.dict(c.ENV,{'CASE247_META_SYSTEM_USER_TOKEN':'system'}),patch.object(c,'graph',side_effect=[c.Rejected('HTTP_400_META_100_0'),debug]) as g:
            self.assertEqual(c.page_scopes('page'),c.SCOPES)
            self.assertEqual(g.call_args.args[0],'system')
    def test_page_scope_debug_wrong_app_blocks(self):
        debug={'data':{'is_valid':True,'app_id':'wrong','scopes':list(c.SCOPES)}}
        with patch.dict(c.ENV,{'CASE247_META_SYSTEM_USER_TOKEN':'system'}),patch.object(c,'graph',side_effect=[c.Rejected('HTTP_400_META_100_0'),debug]):
            with self.assertRaisesRegex(c.Block,'PAGE_TOKEN_DEBUG_INVALID'):
                c.page_scopes('page')
    def test_page_scope_no_fallback_on_rate_limit(self):
        with patch.dict(c.ENV,{'CASE247_META_SYSTEM_USER_TOKEN':'system'}),patch.object(c,'graph',side_effect=c.Limit('HTTP_429')) as g:
            with self.assertRaises(c.Limit):
                c.page_scopes('page')
            self.assertEqual(g.call_count,1)
    def test_census_only_case_candidates_no_secrets(self):
        items={'data':[{'id':c.FB,'name':'CASE IN PUBBLICITÀ 24/7','access_token':'secret1'},
                       {'id':'999','name':'Unrelated business','access_token':'secret2'}]}
        with patch.object(c,'checked_read',side_effect=[items,{'id':c.FB,'instagram_business_account':{'id':c.IG}}]),patch.object(c,'identity') as ident:
            result=c.census_assigned('system')
            self.assertEqual(result['assigned_facebook_count'],2)
            self.assertEqual(result['verified_read_only_count'],2)
            self.assertEqual(result['unrelated_or_unmatched_count'],1)
            self.assertEqual(result['missing_to_50'],48)
            self.assertEqual(ident.call_count,2)
            self.assertFalse(result['case247_candidates'][0]['publication_approved'])
            self.assertNotIn('secret',json.dumps(result))
            self.assertNotIn('Unrelated business',json.dumps(result))
    def test_census_rate_limit_keeps_partial(self):
        items={'data':[{'id':c.FB,'name':'CASE IN PUBBLICITÀ 24/7','access_token':'secret'}]}
        with patch.object(c,'checked_read',side_effect=[items,c.Limit('HTTP_429')]):
            result=c.census_assigned('system')
            self.assertFalse(result['complete'])
            self.assertEqual(result['verified_read_only_count'],0)
    def test_census_pagination_does_not_follow_next_url(self):
        responses=[{'data':[],'paging':{'next':'https://example.invalid/?access_token=hidden','cursors':{'after':'opaque'}}},{'data':[]}]
        with patch.object(c,'checked_read',side_effect=responses) as g:
            self.assertEqual(c.census_assigned('system')['assigned_facebook_count'],0)
            self.assertIn('after=opaque',g.call_args.args[1])
            self.assertNotIn('hidden',g.call_args.args[1])
    def test_portfolio_only_owned_case_candidates(self):
        items={'data':[{'id':c.FB,'name':'Caseinpubblicita'},{'id':'101','name':'Case in Pubblicità 24/7 - Avigliana'},{'id':'999','name':'Unrelated'}]}
        with patch.object(c,'checked_read',return_value=items):
            result=c.census_owned_case247('system',{'case247_candidates':[{'facebook_id':c.FB}]})
        self.assertTrue(result['complete'])
        self.assertEqual(result['owned_count'],3)
        self.assertEqual(result['unassigned_case247'],['101'])
        self.assertNotIn('999',json.dumps(result))
    def test_portfolio_permission_failure_is_not_empty_inventory(self):
        with patch.object(c,'checked_read',side_effect=c.Rejected('HTTP_400_META_200_0')):
            result=c.census_owned_case247('system',{})
        self.assertFalse(result['complete'])
        self.assertEqual(result['status'],'UNVERIFIED')
    def test_portfolio_rate_limit_stops(self):
        with patch.object(c,'checked_read',side_effect=c.Limit('HTTP_429')) as read:
            result=c.census_owned_case247('system',{})
        self.assertEqual(result['status'],'RATE_LIMIT')
        self.assertFalse(result['complete'])
        self.assertEqual(read.call_count,1)
    def test_owner_reported_territorial_ids(self):
        items={'data':[{'id':pid,'name':name,'access_token':'secret'} for pid,name in c.TERRITORIAL_CONFIRMED_IDS.items()]+[{'id':'999','name':'Case in Vendita Almese','access_token':'unrelated'}]}
        with patch.object(c,'checked_read',side_effect=[items]+[{'id':pid} for pid in sorted(c.TERRITORIAL_CONFIRMED_IDS)]),patch.object(c,'identity'):
            result=c.census_assigned('system')
            self.assertEqual(result['verified_read_only_count'],3)
            self.assertEqual(result['unrelated_or_unmatched_count'],1)
            self.assertTrue(all(not row['publication_approved'] for row in result['case247_candidates']))
            self.assertNotIn('secret',json.dumps(result))
        with patch.object(c,'checked_read',return_value=items):
            owned=c.census_owned_case247('system',result)
            self.assertEqual(set(owned['case247_owned']),set(c.TERRITORIAL_CONFIRMED_IDS))
            self.assertEqual(owned['unassigned_case247'],[])
if __name__=='__main__':unittest.main()
