#!/usr/bin/env python3
"""Build cached sample-aligned Albanian NPC dialogue offline; Python/Piper tool only."""
from __future__ import annotations
import argparse, hashlib, json, math, os, re, shutil, tempfile, wave
from pathlib import Path
from importlib.metadata import version
from piper_tts import PiperVoice, SynthesisConfig

MODEL_HASH = "d919777edf1c22d4cd34a34eae4f2e41fd5d3882c0d778d5c90b1832a079b912"
CONFIG_HASH = "16aebd81e968327c28410916437e69939d7c3000bf3945717619e1a4d943d839"
ENGINE = "1.9.3"
VOICE = "sq_AL-edon-medium"
V = {"sil":"_ ^ $ . , ! ? : ; - … ˈ ˌ | ‖ h", "PP":"p b m", "FF":"f v ʋ", "TH":"θ ð", "DD":"t d l ɫ", "kk":"k g ɡ c ɟ ŋ x ɣ", "CH":"ʃ ʒ tʃ dʒ t͡ʃ d͡ʒ ɕ ʑ", "SS":"s z ts dz t͡s d͡z", "nn":"n ɲ ɳ", "RR":"ɾ r ɹ ɻ ʀ ʁ", "aa":"a ɑ ɐ æ", "E":"ɛ e ə ɜ ɘ ʌ", "ih":"i ɪ j ɨ", "oh":"o ɔ", "ou":"u ʊ w y ʏ"}
MAP = {phoneme:viseme for viseme,phones in V.items() for phoneme in phones.split()}
DIPHTHONG={"ɔɪ":("oh","ih"), "aɪ":("aa","ih"), "eɪ":("E","ih"), "aʊ":("aa","ou"), "əʊ":("E","ou")}
EMOTIONS=set("neutral happiness anger fear sadness surprise disgust pain stress suspicion confusion exhaustion sarcasm shouting whispering laughing".split())
def sha(path: Path) -> str:
    return hashlib.file_digest(path.open("rb"),"sha256").hexdigest()
def finite_num(value, lower, upper, label):
    if isinstance(value,bool) or not isinstance(value,(float,int)) or not math.isfinite(value) or not lower<=value<=upper:
        raise ValueError(f"{label} must be in [{lower},{upper}]")
    return float(value)
def normalize(row):
    if not isinstance(row,dict): raise ValueError("lines must be objects")
    ident=row.get("id")
    if not isinstance(ident,str) or not re.fullmatch(r"[A-Za-z0-9_-]{1,64}",ident): raise ValueError("unsafe/missing line id")
    text=row.get("text")
    if not isinstance(text,str) or not text.strip() or len(text)>1000: raise ValueError(f"invalid text for {ident}")
    emotion=row.get("emotion","neutral")
    if emotion not in EMOTIONS: raise ValueError(f"unknown emotion {emotion}")
    if row.get("voice",VOICE)!=VOICE: raise ValueError("only pinned Edon voice is supported")
    return {"id":ident,"text":text.strip(),"language":"sq-AL","voice":VOICE,
      "emotion":emotion,"intensity":finite_num(row.get("intensity",0.0),0,1,"intensity"),
      "settings":{"lengthScale":finite_num(row.get("lengthScale",1.0),.6,1.75,"lengthScale"),
      "volume":finite_num(row.get("volume",.9),.05,1,"volume"),
      "noiseScale":finite_num(row.get("noiseScale",.5),0,1,"noiseScale"),
      "noiseW":finite_num(row.get("noiseW",.333),0,1,"noiseW"),
      "sentenceSilence":finite_num(row.get("sentenceSilence",.12),0,1,"sentenceSilence")}}
def cache_key(row):
    payload={"text":row["text"],"settings":row["settings"],"model":MODEL_HASH,"config":CONFIG_HASH,"engine":ENGINE,"schemaVersion":1,"mappingVersion":1}
    return hashlib.sha256(json.dumps(payload,sort_keys=True,ensure_ascii=False).encode()).hexdigest()
def cues_from(alignments,n):
    cursor=0; cues=[]
    for a in alignments:
        p=a.phoneme; amt=int(a.num_samples)
        if amt<0: raise ValueError("negative alignment")
        end=cursor+amt
        if amt:
            if p in DIPHTHONG and amt>=2:
                pivot=cursor+min(amt-1,max(1,round(amt*.65)))
                cues.extend([{"startSample":cursor,"endSample":pivot,"phoneme":p,"viseme":DIPHTHONG[p][0]},
                             {"startSample":pivot,"endSample":end,"phoneme":p,"viseme":DIPHTHONG[p][1]}])
            else:
                if not p or p.isspace(): v="sil"
                elif p in MAP: v=MAP[p]
                elif p in DIPHTHONG:v=DIPHTHONG[p][0]
                else: raise ValueError(f"Unmapped positive-duration phoneme {p!r}; review mapping")
                cues.append({"startSample":cursor,"endSample":end,"phoneme":p,"viseme":v})
        cursor=end
    if not cues or cursor!=n or cues[0]["startSample"]!=0 or cues[-1]["endSample"]!=n or any(a["endSample"]!=b["startSample"] for a,b in zip(cues,cues[1:])):
        raise ValueError("alignment is absent or does not cover actual audio samples; skip publication")
    return cues
