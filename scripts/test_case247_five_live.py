import os,datetime as dt,json,unittest
from unittest.mock import patch,Mock
os.environ.setdefault('GITHUB_REPOSITORY','test/repo')
os.environ.setdefault('GH_TOKEN','test-only')
import case247_five_live as f
class Safety(unittest.TestCase):
    def setUp(self):
        self.cfg=json.loads(f.CFG.read_text())
        self.d=self.cfg['channels'][0]|{'caption':'test'}
        self.row={'stato':'PRONTO','post_id':None}
    def test_exact_five(self):
        f.validate(self.cfg)
        self.cfg['channels'].pop()
        with self.assertRaises(f.c.Block):f.validate(self.cfg)
    def test_push_only_launch_date(self):
        with patch.dict(os.environ,{'INITIAL_LIVE':'true'}):
            day=dt.datetime.fromisoformat(self.cfg['launch_date']+'T08:00:00+01:00')
            self.assertTrue(f.can_write(self.cfg,day,'push'))
            self.assertFalse(f.can_write(self.cfg,day+dt.timedelta(days=1),'push'))
            self.assertFalse(f.can_write(self.cfg,day,'workflow_dispatch'))
    def test_schedule_window(self):
        self.assertTrue(f.can_write(self.cfg,dt.datetime(2026,12,13,10),'schedule'))
        self.assertFalse(f.can_write(self.cfg,dt.datetime(2026,12,13,12),'schedule'))
    def test_no_retry_uncertain(self):
        self.row['stato']='INTENT'
        with patch.object(f.c,'graph') as graph:f.publish(self.d,self.row,'test',['url'],Mock())
        graph.assert_not_called()
    def test_old_intent_never_replayed(self):
        self.row.update(stato='INTENT',intent_at='2020-01-01T00:00:00+00:00')
        with patch.object(f.c,'graph') as graph:f.publish(self.d,self.row,'test',['url'],Mock())
        graph.assert_not_called()
    def test_failed_intent_commit_prevents_meta_write(self):
        with patch.object(f.c,'remote_match',return_value=False),patch.object(f.c,'graph') as graph:
            with self.assertRaises(RuntimeError):f.publish(self.d,self.row,'test',['url'],Mock(side_effect=RuntimeError('conflict')))
        graph.assert_not_called()
    def test_remote_duplicate(self):
        with patch.object(f.c,'remote_match',return_value=True),patch.object(f.c,'graph') as graph:
            f.publish(self.d,self.row,'test',['url'],Mock())
        graph.assert_not_called();self.assertEqual(self.row['stato'],'REMOTE_MATCH_REQUIRES_REVIEW')
    def test_intent_before_write(self):
        states=[]
        def save():states.append(self.row['stato'])
        def graph(*args):
            self.assertEqual(states[-1],'INTENT')
            self.assertIsNotNone(dt.datetime.fromisoformat(self.row['intent_at']).tzinfo)
            return {'post_id':'123_456'}
        with patch.object(f.c,'remote_match',return_value=False),patch.object(f.c,'graph',side_effect=graph),patch.object(f.c,'verify'):
            f.publish(self.d,self.row,'test',['url'],save)
        self.assertEqual(self.row['post_id'],'123_456')
    def test_no_unknown_license(self):
        with self.assertRaises(f.c.Block):f.attribution({'license':'unknown'})
    def test_fresh_launch_plan(self):
        plan=f.make_plan(self.cfg,self.cfg['launch_date'])
        self.assertEqual(len(plan),5)
        self.assertEqual(len({d['content_id'] for d in plan}),5)
        self.assertTrue(all('Foto:' in d['caption'] for d in plan))
if __name__=='__main__':unittest.main()
