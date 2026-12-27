import * as T from 'three';
import {BootStep, type PursuitStride} from './forcePursuit';
import {npcWeaponPose} from './shared/npcWeaponPose.mjs';
import {solveHumanoidLimb} from './street-career/humanoidRig.mjs';
import {poseHumanoidHandGrip} from './street-career/humanoidHands.mjs';
type Joint={bone:T.Object3D;base:T.Quaternion;changed:boolean};
type DutyPose={yaw:number;assist:number;signal:number;check:number;direct:number};
type Pose=DutyPose&{step:BootStep;joints:Map<string,Joint>;legs:Map<string,Map<string,T.Bone>>;carry:number;cover:number;ride:number;anim:string;actionTime:number};
const rigs=new WeakMap<T.Object3D,Pose>();
const shoulder=new T.Vector3(),elbow=new T.Vector3(),hand=new T.Vector3(),target=new T.Vector3();
const axis=new T.Vector3(),pole=new T.Vector3(),bendPoint=new T.Vector3(),current=new T.Vector3(),desired=new T.Vector3();
const rotation=new T.Quaternion(),parentRotation=new T.Quaternion(),wanted=new T.Quaternion();
const plantedFoot=new T.Quaternion();


function rig(root:T.Object3D){
 let pose=rigs.get(root);
 if(!pose){const joints=new Map<string,Joint>();root.traverse(bone=>{if(bone instanceof T.Bone)joints.set(bone.name,{bone,base:bone.quaternion.clone(),changed:false});});pose={joints,step:new BootStep(),legs:new Map(),carry:0,cover:0,ride:0,yaw:0,assist:0,signal:0,check:0,direct:0,anim:'',actionTime:0};rigs.set(root,pose);}
 return pose;
}
export function resetForcePose(root:T.Object3D){
 for(const j of rigs.get(root)?.joints.values()||[])if(j.changed){j.bone.quaternion.copy(j.base);j.changed=false;}
}
/** Two-bone arm IK uses the same grip anchors as the player and the NPC gun.
 * Only the affected bone ancestry is updated, never the entire uniform mesh. */
