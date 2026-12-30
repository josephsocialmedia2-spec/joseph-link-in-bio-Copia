"""Offline technical inspection and packaging. Does not fabricate voices or legal/rights approval."""
from __future__ import annotations
import argparse, hashlib, json, subprocess
from pathlib import Path

def probe(path):
    p=Path(path)
    if not p.is_file() or p.suffix.lower()!='.mp4':raise ValueError('MP4 required')
    b=json.loads(subprocess.run(['ffprobe','-v','error','-show_streams','-show_format','-of','json',str(p)],capture_output=True,text=True,check=True).stdout)
    v=[s for s in b['streams'] if s.get('codec_type')=='video'];a=[s for s in b['streams'] if s.get('codec_type')=='audio']
    if len(v)!=1 or not a:raise ValueError('exactly one video and at least one audio stream required')
    w,h=int(v[0]['width']),int(v[0]['height']);duration=float(b['format']['duration'])
    if not (5<=duration<=90 and w>=540 and h>=960 and abs(w/h-9/16)<=0.025):raise ValueError('vertical 9:16 / duration / resolution failed')
    subprocess.run(['ffmpeg','-v','error','-i',str(p),'-f','null','-'],capture_output=True,check=True)
    return {'technical_qa':'PASS','sha256':hashlib.sha256(p.read_bytes()).hexdigest(),'size':p.stat().st_size,'width':w,'height':h,'duration':round(duration,3),'audio_codec':a[0]['codec_name'],'rights':'NOT_VERIFIED_BY_TECHNICAL_QA','speech_lip_sync':'REQUIRES_HUMAN_OR_VERIFIED_ASR','approval':'REQUIRES_HASH_BOUND_APPROVAL'}

def main():
    p=argparse.ArgumentParser();p.add_argument('mp4',type=Path);a=p.parse_args();print(json.dumps(probe(a.mp4)))
if __name__=='__main__':main()