def verify_cache(wav,meta,key):
    try:
        d=json.loads(meta.read_text())
        with wave.open(str(wav),"rb") as f:
            n=f.getnframes(); rate=f.getframerate()
            if f.getnchannels()!=1 or f.getsampwidth()!=2: return None
        cues=d["cues"]
        if (d["cacheKey"]!=key or d["audioSha256"]!=sha(wav) or d["durationSamples"]!=n or d["sampleRate"]!=rate or not cues or cues[0]["startSample"]!=0 or cues[-1]["endSample"]!=n or any(c["startSample"]<0 or c["endSample"]<=c["startSample"] for c in cues) or any(a["endSample"]!=b["startSample"] for a,b in zip(cues,cues[1:]))): return None
        return d
    except (OSError, ValueError, KeyError, TypeError, wave.Error, EOFError): return None
def atomic_json(path,data):
    with tempfile.NamedTemporaryFile("w",encoding="utf-8",dir=path.parent,delete=False) as f:
        tmp=Path(f.name);json.dump(data,f,ensure_ascii=False,indent=2);f.write("\n")
    try: os.replace(tmp,path)
    finally: tmp.unlink(missing_ok=True)
def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--model",required=True,type=Path)
    parser.add_argument("--input",required=True,type=Path,help="JSON object {lines:[{id,text,emotion,intensity,lengthScale,volume,noiseScale,noiseW,sentenceSilence}]}")
    parser.add_argument("--out",required=True,type=Path)
    parser.add_argument("--preview-dir",type=Path,help="Optional standalone preview assets (maximum 32 short lines)")
    args=parser.parse_args()
    if version("piper-tts")!=ENGINE: raise SystemExit(f"Expected Piper {ENGINE}; use pinned requirements")
    if sha(args.model)!=MODEL_HASH or sha(Path(str(args.model)+".json"))!=CONFIG_HASH: raise SystemExit("Model/config checksum mismatch; refuse to use")
    obj=json.loads(args.input.read_text(encoding="utf-8"))
    raw=obj.get("lines") if isinstance(obj,dict) else None
    if not isinstance(raw,list) or not 1<=len(raw)<=1000: raise ValueError("Expected 1–1000 lines")
    lines=[normalize(x) for x in raw]
    if len({x["id"] for x in lines})!=len(lines): raise ValueError("duplicate line ids")
    args.out.mkdir(parents=True,exist_ok=True)
    voice=None; manifest={"schemaVersion":1,"model":VOICE,"language":"sq-AL","engine":ENGINE,"modelSha256":MODEL_HASH,"configSha256":CONFIG_HASH,"lines":[]}
    for row in lines:
        key=cache_key(row); wav=args.out/(key+".wav"); meta=args.out/(key+".json")
        d=verify_cache(wav,meta,key); status="cached"
        if not d:
            if voice is None: voice=PiperVoice.load(args.model,include_alignments=True)
            settings=row["settings"]
            with tempfile.NamedTemporaryFile(suffix=".wav",dir=args.out,delete=False) as f: temporary=Path(f.name)
            try:
                with wave.open(str(temporary),"wb") as w:
                    a=voice.synthesize_wav(row["text"],w,syn_config=SynthesisConfig(length_scale=settings["lengthScale"],volume=settings["volume"],noise_scale=settings["noiseScale"],noise_w_scale=settings["noiseW"],sentence_silence=settings["sentenceSilence"]),include_alignments=True)
                with wave.open(str(temporary),"rb") as f: n=f.getnframes(); rate=f.getframerate()
                if not a or not n: raise ValueError("empty audio or absent alignment")
                cues=cues_from(a,n)
                d={"cacheKey":key,"audio":wav.name,"audioSha256":sha(temporary),"sampleRate":rate,"durationSamples":n,"durationSeconds":n/rate,"alignmentSource":"piper-model","cues":cues}
                os.replace(temporary,wav);atomic_json(meta,d);status="generated"
            finally: temporary.unlink(missing_ok=True)
        manifest["lines"].append({**row,**d})
        print(f"{row['id']}: {status}, {d['durationSeconds']:.3f}s, {len(d['cues'])} cues")
    atomic_json(args.out/"manifest.json",manifest)
    if args.preview_dir:
        if len(lines)>32 or any(len(row["text"])>240 or row["durationSamples"]>22050*30 or row["sampleRate"]!=22050 for row in manifest["lines"]):
            raise ValueError("Preview supports at most 32 short lines at 22050 Hz")
        args.preview_dir.mkdir(parents=True,exist_ok=True)
        preview={"schemaVersion":1,"model":VOICE,"engine":ENGINE,"sampleRate":22050,"sha256":MODEL_HASH,"lines":[]}
        for i,row in enumerate(manifest["lines"],1):
            name=f"line-{i:02}"
            raw_cues=[]
            for cue in row["cues"]:
                if raw_cues and raw_cues[-1]["phoneme"]==cue["phoneme"]:
                    raw_cues[-1]["endSample"]=cue["endSample"]
                else:
                    raw_cues.append({k:cue[k] for k in ("phoneme","startSample","endSample")})
            with tempfile.NamedTemporaryFile(dir=args.preview_dir,delete=False) as f:
                temp=Path(f.name)
            try:
                shutil.copyfile(args.out/row["audio"],temp);os.replace(temp,args.preview_dir/(name+".wav"))
            finally: temp.unlink(missing_ok=True)
            preview["lines"].append({"id":name,"text":row["text"],"audio":name+".wav","durationSamples":row["durationSamples"],"alignmentSource":"piper-model","cues":raw_cues})
        atomic_json(args.preview_dir/"alignment.json",preview)

if __name__=="__main__": main()
