import {ROYALE_GAIT_CLIPS as clips} from './royaleGaitData.mjs';
const unit=(n,max=1)=>Number.isFinite(n)?Math.max(0,Math.min(max,n)):0;
const phase=p=>p-Math.floor(p);
const lerp=(a,b,t)=>a+(b-a)*t;
const kinds=['walk','crouch','jog','sprint'];
const blendedWeights=motion=>kinds.map((kind,i)=>{
 const origin=motion.source?.[i]??Number(kind===motion.from);
 return lerp(origin,Number(kind===motion.kind),motion.mix);
});
export function advanceRoyaleAuthoredGait(previous,speed,crouch,sprint,dt,active=true){
 if(!active)return undefined;
 const velocity=unit(speed,13),delta=unit(dt,.1);
 const kind=velocity<.22?'idle':crouch?'crouch':sprint?'sprint':velocity>=3.35?'jog':'walk';
 if(kind==='idle')return undefined;
 const target=kind==='crouch'?1.85:kind==='walk'?2.8:kind==='jog'?6.2:10.7;
 const pace=Math.max(.64,Math.min(1.46,velocity/target));
 const time=phase((previous?.phase??0)+delta*pace/clips[kind].duration);
 const changed=!!previous&&previous.kind!==kind;
 const from=changed?previous.kind:previous?.from;
 const mix=from?Math.min(1,(changed?0:previous.mix)+delta*8):1;
 // On interruption, use the pose mixture already on screen, not the
 // previous destination clip. The fixed-size source cannot grow with jitter.
 const source=mix<1?(changed?(previous.from?blendedWeights(previous):undefined):previous?.source):undefined;
 return {kind,phase:time,from:mix<1?from:undefined,source,mix,
  weight:lerp(previous?.weight??0,Math.min(1,velocity/.75),1-Math.exp(-17*delta))};
}
const scale={walk:[.35,.46,.53],crouch:[.35,.58,.47],jog:[.4,.31,.68],sprint:[.4,.35,.86]};
function axis(kind,side,t,i){
 const frames=clips[kind].tracks[side],p=t*(frames.length-1),a=Math.min(frames.length-2,Math.floor(p));
 return lerp(frames[a][i],frames[a+1][i],p-a)*scale[kind][i];
}
/** Foot offsets only. Measured travel sets stride direction. Motion does not
 * drive root translation, collision, running speed, or the camera. */
export function sampleRoyaleAuthoredFoot(motion,side,dx,dz,out){
 const d=Math.hypot(dx,dz),x=d>.001&&Number.isFinite(d)?dx/d:0,z=d>.001&&Number.isFinite(d)?dz/d:1;
 const value=i=>{
  const target=axis(motion.kind,side,motion.phase,i);
  if(!motion.from)return target;
  const origin=motion.source
   ?kinds.reduce((sum,kind,j)=>sum+(motion.source[j]>0?motion.source[j]*axis(kind,side,motion.phase,i):0),0)
   :axis(motion.from,side,motion.phase,i);
  return lerp(origin,target,motion.mix);
 };
 const lateral=value(0),forward=value(2);
 return out.set(lateral*z+forward*x,Math.max(0,value(1)),forward*z-lateral*x);
}
