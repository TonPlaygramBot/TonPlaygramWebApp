from pathlib import Path
import hashlib,json, wave
import numpy as np
from piper_tts import PiperVoice,SynthesisConfig
from importlib.metadata import version
assert version('piper-tts')=='1.9.3'
p=Path('sq_AL-edon-medium.onnx')
assert hashlib.sha256(p.read_bytes()).hexdigest()=='d919777edf1c22d4cd34a34eae4f2e41fd5d3882c0d778d5c90b1832a079b912'
assert hashlib.sha256(Path(str(p)+'.json').read_bytes()).hexdigest()=='16aebd81e968327c28410916437e69939d7c3000bf3945717619e1a4d943d839'
voice=PiperVoice.load(p)
lines=[
(19,'Shqipëria e shqiptarëve!','call'), (20,'Drejtësi për të gjithë!','chorus'),
(21,'Policia e krimit!','chorus'), (22,'O roje, o roje!','call'),
(23,'Belino, Belino!','chorus'), (24,'O pushtet, ku je?','call'),
(25,'Na dëgjo, na dëgjo!','chorus'), (26,'Mos më prek!','reaction'),
(27,'Mos më shty!','reaction'), (28,'Turp! Duam përgjegjësi!','chorus'),
(29,'Kujdes! A je mirë?','reaction'), (30,'A të duhet ndihmë?','reaction')]
out=Path('bank');out.mkdir(exist_ok=True)
manifest=[]
for n,text,kind in lines:
    takes=[]
    count=5 if kind=='chorus' else 1
    for idx in range(count):
        temp=out/f'take-{n}-{idx}.wav'
        pace=(.88,.91,.94,.9,.96)[idx] if kind!='reaction' else 1.0
        with wave.open(str(temp),'wb') as w:voice.synthesize_wav(text,w,syn_config=SynthesisConfig(length_scale=pace,volume=.8,noise_scale=.52+idx*.035,noise_w_scale=.333+idx*.02,sentence_silence=.06))
        with wave.open(str(temp),'rb') as w: assert w.getframerate()==22050 and w.getnchannels()==1 and w.getsampwidth()==2; y=np.frombuffer(w.readframes(w.getnframes()),dtype='<i2').astype(float)/32768
        takes.append(y);temp.unlink()
    offsets=[0,0.021,0.047,0.079,0.119]
    y=np.zeros(max(len(take)+round(offsets[i]*22050) for i,take in enumerate(takes)))
    for i,take in enumerate(takes):
        offset=round(offsets[i]*22050);y[offset:offset+len(take)]+=take*(1 if i==0 else .66)
    # Mix all takes into a single bounded stream; no claim of distinct speakers.
    peak=np.max(np.abs(y));assert peak>.05
    y=(y/peak)*(.87 if kind in ('chorus','call') else .75)
    y=np.int16(np.clip(y,-.99,.99)*32767)
    ident=f'line-{n:02}'; wav=out/(ident+'.wav')
    with wave.open(str(wav),'wb') as w:w.setnchannels(1);w.setsampwidth(2);w.setframerate(22050);w.writeframes(y.tobytes())
    assert len(y)<22050*8
    manifest.append(dict(id=ident,text=text,kind=kind,audio=wav.name,durationSamples=len(y),audioSha256=hashlib.sha256(wav.read_bytes()).hexdigest(),takes=count,synthetic=True))
    print(ident,kind,round(len(y)/22050,2))
(out/'chorus-alignment.json').write_text(json.dumps({'schemaVersion':1,'model':'sq_AL-edon-medium','sha256':hashlib.sha256(p.read_bytes()).hexdigest(),'sampleRate':22050,'lines':manifest},ensure_ascii=False,separators=(',',':'))+'\n')
