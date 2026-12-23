import datetime as dt, json, os, unittest
from unittest.mock import patch,MagicMock
os.environ.setdefault('GITHUB_REPOSITORY','test/repo');os.environ.setdefault('GH_TOKEN','test-only')
import case247_cloud as c
import case247_autopilot_reel_publish as p

IG={'id':c.IG,'page_id':c.FB,'network':'instagram','caption':'Video test'}
FB={'id':c.FB,'page_id':c.FB,'network':'facebook','caption':'Video test'}
URL='https://github.com/'+c.REPO+'/releases/download/'+p.TAG+'/video.mp4'

class Tests(unittest.TestCase):
 def test_ig_intent_before_provider_and_readback(self):
  row={'stato':'PRONTO'};saved=[]
  def graph(token,path,data=None):
   if path.endswith('/media'):
    self.assertEqual(saved[0]['stato'],'INTENT');self.assertEqual(data['media_type'],'REELS');return {'id':'1234'}
   if path.endswith('status_code'):return {'status_code':'FINISHED'}
   if path.endswith('/media_publish'):return {'id':'2345'}
   if 'media_product_type' in path:return {'id':'2345','media_type':'VIDEO','media_product_type':'REELS','owner':{'id':c.IG},'permalink':'https://www.instagram.com/reel/TEST/'}
   return {'id':'2345','owner':{'id':c.IG},'permalink':'https://www.instagram.com/reel/TEST/'}
  with patch.object(c,'remote_match',return_value=False),patch.object(c,'graph',side_effect=graph):p.publish(IG,row,'test',URL,b'data','Video test',lambda:saved.append(dict(row)))
  self.assertEqual(row['stato'],'PUBBLICATO');self.assertEqual(row['format'],'reel');self.assertEqual(row['post_id'],'2345')
 def test_fb_upload_host_and_finish_then_actual_readback(self):
  row={'stato':'PRONTO'};saved=[]
  def graph(token,path,data=None):
   if path.endswith('/video_reels') and data['upload_phase']=='start':self.assertEqual(saved[0]['stato'],'INTENT');return {'video_id':'1234','upload_url':'https://rupload.facebook.com/video-upload/v26.0/1234'}
   if path.endswith('/video_reels'):self.assertEqual(data['video_state'],'PUBLISHED');return {'success':True,'post_id':c.FB+'_99'}
   if path.startswith('1234?'):return {'id':'1234','status':{'publishing_phase':{'status':'complete'}},'from':{'id':c.FB},'permalink_url':'https://www.facebook.com/reel/1234'}
   return {'id':c.FB+'_99','from':{'id':c.FB},'permalink_url':'https://www.facebook.com/reel/1234'}
  op=MagicMock();op.open.return_value.__enter__.return_value.read.return_value=b'{"success":true}'
  with patch.object(c,'graph',side_effect=graph),patch.object(c,'remote_match',return_value=False),patch.object(p.urllib.request,'build_opener',return_value=op):p.publish(FB,row,'test',URL,b'video','Video test',lambda:saved.append(dict(row)))
  self.assertEqual(row['stato'],'PUBBLICATO');self.assertEqual(row['video_id'],'1234');self.assertTrue(any(r.get('video_id')=='1234' and r.get('stato')=='INTENT' for r in saved));self.assertEqual(op.open.call_count,1)
 def test_uncertain_write_never_replayed(self):
  row={'stato':'PRONTO'}
  with patch.object(c,'remote_match',return_value=False),patch.object(c,'graph',side_effect=c.Block('TIMEOUT')) as graph:
   p.publish(IG,row,'test',URL,b'video','test',lambda:None);p.publish(IG,row,'test',URL,b'video','test',lambda:None);self.assertEqual(graph.call_count,1)
  self.assertEqual(row['stato'],'ESITO_INCERTO')
 def test_remote_match_stops_provider(self):
  row={'stato':'PRONTO'}
  with patch.object(c,'remote_match',return_value=True),patch.object(c,'graph') as graph:p.publish(IG,row,'test',URL,b'video','test',lambda:None);graph.assert_not_called()
  self.assertEqual(row['stato'],'REMOTE_MATCH_REQUIRES_REVIEW')
 def test_first_reel_green_not_enough(self):
  marker={'target_ids':list(p.a.CHANNELS),'enable_after_verified':True};now=dt.datetime.now(c.ROME)
  self.assertFalse(p.trigger_allowed(marker,'schedule',now,{'first_reel_verified':{'count':5}}));self.assertFalse(p.trigger_allowed(marker,'schedule',now,{}));self.assertFalse(p.graphic_gate({}))
 def test_asset_host_and_hash_safety(self):
  self.assertTrue(p.valid_media_url(URL));self.assertFalse(p.valid_media_url('https://github.com.evil.test/'));self.assertFalse(p.valid_media_url(URL+'?token=abc'));self.assertFalse(p.valid_media_url('https://github.com/other/releases/download/'+p.TAG+'/v.mp4'))
  with self.assertRaises(c.Block):p.verified_bytes('https://evil.test/v.mp4','a'*64,10)
 def test_malformed_or_wrong_target_refuses(self):
  with patch.object(c,'graph') as graph:
   with self.assertRaises(c.Block):p.publish(dict(IG,id='999'),{'stato':'PRONTO'},'test',URL,b'video','test',lambda:None)
   graph.assert_not_called()
if __name__=='__main__':unittest.main(verbosity=2)
