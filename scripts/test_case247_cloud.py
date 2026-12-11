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
        with patch.object(c,'save'),patch.object(c,'graph',side_effect=c.Block('unknown')) as g:
            for i in range(2):
                with self.assertRaises(c.Block):c.send(self.s,self.p,self.ds[0],'')
            self.assertEqual(g.call_count,1)
    def test_verify(self):
        with patch.object(c,'save'),patch.object(c,'graph',side_effect=[{'post_id':'100_2'},{'id':'100_2','from':{'id':'100'},'permalink_url':'https://facebook.com/test'}]):
            c.send(self.s,self.p,self.ds[0],'')
            self.assertEqual(self.p['stato'],'PUBBLICATO')
    def test_explicit_failure(self):
        with patch.object(c,'save'),patch.object(c,'graph',side_effect=c.Rejected('denied')),self.assertRaises(c.Rejected):
            c.send(self.s,self.p,self.ds[0],'')
        self.assertEqual(self.p['stato'],'ERRORE')
    def test_token(self):
        with self.assertRaisesRegex(c.Block,'TOKEN_MISSING'):c.identity('',c.FB,c.IG)
    def test_no_push_publish(self):
        with patch.object(c,'save'),patch.object(c,'identity'),patch.object(c,'media'),patch.object(c,'plan',return_value=self.ds),patch.object(c.time,'sleep'),patch.dict(c.ENV,{'GITHUB_EVENT_NAME':'push','REQUEST_LIVE':'true'}),patch.object(c,'send') as send:
            c.run(self.s)
            send.assert_not_called()
if __name__=='__main__':unittest.main()
