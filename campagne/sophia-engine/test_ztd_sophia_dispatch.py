import datetime as dt,unittest,tempfile
from unittest.mock import patch
from pathlib import Path
from ztd_sophia_dispatch import dispatch,check_job,assigned_page_token,VERIFIED_PAGES,Facebook,page_registry,has_verified_canary,verified_destination
from ztd_sophia_engine import ROME,plan
from test_ztd_sophia_engine import fixture
NOW=dt.datetime(2026,12,30,8,35,tzinfo=ROME)
Q={'sha256':'a'*64,'technical_qa':'PASS'}
ROW=plan(fixture(),NOW)['queue'][0];ROW[13]='https://drive.google.com/file/d/123456789012345678901/view'
AUTH=[ROW[0],Q['sha256'],'SI','SI','SI','SI',VERIFIED_PAGES['case in vendita avigliana'],'123456789012345678901','NESSUN INVIO ESISTENTE',ROW[6]]
class J:
    def __init__(self):self.e=[]
    def exists(self,k):return any(r[0]==k for r in self.e)
    def append(self,*r):self.e.append(r)
class P:
    def __init__(self,fail=False):self.n=0;self.fail=fail
    def identity(self,page):pass
    def verify_absent(self,page,caption):pass
    def publish(self,page,caption,raw,save):
        self.n+=1;save('123');
        if self.fail:raise RuntimeError('uncertain')
        return '123','https://www.facebook.com/reel/123'
class Gate(unittest.TestCase):
    def test_wrong_page_id(self):
        a=AUTH.copy();a[6]=VERIFIED_PAGES['case in vendita almese'];self.assertRaises(ValueError,check_job,ROW,a,Q,NOW)
    def test_existing_system_user_token_page_only(self):
        p=unittest.mock.Mock();p.graph.return_value={'data':[{'id':'other','access_token':'IGNORE','tasks':['CREATE_CONTENT']},{'id':AUTH[6],'access_token':'TEST_ONLY','tasks':['CREATE_CONTENT']}]}
        self.assertEqual(assigned_page_token(p,AUTH[6]),'TEST_ONLY');p.graph.assert_called_once_with('GET','me/accounts',{'fields':'id,access_token,tasks','limit':100})
    def test_missing_role_or_wrong_assignment(self):
        p=unittest.mock.Mock();p.graph.return_value={'data':[{'id':AUTH[6],'access_token':'TEST_ONLY','tasks':['ANALYZE']}]}
        self.assertRaises(ValueError,assigned_page_token,p,AUTH[6])
        self.assertRaises(ValueError,assigned_page_token,p,'123456789')
    def test_incomplete_pagination_blocked(self):
        p=unittest.mock.Mock();p.graph.return_value={'data':[],'paging':{'next':'https://example.test/'}}
        self.assertRaises(ValueError,assigned_page_token,p,AUTH[6])
    def test_native_ai_flag_and_receipt(self):
        p=object.__new__(Facebook);p.token='TEST_ONLY';p.session=unittest.mock.Mock();p.session.post.return_value.status_code=200;p.session.post.return_value.json.return_value={'success':True}
        p.graph=unittest.mock.Mock(side_effect=[{'video_id':'123','upload_url':'https://rupload.facebook.com/video-upload/123'},{'success':True},{'id':'123','from':{'id':AUTH[6]},'status':{'publishing_phase':{'status':'complete'}},'permalink_url':'https://www.facebook.com/reel/123'}])
        save=unittest.mock.Mock();self.assertEqual(p.publish(AUTH[6],'caption',b'test',save),('123','https://www.facebook.com/reel/123'))
        self.assertEqual(p.graph.call_args_list[1].args[2]['is_ai_generated'],'true');save.assert_called_once_with('123')
    def test_rights_gate(self):
        a=AUTH.copy();a[4]='NO';self.assertRaises(ValueError,check_job,ROW,a,Q,NOW)
    def test_hash_gate(self):
        a=AUTH.copy();a[1]='b'*64;self.assertRaises(ValueError,check_job,ROW,a,Q,NOW)
    def test_existing_schedule_not_sent(self):
        r=ROW.copy();r[7]='PROGRAMMATO_NATIVO';self.assertRaises(ValueError,check_job,r,AUTH,Q,NOW)
    def test_late_slot(self):self.assertRaises(ValueError,check_job,ROW,AUTH,Q,NOW+dt.timedelta(hours=1))
    def test_intent_before_publish_and_no_retry(self):
        with tempfile.TemporaryDirectory() as d:
            m=Path(d)/'x.mp4';m.write_bytes(b'fake');j=J();p=P(True)
            with patch('ztd_sophia_dispatch.probe',return_value=Q):
                self.assertRaises(RuntimeError,dispatch,ROW,AUTH,m,NOW,j,p);self.assertEqual(j.e[0][2],'INTENT');self.assertEqual(dispatch(ROW,AUTH,m,NOW,j,p),'ALREADY_INTENDED_NO_RETRY');self.assertEqual(p.n,1)
    def test_verified_receipt(self):
        with tempfile.TemporaryDirectory() as d:
            m=Path(d)/'x.mp4';m.write_bytes(b'fake');j=J();p=P()
            with patch('ztd_sophia_dispatch.probe',return_value=Q):self.assertEqual(dispatch(ROW,AUTH,m,NOW,j,p),'PUBBLICATO_VERIFICATO');self.assertEqual(j.e[-1][2],'PUBBLICATO_VERIFICATO')
    def test_unassigned_two_pages_require_private_identity(self):
        rows=plan(fixture(),NOW)['queue'];r=next(x for x in rows if x[5]=='Case in Vendita Caprie')
        a=AUTH.copy();a[0]=r[0];a[6]='123456789012345'
        self.assertFalse(verified_destination(r,a))
        self.assertTrue(verified_destination(r,a,page_registry({'case in vendita caprie':a[6]})))
        self.assertRaises(ValueError,page_registry,{'case in vendita caprie':AUTH[6]})
        self.assertRaises(ValueError,page_registry,{'unrelated page':'123456789012345'})
    def test_real_canary_only(self):
        self.assertFalse(has_verified_canary([[ROW[0],'a'*64,'INTENT','','','']]))
        self.assertFalse(has_verified_canary([[ROW[0],'a'*64,'PUBBLICATO_VERIFICATO','','','']]))
        self.assertTrue(has_verified_canary([[ROW[0],'a'*64,'PUBBLICATO_VERIFICATO','123','https://www.facebook.com/reel/123','']]))
    def test_native_reels_duplicate_even_different_caption(self):
        p=object.__new__(Facebook);p.graph=unittest.mock.Mock(side_effect=[{'data':[]},{'data':[]},{'data':[{'id':'100','description':'Altro territorio | Una domanda concreta?'}]}])
        self.assertRaises(ValueError,p.verify_absent,AUTH[6],'Rivoli | Una domanda concreta?\nFonte')
        self.assertEqual(p.graph.call_args_list[-1].args[1],AUTH[6]+'/video_reels')
    def test_native_reels_incomplete_fails_closed(self):
        p=object.__new__(Facebook);p.graph=unittest.mock.Mock(side_effect=[{'data':[]},{'data':[]},{'data':[],'paging':{'next':'https://example.test'}}])
        self.assertRaises(ValueError,p.verify_absent,AUTH[6],'Rivoli | Una domanda concreta?')
if __name__=='__main__':unittest.main()
