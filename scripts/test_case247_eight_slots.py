import os,datetime as dt,json,unittest
from unittest.mock import patch
from PIL import Image
import io
os.environ.setdefault('GITHUB_REPOSITORY','test/repo')
os.environ.setdefault('GH_TOKEN','test-only')
import case247_eight_slots as e
class Safety(unittest.TestCase):
    def setUp(self):
        self.cfg=json.loads(e.CFG.read_text())
        self.products=[{'id':i,'handle':'casa-'+str(i),'title':'Casa '+str(i),'variants':[{'available':True,'price':'85000.00'}],'images':[{'position':2,'src':'https://cdn.shopify.com/s/files/1/0940/8662/7655/files/second.jpg'},{'position':1,'src':'https://cdn.shopify.com/s/files/1/0940/8662/7655/files/first-'+str(i)+'.jpg'}]} for i in range(1,13)]
        self.product=e.design.first_photo(self.products[0])
        mock=patch.object(e.design,'live_inventory',return_value=self.products)
        mock.start();self.addCleanup(mock.stop)
    def test_schedule(self):
        e.validate(self.cfg)
        self.assertEqual(e.slot_for(self.cfg,dt.datetime(2026,12,13,8))['hour'],8)
        self.assertIsNone(e.slot_for(self.cfg,dt.datetime(2026,12,13,9)))
    def test_28_days(self):
        start=dt.date.fromisoformat(self.cfg['start_date'])
        all_captions=set()
        for i in range(28):
            for slot in self.cfg['slots']:
                key,title,body,angle,plan=e.build(self.cfg,slot,start+dt.timedelta(days=i))
                self.assertEqual(len(plan),5)
                for d in plan:
                    k=(d['id'],d['caption'])
                    self.assertNotIn(k,all_captions);all_captions.add(k)
                graphic=e.render(title,body,angle,slot['label'],self.cfg['graphics_cta'][str(slot['hour'])],Image.new('RGB',(650,650),'#93bacd'),self.product)
                self.assertEqual(Image.open(io.BytesIO(graphic)).size,(1080,1350))
        with self.assertRaises(e.c.Block):e.index(self.cfg,start+dt.timedelta(days=28))
    def test_catalogue_no_invented_listing(self):
        slot=self.cfg['slots'][0]
        *_,plan=e.build(self.cfg,slot,dt.date.fromisoformat(self.cfg['start_date']))
        self.assertTrue(all('da confermare' in d['caption'] and self.cfg['catalog_url'] in d['caption'] for d in plan))
    def test_exact_five(self):
        self.cfg['channels'].pop()
        with self.assertRaises(e.c.Block):e.validate(self.cfg)
    def test_count_requires_proof(self):
        self.assertEqual(e.count({'a':{'stato':'PUBBLICATO','post_id':'123'},'b':{'stato':'PUBBLICATO','post_id':'124','permalink':'https://facebook.com/p'}}),1)
    def test_delivery_public_fallback(self):
        url=e.old.MEDIA+e.ASSETS+'demo.jpg'
        with patch.object(e,'public_ready',side_effect=[False,True]):
            self.assertEqual(e.delivery_url(url,b'jpeg'),'https://raw.githubusercontent.com/'+e.c.REPO+'/main/'+e.ASSETS+'demo.jpg')
        with patch.object(e,'public_ready',return_value=False):
            self.assertIsNone(e.delivery_url(url,b'jpeg'))
        with self.assertRaises(e.c.Block):e.delivery_url('https://unrelated.invalid/demo.jpg',b'jpeg')
    def test_only_untouched_can_replace(self):
        rows={str(i):{'stato':'PRONTO','post_id':None} for i in range(5)}
        self.assertTrue(e.replaceable({'rows':rows}))
        rows['0']['stato']='INTENT'
        self.assertFalse(e.replaceable({'rows':rows}))
        rows['0']['stato']='PRONTO';rows['0']['container']='123'
        self.assertFalse(e.replaceable({'rows':rows}))
    def test_brand_required(self):
        self.cfg['graphics_standard']='OLD'
        with self.assertRaises(e.c.Block):e.validate(self.cfg)
    def test_photo_credit_and_logo(self):
        day=dt.date.fromisoformat(self.cfg['start_date'])
        for slot in self.cfg['slots']:
            *_,plan=e.build(self.cfg,slot,day)
            self.assertTrue(all('Prima foto della scheda ufficiale' in d['caption'] and 'https://lasacraimmobiliare.it/products/' in d['caption'] for d in plan))
        self.assertGreater(e.design.logo().width,200)
    def test_internal_label_does_not_change_graphic(self):
        photo=Image.new('RGB',(650,650),'#93bacd')
        args=('Stai pensando di vendere?','Raccontaci il tuo progetto.','Qual è la tua priorità?')
        a=e.render(*args,'Acquisizione proprietari','Scrivici per vendere',photo,self.product)
        b=e.render(*args,'Mutui, notai e documenti','Scrivici per vendere',photo,self.product)
        self.assertEqual(a,b)
    def test_graphic_has_no_personal_brand_or_website(self):
        from unittest.mock import patch
        original=e.design.ImageDraw.ImageDraw.text
        seen=[]
        def record(draw,xy,text,*args,**kwargs):
            seen.append(str(text).lower())
            return original(draw,xy,text,*args,**kwargs)
        with patch.object(e.design.ImageDraw.ImageDraw,'text',record):
            e.render('Stai pensando di vendere?','Raccontaci il tuo progetto.','Priorità','Interno','Scrivici per vendere',Image.new('RGB',(650,650),'#93bacd'),self.product)
        joined=' '.join(seen)
        self.assertNotIn('joseph',joined)
        self.assertNotIn('digital strategist',joined)
        self.assertNotIn('www.',joined)
        self.assertNotIn('http',joined)
        self.assertIn('casa 1',joined)
        self.assertIn('85.000,00',joined)
        self.assertIn('371 370 8294',joined)
    def test_exact_first_position_and_no_fallback(self):
        product=self.products[0]
        self.assertTrue(e.design.first_photo(product)['url'].endswith('first-1.jpg'))
        product['images'][1]['src']='https://images.unsplash.com/invalid.jpg'
        self.assertIsNone(e.design.first_photo(product))
    def test_missing_first_position(self):
        product=self.products[0]
        product['images'].pop()
        self.assertIsNone(e.design.first_photo(product))
    def test_not_available_or_sold(self):
        product=self.products[0]
        product['title']='Casa venduta'
        self.assertIsNone(e.design.first_photo(product))
    def test_eight_distinct_first_photos(self):
        day=dt.date.fromisoformat(self.cfg['start_date'])
        photos=[e.design.photo_info(h,day) for h in e.HOURS]
        self.assertEqual(len({p['product_id'] for p in photos}),8)
        self.assertTrue(all(p['position']==1 for p in photos))
    def test_no_external_source(self):
        with self.assertRaises(e.c.Block):
            e.design.photo_info(8,dt.date.today(),[])
    def test_gallery_snapshot_date_limited(self):
        day=dt.date(2026,12,12)
        items=e.design.gallery_snapshot(day)
        self.assertEqual(len(items),8)
        self.assertTrue(all(x['position']==1 for x in items))
        with self.assertRaises(e.c.Block):e.design.gallery_snapshot(day+dt.timedelta(days=1))
    def test_inaccessible_first_selects_another_property(self):
        day=dt.date(2026,12,12)
        first=e.design.photo_info(8,day)
        calls=[]
        def fetch(info):
            calls.append(info)
            if info['product_id']==first['product_id']:raise e.c.Block('OFFICIAL_FIRST_PHOTO_UNAVAILABLE')
            return Image.new('RGB',(650,650),'white')
        with patch.object(e.design,'get_photo',side_effect=fetch):
            result,_=e.design.choose_available_photo(8,day)
        self.assertNotEqual(first['product_id'],result['product_id'])
        self.assertTrue(all(x['position']==1 for x in calls))
    def test_live_never_uses_snapshot(self):
        with patch.object(e.design,'live_inventory',side_effect=e.c.Block('OFFICIAL_CATALOG_UNAVAILABLE')):
            with self.assertRaises(e.c.Block):
                e.design.photo_candidates(8,dt.date(2026,12,12),allow_snapshot=False)
    def test_exact_price_from_same_product(self):
        item=self.products[0]
        item['variants'][0]['price']='19500.50'
        selected=e.design.first_photo(item)
        self.assertEqual(selected['title'],item['title'])
        self.assertEqual(e.design.display_price(selected['price']),'€ 19.500,50')
        item['variants'].append({'available':True,'price':'20000.00'})
        self.assertIsNone(e.design.first_photo(item))
        for invalid in (None,'NaN','0','-1','abc'):
            item['variants']=[{'available':True,'price':invalid}]
            self.assertIsNone(e.design.first_photo(item))
    def test_missing_title(self):
        item=self.products[0];item['title']='  '
        self.assertIsNone(e.design.first_photo(item))
    def test_price_below_photo(self):
        original=e.design.ImageDraw.ImageDraw.text
        seen=[]
        def record(draw,xy,text,*args,**kwargs):
            seen.append((xy,str(text)))
            return original(draw,xy,text,*args,**kwargs)
        with patch.object(e.design.ImageDraw.ImageDraw,'text',record):
            e.render('Titolo editoriale','Testo breve','Priorità','Interno','Scrivici',Image.new('RGB',(650,650),'white'),self.product)
        self.assertTrue(any(y>=1010 and text=='Casa 1' for (x,y),text in seen))
        self.assertTrue(any(y>=1106 and text=='€ 85.000,00' for (x,y),text in seen))
    def test_explicit_recovery_only_today(self):
        now=dt.datetime.fromisoformat('2026-12-12T11:03:00+01:00')
        self.assertEqual(e.recovery_slot(self.cfg,now,'push')['hour'],8)
        self.assertIsNone(e.recovery_slot(self.cfg,now,'workflow_dispatch'))
        self.assertIsNone(e.recovery_slot(self.cfg,now+dt.timedelta(days=1),'push'))
        self.assertIsNone(e.recovery_slot(self.cfg,now.replace(hour=12),'push'))
        self.assertIsNone(e.recovery_slot(self.cfg,now.replace(hour=7),'push'))
        cfg=dict(self.cfg);cfg.pop('recovery')
        self.assertIsNone(e.recovery_slot(cfg,now,'push'))
    def test_external_marker_only_current_slot(self):
        now=dt.datetime.fromisoformat('2026-12-12T18:22:00+01:00')
        m={'kind':'scheduled','date':'2026-12-12','slot':18,'issued_at':'2026-12-12T18:20:00+01:00','expires_local':'2026-12-12T19:00:00+01:00'}
        self.assertEqual([x['hour'] for x in e.marker_slots(self.cfg,now,'push',m)],[18])
        self.assertEqual(e.marker_slots(self.cfg,now,'workflow_dispatch',m),[])
        self.assertEqual(e.marker_slots(self.cfg,now+dt.timedelta(days=1),'push',m),[])
        self.assertEqual(e.marker_slots(self.cfg,now.replace(hour=19),'push',m),[])
        self.assertEqual(e.marker_slots(self.cfg,now, 'push',dict(m,slot=20)),[])
        self.assertEqual(e.marker_slots(self.cfg,now, 'push',dict(m,issued_at='2026-12-12T16:00:00+01:00')),[])
    def test_recovery_marker_only_three_missed_slots(self):
        now=dt.datetime.fromisoformat('2026-12-12T17:20:00+01:00')
        m={'kind':'recovery','date':'2026-12-12','slots':[12,14,16],'issued_at':'2026-12-12T17:04:00+01:00','expires_local':'2026-12-12T18:00:00+01:00'}
        self.assertEqual([x['hour'] for x in e.marker_slots(self.cfg,now,'push',m)],[12,14,16])
        self.assertEqual(e.marker_slots(self.cfg,now,'push',dict(m,slots=[8,10,12])),[])
        self.assertEqual(e.marker_slots(self.cfg,now.replace(hour=18),'push',m),[])
        self.assertEqual(e.marker_slots(self.cfg,now+dt.timedelta(days=1),'push',m),[])
    def test_due_slots_delayed_after_hour(self):
        now=dt.datetime.fromisoformat('2026-12-12T19:27:00+01:00')
        self.assertEqual([s['hour'] for s in e.due_slots(self.cfg,now,{})],[8,10,12,14,16,18])
        self.assertEqual(e.due_slots(self.cfg,now.replace(hour=8,minute=6),{}),[])
    def test_due_slots_skip_complete(self):
        rows={str(i):{'stato':'PUBBLICATO','post_id':str(i),'permalink':'https://example.com/p'} for i in range(5)}
        campaigns={'2026-12-12-08':{'rows':rows},'2026-12-11-10':{'rows':rows}}
        now=dt.datetime.fromisoformat('2026-12-12T10:27:00+01:00')
        self.assertEqual([s['hour'] for s in e.due_slots(self.cfg,now,campaigns)],[10])
        self.assertEqual([s['hour'] for s in e.due_slots(self.cfg,now+dt.timedelta(days=1),campaigns)],[8,10])
    def test_owner_campaign_releases_ten_oclock(self):
        for date in (dt.date(2026,12,15),dt.date(2027,7,15)):
            now=dt.datetime.combine(date,dt.time(10,59),e.ROME)
            self.assertIsNone(e.slot_for(self.cfg,now))
            self.assertEqual([s['hour'] for s in e.due_slots(self.cfg,now,{})],[8])
            now=now.replace(hour=11,minute=7)
            self.assertEqual(e.slot_for(self.cfg,now)['hour'],10)
            self.assertEqual([s['hour'] for s in e.due_slots(self.cfg,now,{})],[8,10])
            rows={str(i):{'stato':'PUBBLICATO','post_id':str(i),'permalink':'https://example.com/p'} for i in range(5)}
            self.assertEqual([s['hour'] for s in e.due_slots(self.cfg,now,{date.isoformat()+'-10':{'rows':rows}})],[8])
        self.assertEqual(e.slot_for(self.cfg,dt.datetime(2026,12,14,10,tzinfo=e.ROME))['hour'],10)
    def test_catchup_marker_fresh_only(self):
        now=dt.datetime.fromisoformat('2026-12-12T19:27:00+01:00')
        m={'kind':'catchup','date':'2026-12-12','issued_at':'2026-12-12T19:25:00+01:00','expires_local':'2026-12-12T20:10:00+01:00'}
        self.assertTrue(e.catchup_marker(now,'push',m))
        self.assertFalse(e.catchup_marker(now+dt.timedelta(hours=1),'push',m))
        self.assertFalse(e.catchup_marker(now,'schedule',m))
        self.assertFalse(e.catchup_marker(now,'push',dict(m,expires_local='2026-12-12T21:00:00+01:00')))
if __name__=='__main__':unittest.main()

