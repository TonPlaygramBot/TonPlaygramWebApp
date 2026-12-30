#!/usr/bin/env python3
"""Copy existing pinned builder preview output into disjoint civic bank IDs and validate."""
import hashlib, json, math, shutil, struct, wave
from pathlib import Path

p=Path(__file__).resolve().parent
source=json.loads((p/'officer-dialogue.json').read_text())['lines']
manifest=json.loads((p/'officer-preview/alignment.json').read_text())
cache=json.loads((p/'officer-cache/manifest.json').read_text())
assert len(source)==len(manifest['lines'])==len(cache['lines'])==8
assert manifest['sampleRate']==22050 and manifest['engine']=='1.9.3'
dest=p/'officer-bank'; dest.mkdir(exist_ok=True)
scenario_for=lambda n: 'greeting' if n<=10 or n>=35 else 'promenade' if n<=14 else 'cafe' if n<=18 else 'community' if n<=22 else 'check_in' if n<=26 else 'farewell' if n<=30 else 'peaceful_civic'
records=[]; stats=[]; raw_phones=set()
for s,preview,d in zip(source,manifest['lines'],cache['lines']):
    ident=s['id']; n=int(ident[-2:])
    assert preview['text']==s['text']==d['text']
    wav=dest/(ident+'.wav')
    shutil.copyfile(p/'officer-preview'/preview['audio'],wav)
    digest=hashlib.sha256(wav.read_bytes()).hexdigest()
    assert digest==d['audioSha256']
    with wave.open(str(wav),'rb') as f:
        count=f.getnframes(); rate=f.getframerate()
        assert rate==22050 and f.getnchannels()==1 and f.getsampwidth()==2
        samples=struct.unpack('<%dh'%count,f.readframes(count))
    peak=max(abs(x) for x in samples)
    rms=math.sqrt(sum(x*x for x in samples)/count)
    assert 0<count<rate*5 and peak<32767 and peak>1000 and rms>100
    cues=preview['cues']
    assert cues and cues[0]['startSample']==0 and cues[-1]['endSample']==count==preview['durationSamples']
    assert all(x['startSample']<x['endSample'] for x in cues) and all(a['endSample']==b['startSample'] for a,b in zip(cues,cues[1:]))
    raw_phones.update(c['phoneme'] for c in cues)
    rec={**preview,'id':ident,'audio':wav.name,'scenario':'fictional_public_safety',
            'emotion':s['emotion'],'intensity':s['intensity'],'audioSha256':digest,
            'voiceProfile':'edon-generic-male','synthetic':True}
    records.append(rec)
    stats.append({'id':ident,'samples':count,'duration':count/rate,'peak':peak,'rms':round(rms,2),'cues':len(cues),'bytes':wav.stat().st_size})
manifest['lines']=records
assert [r['id'] for r in records]==[f'line-{n:02}' for n in range(39,47)]
assert len(set(r['text'] for r in records))==8
manifest['description']='Original fictional game public-safety announcements. Generic synthetic Albanian male voice; no real officer imitation, agency recordings or real-world orders.'
(dest/'officer-alignment.json').write_text(json.dumps(manifest,ensure_ascii=False,separators=(',',':'))+'\n')
(p/'officer-evidence.json').write_text(json.dumps({'lineCount':8,'allTimelinesExact':True,'totalSeconds':sum(r['duration'] for r in stats),'totalBytes':sum(r['bytes'] for r in stats),'totalPhonemeCues':sum(r['cues'] for r in stats),'phonemes':sorted(raw_phones),'stats':stats},ensure_ascii=False,indent=2)+'\n')
print('lines',len(stats),'samples',sum(r['samples'] for r in stats),'duration',round(sum(r['duration'] for r in stats),3),'raw cues',sum(r['cues'] for r in stats),'bytes',sum(r['bytes'] for r in stats),'peak range',min(r['peak'] for r in stats),max(r['peak'] for r in stats),'RMS range',min(r['rms'] for r in stats),max(r['rms'] for r in stats))
print('phones',sorted(raw_phones))
print('all exact')
