export type Surface='powder'|'compacted'|'ice';
export interface SnowAudioState { speed:number; surface:Surface; grounded:boolean; brake?:number; slip?:number; paused?:boolean; }
const unit=(x=0)=>Number.isFinite(x)?Math.max(0,Math.min(1,x)):0;
export function snowAudioMix({speed,surface,grounded,brake=0,slip=0,paused=false}:SnowAudioState){
 const v=Number.isFinite(speed)?Math.max(0,Math.min(38,speed)):0,p=unit(v/24),contact=grounded?unit(v/2):0,load=unit(brake*.7+Math.abs(slip)*.6);
 const powder=surface==='powder',ice=surface==='ice';
 return {wind:paused?0:.012+.11*p**1.5,windHz:180+950*p,
     runner:paused?0:contact*(.045+.075*p+.052*load)*(powder?.78:ice?.92:1),runnerHz:(powder?420:ice?1700:940)+(powder?380:1450)*p,
     grit:paused?0:contact*(.02+.045*p+.08*load)*(powder?1.05:ice?.48:.85),gritHz:(powder?960:ice?3900:2400)+1500*p,
     edge:paused?0:contact*(ice?.03:.009)*(p+.85*load),edgeHz:(ice?1300:720)+p*(ice?2400:950)};
}
interface Layer { source:AudioBufferSourceNode; filter:BiquadFilterNode; volume:GainNode; }
const set=(param:AudioParam,v:number,at:number)=>param.setTargetAtTime(v,at,.06);
/** Original procedural effects; no music or external recordings. Instantiated only after the player's gesture. */
export class SnowSledAudio {
 private ctx:AudioContext|null=null;private master:GainNode|null=null;private layers:Layer[]=[];private noise:AudioBuffer|null=null;private active=false;private muted=false;private disposed=false;
 private transient=new Set<AudioScheduledSourceNode>();
 private elasticNodes=new Set<AudioNode>();
 private seed=0xf1459d8;
 private random(){this.seed=(Math.imul(this.seed,1664525)+1013904223)>>>0;return this.seed/4294967296;}
 async unlock(){if(this.disposed)return false;if(!this.ctx){const ctor=window.AudioContext??(window as typeof window&{webkitAudioContext?:typeof AudioContext}).webkitAudioContext;if(!ctor)return false;
 try{const c=new ctor();this.ctx=c;this.master=c.createGain();this.master.gain.value=this.muted?0:.65;this.master.connect(c.destination);this.noise=c.createBuffer(1,Math.ceil(c.sampleRate*3),c.sampleRate);const data=this.noise.getChannelData(0);for(let i=0;i<data.length;i++)data[i]=this.random()*2-1;
 for(const band of ['lowpass','bandpass','highpass','bandpass'] as BiquadFilterType[]){const source=c.createBufferSource();source.buffer=this.noise;source.loop=true;const filter=c.createBiquadFilter();filter.type=band;filter.Q.value=band==='bandpass'?.8:.25;const volume=c.createGain();volume.gain.value=0;source.connect(filter).connect(volume).connect(this.master);source.start(0,this.random()*2);this.layers.push({source,filter,volume});}}
 catch{this.dispose();return false;}}
 try{await this.ctx.resume();this.active=this.ctx.state==='running';return this.active;}catch{return false;}}
 setMuted(muted:boolean){this.muted=muted;if(this.ctx&&this.master)set(this.master.gain,muted?0:.65,this.ctx.currentTime);}
 update(state:SnowAudioState){if(!this.ctx||!this.active||this.disposed)return;const m=snowAudioMix(state),t=this.ctx.currentTime;
 const rows=[[m.wind,m.windHz],[m.runner,m.runnerHz],[m.grit,m.gritHz],[m.edge,m.edgeHz]];this.layers.forEach((l,i)=>{set(l.volume.gain,rows[i][0],t);set(l.filter.frequency,rows[i][1],t);});}
 /** Bounded snow impact with low body thump and a short granular burst. */
 impact(strength:number){const c=this.ctx;if(!c||!this.noise||!this.master||!this.active||this.disposed||this.transient.size>=6)return;const v=unit(strength);if(v<.06)return;const t=c.currentTime;
 const src=c.createBufferSource();src.buffer=this.noise;const bp=c.createBiquadFilter();bp.type='bandpass';bp.frequency.value=420+v*760;bp.Q.value=.6;const g=c.createGain();g.gain.setValueAtTime(.001,t);g.gain.exponentialRampToValueAtTime(.12*v+.014,t+.012);g.gain.exponentialRampToValueAtTime(.001,t+.21);src.connect(bp).connect(g).connect(this.master);this.transient.add(src);src.onended=()=>{this.transient.delete(src);src.disconnect();bp.disconnect();g.disconnect();};src.start(t,this.random()*2,.22);
 const osc=c.createOscillator();osc.type='sine';osc.frequency.setValueAtTime(76+v*36,t);osc.frequency.exponentialRampToValueAtTime(39,t+.11);const low=c.createGain();low.gain.setValueAtTime(.10*v+.001,t);low.gain.exponentialRampToValueAtTime(.001,t+.14);osc.connect(low).connect(this.master);this.transient.add(osc);osc.onended=()=>{this.transient.delete(osc);osc.disconnect();low.disconnect();};osc.start(t);osc.stop(t+.15);}
 /** One quiet, non-musical piece of game-only cloth/recoil foley at actual GO. */
 elasticRelease(){const c=this.ctx;if(!c||!this.noise||!this.master||!this.active||this.muted||this.disposed||c.state!=='running'||this.transient.size>=6)return;
  const t=c.currentTime,source=c.createBufferSource(),band=c.createBiquadFilter(),low=c.createBiquadFilter(),gain=c.createGain();
  source.buffer=this.noise;band.type='bandpass';band.Q.value=.78;
  band.frequency.setValueAtTime(1050,t);band.frequency.exponentialRampToValueAtTime(420,t+.16);
  low.type='lowpass';low.frequency.value=2350;
  gain.gain.setValueAtTime(.001,t);gain.gain.exponentialRampToValueAtTime(.044,t+.012);
  gain.gain.exponentialRampToValueAtTime(.018,t+.058);gain.gain.exponentialRampToValueAtTime(.001,t+.24);
  source.connect(band).connect(low).connect(gain).connect(this.master);
  const nodes=[source,band,low,gain];for(const n of nodes)this.elasticNodes.add(n);
  this.transient.add(source);let cleaned=false;
  const cleanup=()=>{if(cleaned)return;cleaned=true;this.transient.delete(source);for(const n of nodes){this.elasticNodes.delete(n);try{n.disconnect()}catch{}}};
  source.onended=cleanup;try{source.start(t,this.random()*2,.25)}catch{cleanup();}
 }
 cue(kind:'countdown'|'go'|'finish'){const c=this.ctx;if(!c||!this.master||!this.active||this.disposed||this.transient.size>=6)return;const t=c.currentTime,osc=c.createOscillator(),gain=c.createGain();osc.type='sine';osc.frequency.value=kind==='countdown'?520:kind==='go'?790:660;const d=kind==='countdown'?.11:.24;gain.gain.setValueAtTime(.002,t);gain.gain.exponentialRampToValueAtTime(.075,t+.017);gain.gain.exponentialRampToValueAtTime(.001,t+d);osc.connect(gain).connect(this.master);this.transient.add(osc);osc.onended=()=>{this.transient.delete(osc);osc.disconnect();gain.disconnect();};osc.start(t);osc.stop(t+d+.015);}
 dispose(){if(this.disposed)return;this.disposed=true;this.active=false;for(const l of this.layers){try{l.source.stop()}catch{}l.source.disconnect();l.filter.disconnect();l.volume.disconnect();}for(const src of this.transient){try{src.stop()}catch{}src.disconnect();}this.transient.clear();for(const n of this.elasticNodes){try{n.disconnect()}catch{}}this.elasticNodes.clear();this.layers=[];this.master?.disconnect();void this.ctx?.close().catch(()=>{});this.ctx=null;this.master=null;this.noise=null;}
}
