import asyncio,json,pathlib,subprocess,sys,tempfile,urllib.request,wave
import edge_tts
root=pathlib.Path(__file__).resolve().parent
lessons=json.loads((root/'lezioni.json').read_text(encoding='utf-8'))
out=root/'audio';out.mkdir(exist_ok=True)
def run(*a,**kw):subprocess.run(a,check=True,**kw)
async def online(p):
    for i,l in enumerate(lessons):
        await edge_tts.Communicate(l['title']+'. '+l['text'],'it-IT-DiegoNeural').save(str(p/f'{i:02}.mp3'))
        if (p/f'{i:02}.mp3').stat().st_size<5000:raise RuntimeError('short audio')
def offline(p):
    run(sys.executable,'-m','pip','install','piper-tts')
    base='https://huggingface.co/rhasspy/piper-voices/resolve/main/it/it_IT/paola/medium/'
    model=p/'it_IT-paola-medium.onnx'
    urllib.request.urlretrieve(base+model.name,model)
    urllib.request.urlretrieve(base+model.name+'.json',str(model)+'.json')
    for i,l in enumerate(lessons):
        run(sys.executable,'-m','piper','-m',str(model),'-f',str(p/f'{i:02}.wav'),input=(l['title']+'. '+l['text']).encode('utf-8'))
with tempfile.TemporaryDirectory() as tmp:
    p=pathlib.Path(tmp)
    try:
        asyncio.run(online(p));ext='mp3';voice='Microsoft Diego Neural'
    except Exception as e:
        print('Online TTS unavailable:',repr(e),flush=True);offline(p);ext='wav';voice='Piper Paola medium'
    chapters=[];position=0
    with wave.open(str(p/'all.wav'),'wb') as target:
        target.setnchannels(1);target.setsampwidth(2);target.setframerate(24000)
        for i,l in enumerate(lessons):
            f=p/f'{i:02}-norm.wav'
            run('ffmpeg','-nostdin','-v','error','-y','-i',str(p/f'{i:02}.{ext}'),'-ar','24000','-ac','1','-c:a','pcm_s16le',str(f))
            with wave.open(str(f),'rb') as w:
                count=w.getnframes();chapters.append({'id':l['id'],'title':l['title'],'start':position/24000})
                target.writeframes(w.readframes(count));target.writeframes(bytes(19200));position+=count+9600
    run('ffmpeg','-nostdin','-v','error','-y','-i',str(p/'all.wav'),'-c:a','libmp3lame','-b:a','64k','-metadata','title=Scuola Audio OCME',str(out/'continuo.mp3'))
    (out/'manifest.json').write_text(json.dumps({'version':'ocme-v2','file':'continuo.mp3','voice':voice,'duration':position/24000,'chapters':chapters},ensure_ascii=False,indent=2),encoding='utf-8')
    print('Generated',position/24000,'seconds',voice)
