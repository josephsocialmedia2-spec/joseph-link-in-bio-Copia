import datetime as dt, unittest
from case247_reel_receipts import receipt_events,eight_slots_receipts,social_engine_receipts
class ReceiptTests(unittest.TestCase):
    def test_only_explicit_verified_reels(self):
        stamp=dt.datetime.now(dt.timezone.utc).isoformat();day=stamp[:10]
        events=[{'id':'create','kind':'REEL_CREATE','data':{'reelId':'R1','zone':'Condove','date':day}},{'id':'done','kind':'REEL_DONE','data':{'reelId':'R1'}}]
        base={'format':'reel','status':'PUBBLICATO','post_id':'123','network':'instagram','permalink':'https://www.instagram.com/reel/TEST/','reel_id':'R1','zone':'Condove','published_at':stamp}
        self.assertEqual(len(receipt_events([base,base],events)),1)
        self.assertEqual(receipt_events([dict(base,format='carousel'),dict(base,zone='Almese'),dict(base,post_id=None),dict(base,reel_id='R2'),dict(base,permalink='https://evil.example/reel/A')],events),[])
        result=receipt_events([base],events);self.assertEqual(receipt_events([base],events+result),[])
        self.assertEqual(receipt_events(eight_slots_receipts({'campaigns':{'C':{'rows':{'r':{'stato':'PUBBLICATO','post_id':'123'}}}}}),events),[])
        self.assertEqual(receipt_events(social_engine_receipts([{'publisher':'official_social_apis','receipts':{'instagram':{'type':'instagram_carousel','post_id':'123'}}}]),events),[])
if __name__=='__main__':unittest.main()
