/** Optional rendering of an already resolved game event. Changes no gameplay. */
export const REPLAY_DURATION_MS=880;
const supported=new Set(['sniperShotAttack','awpSniperAttack','dragunovAttack']);
const finitePoint=p=>[p.x,p.y,p.z].every(Number.isFinite);
export function latestArcadeReplay(effects,owner,at){
 if(!Array.isArray(effects)||!owner||!Number.isFinite(at))return null;
 for(let i=effects.length-1;i>=0;i--){
  const e=effects[i];
  if(e.kind!=='shot'||e.owner!==owner||!supported.has(e.weapon)||!Number.isFinite(e.at)||at-e.at>8||e.at>at)continue;
  const start={x:e.x,y:e.y,z:e.z},end={x:e.toX,y:e.toY,z:e.toZ};
  if(!finitePoint(start)||!finitePoint(end)||Math.hypot(end.x-start.x,end.y-start.y,end.z-start.z)<4)continue;
  return {start,end};
 }
 return null;
}
const lerp=(a,b,k)=>a+(b-a)*k;
export function arcadeReplayFrame(clip,elapsed){
 if(!clip||!Number.isFinite(elapsed)||elapsed<0||elapsed>=REPLAY_DURATION_MS)return null;
 const k=elapsed/REPLAY_DURATION_MS,p=k*k*(3-2*k),{start,end}=clip;
 const facing={x:end.x-start.x,y:end.y-start.y,z:end.z-start.z};
 const length=Math.hypot(facing.x,facing.y,facing.z);
 const target={x:lerp(start.x,end.x,p),y:lerp(start.y,end.y,p),z:lerp(start.z,end.z,p)};
 const side=Math.hypot(facing.x,facing.z)||1;
 return {target,eye:{x:target.x-facing.x/length*1.75+facing.z/side*.18,
  y:target.y-facing.y/length*1.75+.30,z:target.z-facing.z/length*1.75-facing.x/side*.18}};
}
