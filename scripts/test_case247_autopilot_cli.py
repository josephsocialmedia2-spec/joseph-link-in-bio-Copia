import datetime as dt, sys, unittest
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
import CASE247_AUTOPILOT as cli
class Tests(unittest.TestCase):
 def test_no_false_receipts(self):
  row={'stato':'PUBBLICATO','post_id':'1402024242991896_2','permalink':'https://www.facebook.com/1/posts/2'}
  d={'campaigns':{'2026-12-23-08':{'rows':{cli.CENTRAL:row,'999':row}},'2026-12-23-10':{'rows':{cli.CENTRAL:row}},'2026-12-23-12':{'rows':{cli.CENTRAL:dict(row,stato='INTENT')}}}}
  self.assertEqual(len(cli.receipts(d,'2026-12-23')),1)
  self.assertIsNone(cli.canary_proof({'conclusion':'success'}))
 def test_missing_inventory_blocks_activation(self):
  class Stub:
   def file(self,path):return {}
   def set_variable(self,*a):raise AssertionError('No write allowed')
  with self.assertRaises(cli.Stop):cli.activate(Stub())
 def test_current_verified_scope(self):
  now=dt.datetime.now(dt.timezone.utc);base={'id':'1','town_id':'avigliana','url':'https://lasacraimmobiliare.it/products/casa','price':85000,'availability_status':'AVAILABLE','verified_by_agency':True,'verified_at':now.isoformat()}
  self.assertEqual(len(cli.current_verified({'agency_availability_confirmations':[base]},now)),1)
  self.assertFalse(cli.current_verified({'items':[dict(base,verified_by_agency=False),dict(base,verified_at='2026-01-01T00:00:00Z')]},now))
if __name__=='__main__':unittest.main(verbosity=2)
