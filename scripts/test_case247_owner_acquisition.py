import datetime as dt, io, unittest
from PIL import Image
import case247_owner_acquisition as p

class Safety(unittest.TestCase):
    def setUp(self):
        self.cfg={'campaign':p.CAMPAIGN,'timezone':'Europe/Rome','enabled':False,'slots':[{'hour':h} for h in p.HOURS]}
        self.channels=[dict(id=i,page_id=page,network=n) for i,page,n in p.CHANNELS]
    def test_schedule(self):
        for date,first,last in [('2026-12-15',9,21),('2027-07-15',8,20)]:
            at=lambda h:dt.datetime.fromisoformat(f'{date}T{h:02d}:00:00+00:00')
            self.assertEqual(p.due(at(first-1)),[]); self.assertEqual(p.due(at(first)),[10]); self.assertEqual(p.due(at(last)),[10,15,22])
    def test_targets(self):
        p.validate(self.cfg,self.channels); self.assertEqual(len(p.HOURS)*len(self.channels),15)
        with self.assertRaises(p.Block):p.validate(self.cfg,self.channels[:-1])
    def test_missing_assets(self):
        with self.assertRaisesRegex(p.Block,'ASSET_MANCANTE_10'):p.build(self.cfg,self.channels,dt.date(2026,12,15))
    def test_report_proof(self):
        row=dict(stato='PUBBLICATO',post_id='1',permalink='https://facebook.com/p'); self.assertFalse(p.verified(row));row['media_verified']=True;self.assertTrue(p.verified(row))
    def test_image_comparison(self):
        def img(color):
            b=io.BytesIO();Image.new('RGB',(320,400),color).save(b,'JPEG');return b.getvalue()
        self.assertTrue(p.similar(img('white'),img('white')));self.assertFalse(p.similar(img('white'),img('black')))
    def test_keys(self):
        self.assertNotEqual(p.key(dt.date(2026,12,14),10),p.key(dt.date(2026,12,15),10))
    def test_report_40_and_55(self):
        import case247_daily_report as r
        day='2026-12-15'
        def ledger(hours,media):
            return {'campaigns':{f'{day}-{h:02d}':{'rows':{c:dict(stato='PUBBLICATO',post_id=c,permalink='https://facebook.com/p',media_verified=media) for c in r.CHANNELS}} for h in hours}}
        old=ledger(r.ORDINARY,False); new=ledger(r.ACQUISITION,True)
        self.assertEqual(r.summary(day,old,{})['percent'],72.73)
        self.assertEqual(r.summary(day,old,new)['verified'],55)
        self.assertEqual(r.summary(day,old,ledger(r.ACQUISITION,False))['verified'],40)
        self.assertEqual(r.summary(day,old,new)['campaigns']['Promozione immobili']['slots'][1]['hour'],11)
if __name__=='__main__':unittest.main()
