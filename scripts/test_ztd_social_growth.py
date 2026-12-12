import os,unittest
from unittest.mock import patch
os.environ.setdefault('GITHUB_REPOSITORY','test/repo')
os.environ.setdefault('GH_TOKEN','test')
import ztd_social_growth as g
class Tests(unittest.TestCase):
    def test_zero_is_real(self):
        with patch.object(g.c,'graph',return_value={'id':'123','followers_count':0}) as call:
            row=g.measure({'id':'123','network':'facebook'},'test')
        self.assertEqual(row['followers'],0)
        self.assertEqual(row['status'],'VERIFIED')
        self.assertEqual(len(call.call_args.args),2)
    def test_missing_is_unknown(self):
        with patch.object(g.c,'graph',return_value={'id':'123'}):
            self.assertIsNone(g.measure({'id':'123','network':'instagram'},'test')['followers'])
    def test_wrong_identity(self):
        with patch.object(g.c,'graph',return_value={'id':'999','followers_count':500}):
            self.assertIsNone(g.measure({'id':'123','network':'facebook'},'test')['followers'])
if __name__=='__main__':unittest.main()
