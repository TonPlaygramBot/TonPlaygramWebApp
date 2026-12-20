import {supportHandRelease} from './heldItemPresentation.mjs';
import {weaponAnchors} from './weaponPose.mjs';
import {WEAPON_BY_ID} from '../shared/weapons.mjs';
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

// Grip centre, measured as a fraction of the rendered GLB's length
// from the butt. The two shop aliases use the same local models.
const gripDepth={
 adaptiveCombatRifleAttack:.24,polyAssaultRifle01Attack:.24,ar15Attack:.266,
 dragunovAttack:.2,vityazAttack:.341,polySmg01Attack:.341,
 makarovAttack:.11,polyPistol01Attack:.11,
};
export function royaleOpponentAnchors(id){
 const anchors=weaponAnchors(id),depth=gripDepth[id];
 if(typeof depth==='number'){
  const shift=(depth-.08)*anchors.length;
  anchors.rightGrip.z+=shift;
  anchors.leftSupport.z+=shift;
 }
 return anchors;
}

// The simulation owns the magazine and every shot. Sample absolute times
// so a skipped pose or a pause cannot repeat recoil or restart a reload.
export function royaleOpponentPose(n,time,previous,dt,snap,speed,low,phase,calm=false) {
 const config=WEAPON_BY_ID.get(n.weapon),sidearm=config?.category==='sidearm';
 const duration=config?.reload??0,remaining=n.reloadUntil-time;
 const reloadPhase=duration>0&&remaining>0?clamp(1-remaining/duration,0,1):undefined;
 const shot=time-(n.firedAt??n.royaleVisualSettleAt??-Infinity);
 const kick=shot>=0&&shot<.18?(1-shot/.18)**2*(calm?.24:1):0;
 const motion=royaleHeldMotion(n.weapon,previous,n.anim==='aim',reloadPhase,dt,snap);
 const {aim,reload}=motion;
 const stride=clamp(speed/5,0,1)*(calm?0:1)*(1-aim)*(1-reload);
 const guard=clamp(low,0,1)*(1-aim)*(1-reload);
 const swing=Math.cos(phase)*stride;
 const pitch=lerp(-.46,clamp(n.aimPitch??0,-.7,.7),aim)+.35*guard+.19*stride
  +.042*swing+motion.pitch+kick*(sidearm?.12:.066);
 const reach=n.avatarId==='royale-operator'?.092:n.avatarId==='royale-polish'?.186:.142;
 const pose=poseForGrip(royaleOpponentAnchors(n.weapon),sidearm,pitch,{aim,guard,reload,kick,stride,phase,reloadPhase,reach});
 if(n.avatarId==='royale-operator'&&sidearm)pose.authored={time,aim,reloadPhase,
   weight:reloadPhase!==undefined?.45:speed>.7?.24:1};
 return pose;
}

// Local +Z along the barrel, to match the normalized Battle Royale avatars.
// The shooter uses the fully aimed frame just before recoil starts.
export function royaleOpponentMuzzle(n) {
 const anchors=royaleOpponentAnchors(n.weapon),pitch=clamp(n.aimPitch??0,-.7,.7);
 const {origin}=poseForGrip(anchors,WEAPON_BY_ID.get(n.weapon)?.category==='sidearm',pitch);
 const m=anchors.muzzle,yaw=n.heading??0;
 const x=origin.x+m.x,y=origin.y+Math.cos(pitch)*m.y+Math.sin(pitch)*m.z,
  z=origin.z-Math.sin(pitch)*m.y+Math.cos(pitch)*m.z;
 return {x:n.x+x*Math.cos(yaw)+z*Math.sin(yaw),y:(n.y??0)+.009+y,z:n.z-x*Math.sin(yaw)+z*Math.cos(yaw)};
}

function poseForGrip(anchors,sidearm,pitch,{aim=1,guard=0,reload=0,kick=0,stride=0,phase=0,reloadPhase,reach=.142}={}) {
 const swing=Math.cos(phase)*stride;
 const sn=Math.sin(pitch),cs=Math.cos(pitch);
 // Rotate around the dominant palm. Keeping the grip in front of the
 // jacket avoids pulling the hand behind the body on long weapon models.
 const right={x:lerp(-.113,sidearm?-.052:-.104,aim)-.023*swing+.04*reload,
  y:lerp(1.16,sidearm?1.345:1.435,aim)+.082*guard+.043*stride-.017*Math.cos(2*phase)*stride+.028*reload,
  z:lerp(.213,sidearm?.312:.164,aim)-.017*stride-.022*kick+.012*guard};
 const grip=anchors.rightGrip;
 const origin={x:right.x-grip.x,y:right.y-cs*grip.y-sn*grip.z,z:right.z+sn*grip.y-cs*grip.z};
 const support=anchors.leftSupport;
 // Slide along the same fore-end for short armatures. As the support
 // hand leaves, it passes the belt before moving in under the grip.
 reach=Math.min(lerp(Math.min(.142,reach),reach,aim),support.z-grip.z);
 const rise=support.y-grip.y;
 const left={x:right.x+support.x-grip.x,y:right.y+cs*rise+sn*reach,z:right.z-sn*rise+cs*reach};
 const draw=reloadPhase===undefined?0:Math.sin(2*Math.PI*reloadPhase)*reload;
 left.x=lerp(left.x,.038,reload)+.17*draw;
 left.y=lerp(left.y,1.07,reload)-.18*draw;
 left.z=lerp(left.z,.276,reload)-.079*draw;
 const opponent={aim,reload,kick,guard,sidearm};
 return {origin,pitch,length:anchors.length,left,right,opponent};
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
