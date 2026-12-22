// Presentation only: one clock for club contact, ball replay and acoustic events.
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const ease=x=>{x=clamp(x,0,1);return x*x*(3-2*x);};
export function golfSwingTimeline(club,power=1,reduced=false,duration=Infinity){
 const putt=club==='putter';
 const contact=reduced?.20:putt?.38:.68;
 // Complete the relaxed return before playback ends, including short putts.
 const budget=Math.min(reduced?.37:putt?.57:.82,Math.max(.12,(duration+.24)/1.5));
 const peak=contact+budget*.56,finish=contact+budget;
 return {contact,peak,finish,amplitude:(putt?.18+(.12*power):.64+.48*power)*(reduced?.55:1)};
}
export function sampleGolfSwing(elapsed,timeline){
 const {contact,peak,finish,amplitude}=timeline;
 const top=contact*.72;
 if(elapsed<=top)return {arc:-amplitude*ease(elapsed/top),settle:0};
 if(elapsed<=contact){const u=clamp((elapsed-top)/(contact-top),0,1);return {arc:-amplitude*(1-u*u),settle:0};}
 if(elapsed<=peak)return {arc:amplitude*.94*Math.sin(clamp((elapsed-contact)/(peak-contact),0,1)*Math.PI/2),settle:0};
 const settle=ease((elapsed-peak)/(finish-peak));
 return {arc:amplitude*.94*(1-settle),settle};
}
export function golfSoundEvents(shot){
 const result=[{t:0,kind:'strike'}];let previous=shot.samples[0]?.phase;
 for(const s of shot.samples.slice(1)){
  if(s.phase===previous)continue;
  if(s.phase==='bounce'||s.phase==='cup'||s.phase==='water')result.push({t:s.t,kind:s.phase});
  else if(s.phase==='roll'&&['flight','bounce'].includes(previous))result.push({t:s.t,kind:'land'});
  previous=s.phase;
 }
 return result;
}
// The frame audio clock must not replay a stale sequence of impacts after a stall.
export function drainGolfSounds(events,index,time,window=.42){
 let latest=null;
 while(index<events.length&&events[index].t<=time){
  const event=events[index++];
  if(time-event.t<=window)latest=event;
 }
 return {index,event:latest};
}
export function createGolfAudio(){
 let ctx,master,noise,disposed=false,muted=false;
 function unlock(){
  if(disposed||muted)return;
  try{
   if(!ctx){
    const C=globalThis.AudioContext||globalThis.webkitAudioContext;if(!C)return;
    ctx=new C();master=ctx.createGain();master.gain.value=.28;master.connect(ctx.destination);
    noise=ctx.createBuffer(1,Math.ceil(ctx.sampleRate*.5),ctx.sampleRate);
    const data=noise.getChannelData(0);let seed=271;
    for(let i=0;i<data.length;i++){seed=(Math.imul(1664525,seed)+1013904223)>>>0;data[i]=seed/2147483648-1;}
   }
   if(ctx.state==='suspended')void ctx.resume().catch(()=>{});
  }catch{/* Audio availability never gates gameplay. */}
 }
 function emit(kind,club,power){
  if(!ctx||ctx.state!=='running'||disposed||muted)return false;
  const t=ctx.currentTime;
  function hiss(freq,q,amp,dur){
   const s=ctx.createBufferSource();s.buffer=noise;
   const f=ctx.createBiquadFilter();f.type='bandpass';f.frequency.value=freq;f.Q.value=q;
   const g=ctx.createGain();g.gain.setValueAtTime(amp,t);g.gain.exponentialRampToValueAtTime(.0001,t+dur);
   s.connect(f).connect(g).connect(master);s.start(t);s.stop(t+dur);
   s.onended=()=>{s.disconnect();f.disconnect();g.disconnect();};
  }
  function ping(freq,end,amp,dur,delay=0){
   const start=t+delay,s=ctx.createOscillator(),g=ctx.createGain();s.type='sine';
   s.frequency.setValueAtTime(freq,start);s.frequency.exponentialRampToValueAtTime(end,start+dur);
   g.gain.setValueAtTime(amp,start);g.gain.exponentialRampToValueAtTime(.0001,start+dur);
   s.connect(g).connect(master);s.start(start);s.stop(start+dur);s.onended=()=>{s.disconnect();g.disconnect();};
  }
  switch(kind){
   case 'strike': {const p=.35+.65*power;hiss(club==='putter'?1850:3200,1.2,.38*p,.045);ping(club==='driver'?1220:club==='putter'?820:1480,520,.25*p,.08);break;}
   case 'bounce':case 'land':hiss(520,1,.31,.10);ping(147,72,.17,.095);break;
   case 'roll':hiss(750,.65,.06,.2);break;
   case 'cup':ping(510,385,.21,.14);ping(760,470,.14,.10,.055);hiss(1000,1,.16,.09);break;
   case 'water':hiss(1150,.6,.38,.39);ping(220,75,.19,.22);break;
   default:return false;
  }
  return true;
 }
 return {unlock,emit,mute(value){muted=Boolean(value);if(master)master.gain.value=muted?0:.28;},
  dispose(){disposed=true;if(master)master.disconnect();if(ctx)void ctx.close().catch(()=>{});}};
}
