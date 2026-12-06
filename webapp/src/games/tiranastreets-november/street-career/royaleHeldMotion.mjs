import {supportHandRelease} from './heldItemPresentation.mjs';
import {weaponAnchors} from './weaponPose.mjs';
import {npcWeaponPose} from '../shared/npcWeaponPose.mjs';
const clamp=(x,a,b)=>Number.isFinite(x)?Math.max(a,Math.min(b,x)):a;
const lerp=(a,b,t)=>a+(b-a)*t;
const point=(a,b,t)=>({x:lerp(a.x,b.x,t),y:lerp(a.y,b.y,t),z:lerp(a.z,b.z,t)});
// Retarget the current avatar's existing hand-release curve to the size of
// each display prop. No game timing, aim ray or item behavior is written here.
export function royaleHeldMotion(id,previous,aimed,reloadPhase,dt,snap=false){
 const target=aimed&&!Number.isFinite(reloadPhase)?1:0;
 const length=clamp(weaponAnchors(id).length,.22,1.28);
 const rate=lerp(38,28,(length-.22)/1.06),from=clamp(previous,0,1);
 const next=snap?target:lerp(target,from,Math.exp(-clamp(dt,0,.12)*rate));
 const aim=Math.abs(target-next)<.012?target:next,reload=supportHandRelease(reloadPhase);
 return {aim,reload,lower:reload*lerp(.084,.144,(length-.22)/1.06),
  pitch:reload*lerp(.26,.46,(length-.22)/1.06),roll:reload*.13};
}
export function royaleNPCDisplayPose(npc,motion){
 const idle=npcWeaponPose({...npc,anim:'idle'}),aim=npcWeaponPose({...npc,anim:'aim'});
 const anchors=weaponAnchors(npc.weapon),origin=point(idle.origin,aim.origin,motion.aim);
 origin.y-=motion.lower;
 const pitch=lerp(idle.pitch,aim.pitch,motion.aim)+motion.pitch;
 const at=v=>({x:origin.x+v.x,y:origin.y+Math.cos(pitch)*v.y+Math.sin(pitch)*v.z,z:origin.z-Math.sin(pitch)*v.y+Math.cos(pitch)*v.z});
 const left=at(anchors.leftSupport);
 // A short settling beat reads clearly in third person; it is not a reloading simulation.
 left.y-=motion.reload*.07;
 return {origin,pitch,length:anchors.length,left,right:at(anchors.rightGrip)};
}

// Cosmetic carriage follows the same authored step phase as the feet, while
// the camera, aim ray, item state and projectile geometry stay unchanged.
const strideGain={crouch:.42,walk:.56,jog:.82,sprint:1};
export function advanceRoyaleHeldStride(out,gait,dt,aim,eligible,reset=false){
 const phase=Number.isFinite(gait?.phase)?gait.phase*2*Math.PI:0;
 const gain=gait?(gait.from?lerp(strideGain[gait.from],strideGain[gait.kind],gait.mix):strideGain[gait.kind]):0;
 const w=eligible?clamp(gait?.weight,0,1)*gain:0;
 const blend=reset?1:1-Math.exp(-clamp(dt,0,.1)*24);
 out.x=lerp(out.x,Math.sin(phase)*.019*w,blend);
 out.y=lerp(out.y,-(.35+.65*Math.cos(phase*2))*.020*w,blend);
 out.z=lerp(out.z,-(.5+.5*Math.sin(phase*2))*.031*w,blend);
 // Sight alignment is never swayed once the aim transition reaches its target.
 return eligible?(1-clamp(aim,0,1))**2:0;
}