export function poseForce(root:T.Object3D,anim:string,alive=true,dt=1/60,pitch=0,weapon='',time=0,hitUntil?:number,lookYaw=0,stride?:PursuitStride){
 if(!alive)return;
 const pose=rig(root),step=Number.isFinite(dt)?Math.max(0,dt):0,alpha=1-Math.exp(-step*12);
 if(pose.anim!==anim){pose.anim=anim;pose.actionTime=0;}else pose.actionTime+=step;
 pose.cover+=((anim==='cover'?1:0)-pose.cover)*alpha;
 pose.ride+=((anim==='ride'?1:0)-pose.ride)*alpha;
 // Filter each gesture independently so a raised palm can blend into a
 // guiding arc without dropping both arms through the idle clip first.
 const ease=1-Math.exp(-step*8);
 pose.yaw+=(T.MathUtils.clamp(lookYaw,-.95,.95)-pose.yaw)*ease;
 pose.direct+=((anim==='direct'?1:0)-pose.direct)*ease;
 pose.signal+=((anim==='signal-stop'?1:0)-pose.signal)*ease;
 pose.check+=((anim==='check-in'?1:0)-pose.check)*ease;
 pose.assist+=((anim==='assist'?1:0)-pose.assist)*ease;
 const gesture=pose.direct+pose.signal+pose.check+pose.assist;
 pose.carry+=((weapon||anim==='spray'||anim==='ride'||anim==='communicate'||anim==='hold'?1:0)-pose.carry)*alpha;
 const get=(name:string)=>pose.joints.get(T.PropertyBinding.sanitizeNodeName(name));
 const remember=(j:Joint)=>{if(!j.changed){j.base.copy(j.bone.quaternion);j.changed=true;}};
 // Rotate around actor axes rather than the rolled local axes of each
 // MakeHuman joint. resetForcePose restores the mixer pose before each sample.
 const turn=(name:string,yaw:number,nod:number,roll=0)=>{
  if(Math.abs(yaw)+Math.abs(nod)+Math.abs(roll)<.001)return;
  const j=get(name);
  if(!j?.bone.parent)return;
  remember(j);
  root.getWorldQuaternion(rotation);
  j.bone.parent.getWorldQuaternion(parentRotation);
  parentRotation.invert().multiply(rotation);
  rotation.setFromAxisAngle(axis.set(0,1,0),yaw);
  rotation.multiply(wanted.setFromAxisAngle(axis.set(1,0,0),nod));
  if(roll)rotation.multiply(wanted.setFromAxisAngle(axis.set(0,0,1),roll));
  wanted.copy(parentRotation).multiply(rotation).multiply(parentRotation.invert());
  j.bone.quaternion.premultiply(wanted);
 };
 const run=stride?.amount??0;
 const swing=run&&stride?Math.sin(2*Math.PI*stride.phase):0;
 if(run&&stride){
  turn('spine05',-.12*swing*run,.20*run,stride.bank*run);
  turn('head',.085*swing*run,-.15*run,-.6*stride.bank*run);
 }
 const sweep=Math.sin(time*3.9);
 turn('spine05',0,pose.assist*.36);
 turn('spine03',pose.yaw*.2+pose.direct*.075*sweep,0);
 turn('head',pose.yaw*.8+pose.check*.22,pose.assist*.27+pose.check*.12);
 const bend=pose.cover+pose.ride+pose.assist;
 if(bend>.001||run)for(const [side,suffix] of [['left','L'],['right','R']] as const){
  const upper=get(`upperleg01.${suffix}`),lower=get(`lowerleg01.${suffix}`),foot=get(`foot.${suffix}`);if(!upper||!lower||!foot)continue;
  remember(upper);remember(lower);
  // The MakeHuman thighs use rolled joint axes. Raise the foot target to
  // compensate the lowered actor root; local Euler bends twist these uniforms.
  root.worldToLocal(foot.bone.getWorldPosition(target));
  target.y+=pose.cover*.32+pose.ride*.35+pose.assist*.27;target.z+=pose.ride*.28;
  let bones=pose.legs.get(side);if(!bones){bones=new Map<string,T.Bone>([[side+'upleg',upper.bone as T.Bone],[side+'leg',lower.bone as T.Bone],[side+'foot',foot.bone as T.Bone]]);pose.legs.set(side,bones);}
  // Raising the ankle alone leaves the boot pitched with the shin and
  // pushes its toes into the pavement. Retain the mixer's world orientation.
  if(run&&stride){
   const boot=pose.step;
   boot.sample(stride,side==='left'?0:.5);
   const sideSign=side==='left'?1:-1;
   // The frame origin sits six centimetres above the street. Counter the
   // pelvis offset while the ankle is planted, then lift for the swing.
   target.x+=(sideSign*.115-target.x)*run;
   target.z+=(boot.forward-.08-target.z)*run;
   target.y+=(.042+boot.lift-target.y)*run+stride.drop;
   foot.bone.getWorldQuaternion(plantedFoot);
   // Reproject the authored toe vector, keeping its lateral toe-out. That
   // avoids guessing the boot's rolled local axis or the rig's world yaw.
   const toe=get('toe1-2.'+suffix);
   if(toe){
    toe.bone.getWorldPosition(desired).sub(foot.bone.getWorldPosition(current)).normalize();
    root.getWorldQuaternion(rotation);
    current.copy(desired).applyQuaternion(parentRotation.copy(rotation).invert());
    const angle=Math.atan2(-current.y,current.z);
    axis.set(1,0,0).applyQuaternion(rotation);
    plantedFoot.premultiply(wanted.setFromAxisAngle(axis,(.265+boot.pitch-angle)*run));
   }
  }else if(pose.assist>.001)foot.bone.getWorldQuaternion(plantedFoot);
  solveHumanoidLimb(root,bones,side,root.localToWorld(target),true);
  if((run||pose.assist>.001)&&foot.bone.parent){
   remember(foot);
   foot.bone.parent.getWorldQuaternion(parentRotation);
   foot.bone.quaternion.copy(parentRotation.invert().multiply(plantedFoot));
  }
 }
 // Recoil is an upper-body layer over the native idle/walk clip. World-space
 // correction avoids assuming the rolled local axes of the original uniforms.
 if(anim==='hit'){
  const elapsed=hitUntil===undefined?pose.actionTime:Math.max(0,.38-(hitUntil-time));
  const flinch=Math.sin(Math.PI*Math.min(1,elapsed/.38)),spine=get('spine03')||get('spine02');
  if(spine?.bone.parent&&flinch>0){remember(spine);root.updateWorldMatrix(true,false);
   rotation.setFromAxisAngle(axis.set(1,0,0).transformDirection(root.matrixWorld),-.16*flinch);
   spine.bone.parent.getWorldQuaternion(parentRotation);wanted.copy(parentRotation).invert().multiply(rotation).multiply(parentRotation).multiply(spine.bone.quaternion);
   spine.bone.quaternion.copy(wanted);spine.bone.updateWorldMatrix(false,true);
  }
 }
 // Hands remain attached to the weapon during a pursuit. Only a free arm
 // swings across the chest, opposite to the advancing knee.
 const pump=run*(1-pose.carry)*(1-Math.min(1,gesture));
 const weight=Math.min(1,pose.carry+gesture+pump);
 if(weight<.001)return;
 root.updateWorldMatrix(true,false);
 const grip=npcWeaponPose({weapon,anim,aimPitch:pitch,x:0,z:0,heading:0});
 const point=(j:Joint,child:Joint,goal:T.Vector3,amount=weight)=>{
  if(!j.bone.parent)return;remember(j);
  j.bone.getWorldPosition(current);child.bone.getWorldPosition(desired).sub(current).normalize();
  current.multiplyScalar(-1).add(goal).normalize();rotation.setFromUnitVectors(desired,current);
  j.bone.parent.getWorldQuaternion(parentRotation);
  wanted.copy(parentRotation).invert().multiply(rotation).multiply(parentRotation).multiply(j.bone.quaternion);
  j.bone.quaternion.slerp(wanted,amount);
 };
 for(const side of ['R','L']){
  const upper=get(`upperarm01.${side}`),lower=get(`lowerarm01.${side}`),wrist=get(`wrist.${side}`);if(!upper||!lower||!wrist)continue;
  const g=side==='R'?grip.right:grip.left;
  target.set(g.x,g.y,g.z);

  if(anim==='communicate')target.set(side==='R'?-.25:.25,side==='R'?1.35+Math.sin(time*2)*.07:1.08,.35);
  if(anim==='hold')target.set(side==='R'?-.28:.28,1.2,.3);
  if(anim==='spray')target.set(side==='R'?grip.origin.x:.16,side==='R'?grip.origin.y:1.1,side==='R'?grip.origin.z:.16);
  if(anim==='ride')target.set(side==='R'?-.2:.2,1.08,.46);
  if(anim==='reload'){
   const phase=(pose.actionTime%1.4)/1.4,reach=Math.sin(Math.PI*Math.min(1,phase/.85));
   if(side==='L'){target.y-=reach*.2;target.z-=reach*.12;target.x-=reach*.06;}
   else{target.y-=reach*.035;target.z-=reach*.025;}
  }
  if(gesture>.001){
   const sign=side==='R'?-1:1;
   const flow=pose.direct,hold=pose.signal,call=pose.check,aid=pose.assist;
   const normalization=1/(gesture+pose.carry);
   target.multiplyScalar(pose.carry);
   // Left hand guides traffic, both palms lift for all-stop. A check-in
   // transitions from hand at collar to a two-arm lowered assistance pose.
   target.x+=sign*(flow*(side==='R'?.67:.5+.14*sweep)+hold*.34+call*(side==='R'?.15:.33)+aid*.24);
   target.y+=flow*(side==='R'?1.38:1.35+.13*Math.cos(time*3.9))+hold*1.68+
    call*(side==='R'?1.49:1.05)+aid*(side==='R'?.84+.04*Math.sin(time*4):.93);
   target.z+=flow*(side==='R'?.12:.28-.16*sweep)+hold*.37+call*(side==='R'?.23:.09)+aid*(side==='R'?.57:.42);
   target.multiplyScalar(normalization);
  }
  if(pump>.001){
   const sign=side==='R'?-1:1, phase=sign*swing;
   // Let the elbow lead on the backswing. A wrist reaching behind the
   // hip on a straight line would lock the elbow at the end of each step.
   const back=Math.max(0,-phase);
   desired.set(sign*(.27-.045*phase),1.18+.146*phase+.075*back,.095+.33*phase+.115*back);
   target.lerp(desired,pump/weight);
  }
  target.applyMatrix4(root.matrixWorld);
  upper.bone.getWorldPosition(shoulder);lower.bone.getWorldPosition(elbow);wrist.bone.getWorldPosition(hand);
  const a=shoulder.distanceTo(elbow),b=elbow.distanceTo(hand),distance=shoulder.distanceTo(target);
  if(a<.001||b<.001||distance<.001)continue;
  const d=T.MathUtils.clamp(distance,Math.abs(a-b)+.001,a+b-.001),along=(a*a-b*b+d*d)/(2*d);
  axis.copy(target).sub(shoulder).normalize();target.copy(shoulder).addScaledVector(axis,d);
  pole.set(side==='R'?-.5:.5,-1,-.25).transformDirection(root.matrixWorld);
  pole.addScaledVector(axis,-pole.dot(axis)).normalize();
  bendPoint.copy(shoulder).addScaledVector(axis,along).addScaledVector(pole,Math.sqrt(Math.max(0,a*a-along*along)));
  point(upper,lower,bendPoint);point(lower,wrist,target);
  const finger=get(`finger3-1.${side}`);
  if(finger&&pose.signal+pose.direct>.001){
   const k=pose.signal/(pose.signal+pose.direct);
   current.set((side==='R'?-1:1)*(1-k),k+.06,(1-k)*.45).transformDirection(root.matrixWorld);
   wrist.bone.getWorldPosition(target).add(current);
   point(wrist,finger,target,pose.signal+pose.direct);
  }
  // The MakeHuman uniform rigs use local +Y along the phalanges and
  // mirrored Z hinges. A loose hand curls toward the palm without rotating
  // the wrist, opposing the thumb or interfering with the weapon grip.
  if(pump>.001&&pose.carry<=.001){
   const curl=(side==='L'?1:-1)*pump;
   for(let digit=2;digit<=5;digit++)for(let segment=1;segment<=3;segment++){
    const phalanx=get(`finger${digit}-${segment}.${side}`);
    if(!phalanx)continue;
    remember(phalanx);
    const angle=(segment===2?.48:segment===1?.26:.21)*(.78+.075*(digit-2));
    phalanx.bone.rotateZ(angle*curl);
   }
  }
  if(pose.carry>.001&&!['ride','spray','communicate','hold'].includes(anim))poseHumanoidHandGrip(root,get,remember,side as 'R'|'L',grip.pitch,pose.carry*(anim==='reload'&&side==='L'?.55:1));
 }
}
