import datetime as dt,unittest,tempfile
from unittest.mock import patch
from pathlib import Path
from ztd_sophia_dispatch import dispatch,check_job
from ztd_sophia_engine import ROME,plan
from test_ztd_sophia_engine import fixture
NOW=dt.datetime(2026,12,30,8,35,tzinfo=ROME)
Q={'sha256':'a'*64,'technical_qa':'PASS'}
ROW=plan(fixture(),NOW)['queue'][0];ROW[13]='https://drive.google.com/file/d/123456789012345678901/view'
AUTH=[ROW[0],Q['sha256'],'SI','SI','SI','SI','1234567890','123456789012345678901','NESSUN INVIO ESISTENTE',ROW[6]]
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
if __name__=='__main__':unittest.main()
