// Original procedural Foley: no external media, microphone, or audio downloads.
const clamp=n=>Math.max(0,Math.min(1,n));

/** Each delivery owns its cues. Consume once at the rendered time, rather than
 * scheduling wall timers that continue offscreen or after a renderer is replaced. */
export function createBowlingAudioTrack(result,events,scale){
 const cues=[{kind:'release',at:0},{kind:'pit',at:result.duration*scale},
   ...Array.from(events.values(),e=>({kind:'pin',at:e.t*scale}))];
 if(Number.isFinite(result.gutterTime))cues.push({kind:'gutter',at:result.gutterTime*scale});
 cues.sort((a,b)=>a.at-b.at);
 let i=0,returnIndex=0;
 const returns=[{kind:'conveyor',at:.16},{kind:'lift',at:.60},{kind:'rack',at:.96}];
 return {
   roll(ms){const hits=[];while(i<cues.length&&cues[i].at<=ms){
     const cue=cues[i++];if(ms-cue.at<=300)hits.push(cue.kind);
   }
   // A cascading strike gets a denser clatter without stacking ten loud voices.
   const count=hits.filter(kind=>kind==='pin').length;
   const sounds=hits.filter(kind=>kind!=='pin').map(kind=>({kind,strength:1}));
   if(count)sounds.push({kind:'pin',strength:Math.min(1,.46+count*.16)});
   return sounds;},
   returning(phase){const sounds=[];while(returnIndex<returns.length&&returns[returnIndex].at<=phase){
    const cue=returns[returnIndex++];if(phase-cue.at<.34)sounds.push({kind:cue.kind,strength:1});
   }return sounds;}
 };
}

export function createBowlingAudio({Context=globalThis.AudioContext||globalThis.webkitAudioContext,visible=()=>globalThis.document?.visibilityState!=='hidden',muted=false}={}){
 let ctx,master,noise,rolling,rollGain,rollFilter,disposed=false,pending=null;
 const voices=new Set();
 const canPlay=()=>!disposed&&!muted&&visible()&&ctx?.state==='running';
 function unlock(){
  if(disposed||muted||!Context)return Promise.resolve(false);
  if(pending)return pending;
  try{
   if(!ctx){
    ctx=new Context();master=ctx.createGain();master.gain.value=.42;
    const compressor=ctx.createDynamicsCompressor();compressor.threshold.value=-14;
    master.connect(compressor);compressor.connect(ctx.destination);
    noise=ctx.createBuffer(1,Math.ceil(ctx.sampleRate*1.2),ctx.sampleRate);
    const samples=noise.getChannelData(0);let seed=0x26821,low=0;
    for(let i=0;i<samples.length;i++){seed=(Math.imul(seed,1664525)+1013904223)>>>0;const white=seed/2147483648-1;low=.84*low+.16*white;samples[i]=.65*white+.35*low;}
   }
   if(ctx.state==='running')return Promise.resolve(true);
   pending=Promise.resolve(ctx.resume()).then(()=>canPlay(),()=>false).finally(()=>{pending=null;});
   return pending;
  }catch{return Promise.resolve(false);}
 }
 function stopRoll(){
   if(rolling){try{rolling.stop();}catch{}rolling.disconnect();rollFilter?.disconnect();rollGain?.disconnect();}
   rolling=rollGain=rollFilter=null;
 }
 function roll(speed){
   if(!canPlay()||speed<.05){stopRoll();return;}
   try{
    if(!rolling){rolling=ctx.createBufferSource();rolling.buffer=noise;rolling.loop=true;
     rollFilter=ctx.createBiquadFilter();rollFilter.type='lowpass';rollGain=ctx.createGain();rollGain.gain.value=0;
     rolling.connect(rollFilter);rollFilter.connect(rollGain);rollGain.connect(master);rolling.start();
    }
    const s=clamp(speed/11),now=ctx.currentTime;
    rollFilter.frequency.setTargetAtTime(135+355*s,now,.06);
    rollGain.gain.setTargetAtTime(.055+.18*s,now,.04);
   }catch{stopRoll();}
 }
 const recipes={
  release:[.105,170,.38,62],pin:[.20,1950,.64,265],gutter:[.15,410,.36,93],
  pit:[.16,190,.50,75],conveyor:[.23,265,.23,49],lift:[.15,530,.26,112],rack:[.13,740,.32,155]
 };
 function play(kind,strength=1){
  if(!canPlay()||voices.size>=8||!recipes[kind])return false;
  const [duration,frequency,gain,body]=recipes[kind],t=ctx.currentTime;
  try{
   const source=ctx.createBufferSource(),filter=ctx.createBiquadFilter(),amp=ctx.createGain();
   const oscillator=ctx.createOscillator(),bodyGain=ctx.createGain();
   const level=gain*clamp(strength);
   source.buffer=noise;filter.type='bandpass';filter.frequency.value=frequency;filter.Q.value=kind==='pin'?.58:.85;
   amp.gain.setValueAtTime(.001,t);amp.gain.exponentialRampToValueAtTime(Math.max(.002,level),t+.004);
   amp.gain.exponentialRampToValueAtTime(.001,t+duration);
   oscillator.type='sine';oscillator.frequency.setValueAtTime(body,t);oscillator.frequency.exponentialRampToValueAtTime(body*.62,t+duration);
   bodyGain.gain.setValueAtTime(level*.32,t);bodyGain.gain.exponentialRampToValueAtTime(.001,t+duration);
   source.connect(filter);filter.connect(amp);amp.connect(master);oscillator.connect(bodyGain);bodyGain.connect(master);
   const voice={source,oscillator,nodes:[source,filter,amp,oscillator,bodyGain]};voices.add(voice);
   source.onended=()=>{voices.delete(voice);voice.nodes.forEach(n=>n.disconnect());};
   source.start(t);source.stop(t+duration);oscillator.start(t);oscillator.stop(t+duration);
   return true;
  }catch{return false;}
 }
 function silence(){stopRoll();for(const v of voices){try{v.source.stop();v.oscillator.stop();}catch{}v.nodes.forEach(n=>n.disconnect());}voices.clear();}
 return {
   unlock,play,roll,stopRoll,silence,
   setMuted(value){muted=Boolean(value);if(muted)silence();},
   dispose(){if(disposed)return;disposed=true;silence();try{master?.disconnect();ctx?.close().catch(()=>{});}catch{}}
 };
}
