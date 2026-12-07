import * as T from 'three';
import {solveHumanoidLimb} from './humanoidRig.mjs';
import {fitCosmeticSupportSocket} from './heldItemPresentation.mjs';
const handSpace={origin:new T.Vector3(),along:new T.Vector3(),across:new T.Vector3(),normal:new T.Vector3(),spare:new T.Vector3(),
 facing:new T.Quaternion(),pitch:new T.Quaternion(),xAxis:new T.Vector3(1,0,0),toAlong:new T.Vector3(),toNormal:new T.Vector3(),toAcross:new T.Vector3(),
 source:new T.Matrix4(),desired:new T.Matrix4(),delta:new T.Quaternion(),parent:new T.Quaternion(),q:new T.Quaternion(),
 forward:new T.Vector3(),axis:new T.Vector3(),jointWorld:new T.Quaternion(),turn:new T.Quaternion()};
/** Orient the original open palm around a grip and curl its existing fingers.
 * Measured palm axes avoid copying rotations across differently rolled bones. */
export function poseHumanoidHandGrip(root,get,remember,side,pitch,amount){
 const wrist=get(`wrist.${side}`),middle=get(`finger3-1.${side}`),index=get(`finger2-1.${side}`),little=get(`finger5-1.${side}`);
 if(!wrist||!middle||!index||!little||!wrist.bone.parent)return;
 const h=handSpace,origin=wrist.bone.getWorldPosition(h.origin);
 const along=middle.bone.getWorldPosition(h.along).sub(origin).normalize();
 const across=index.bone.getWorldPosition(h.across).sub(little.bone.getWorldPosition(h.spare));
 across.addScaledVector(along,-across.dot(along)).normalize();
 const normal=h.normal.crossVectors(across,along).normalize();
 if(across.lengthSq()<.5||along.lengthSq()<.5)return;
 root.getWorldQuaternion(h.facing);h.pitch.setFromAxisAngle(h.xAxis,-pitch);
 const toAlong=h.toAlong.set(side==='R'?0:1,side==='R'?.93:0,side==='R'?.36:.1).normalize().applyQuaternion(h.pitch).applyQuaternion(h.facing);
 const toNormal=h.toNormal.set(side==='R'?1:0,side==='R'?0:1,0).applyQuaternion(h.pitch).applyQuaternion(h.facing);
 toNormal.addScaledVector(toAlong,-toNormal.dot(toAlong)).normalize();
 const toAcross=h.toAcross.crossVectors(toAlong,toNormal).normalize();
 h.source.makeBasis(across,along,normal);h.desired.makeBasis(toAcross,toAlong,toNormal);
 const delta=h.delta.setFromRotationMatrix(h.desired.multiply(h.source.invert()));
 remember(wrist);const parent=wrist.bone.parent.getWorldQuaternion(h.parent);
 const q=h.q.copy(parent).invert().multiply(delta).multiply(parent).multiply(wrist.bone.quaternion);
 wrist.bone.quaternion.slerp(q,amount);wrist.bone.updateWorldMatrix(false,true);
 for(let finger=1;finger<=5;finger++)for(let segment=1;segment<=3;segment++){
  const joint=get(`finger${finger}-${segment}.${side}`);if(!joint||!joint.bone.parent)continue;
  const child=joint.bone.children.find(o=>o instanceof T.Bone);
  const forward=child?child.getWorldPosition(h.forward).sub(joint.bone.getWorldPosition(h.spare)).normalize():h.forward.set(0,1,0).applyQuaternion(joint.bone.getWorldQuaternion(h.jointWorld));
  const axis=h.axis.crossVectors(forward,toNormal).normalize();if(axis.lengthSq()<.5)continue;
  remember(joint);joint.bone.parent.getWorldQuaternion(parent);
  const curl=(finger===1?.3:segment===1?.65:segment===2?1.05:.65)*amount;
  const turn=h.turn.setFromAxisAngle(axis,curl);
  joint.bone.quaternion.premultiply(q.copy(parent).invert().multiply(turn).multiply(parent));
  joint.bone.updateWorldMatrix(false,true);
 }
}

const contactScratch = new WeakMap();
function gripScratch(root) {
 let s=contactScratch.get(root);
 if(!s){s={origin:new T.Vector3(),along:new T.Vector3(),across:new T.Vector3(),normal:new T.Vector3(),spare:new T.Vector3(),palm:new T.Vector3(),offset:new T.Vector3(),target:new T.Vector3(),contact:new T.Vector3(),supportAxis:new T.Vector3(),supportTangent:new T.Vector3(),shoulder:new T.Vector3(),elbow:new T.Vector3(),toAlong:new T.Vector3(),toNormal:new T.Vector3(),toAcross:new T.Vector3(),source:new T.Matrix4(),desired:new T.Matrix4(),delta:new T.Quaternion(),world:new T.Quaternion(),parent:new T.Quaternion(),forward:new T.Vector3(),axis:new T.Vector3(),turn:new T.Quaternion(),q:new T.Quaternion()};contactScratch.set(root,s);}
 return s;
}
/** Mid-palm contact, measured from the authored metacarpals instead of treating
 * the wrist joint as the skin's contact point. No rig names or scales change. */
export function humanoidPalmPoint(bones,side,out=new T.Vector3()) {
 const wrist=bones.get(side+'hand');if(!wrist)return out.set(0,0,0);
 const middle=bones.get(side+'handmiddle1'),ring=bones.get(side+'handring1');
 wrist.getWorldPosition(out);
 if(!middle)return out;
 const s=gripScratch(wrist),base=middle.getWorldPosition(s.spare);
 if(ring)base.add(ring.getWorldPosition(s.origin)).multiplyScalar(.5);
 return out.lerp(base,.62);
}

/** Bound a cosmetic wrist bend without flipping the other palm axes.
 * Inputs are unit vectors in the current, solved arm frame. */
export function limitSupportPalmSwing(along, forearm, out) {
 const limit = Math.PI * .25;
 const dot = T.MathUtils.clamp(along.dot(forearm), -1, 1);
 if (dot >= Math.cos(limit)) return false;
 out.copy(along).addScaledVector(forearm,-dot);
 if (out.lengthSq()<1e-8) return false;
 out.normalize().multiplyScalar(Math.sin(limit)).addScaledVector(forearm,Math.cos(limit));
 return true;
}

/** Fix palm contact to an object in WORLD space. Desired finger/palm axes are
 * measured independently from bone rolls, then the wrist target compensates
 * for the palm offset. IK can rotate the forearm without twisting the grip. */
export function solveHumanoidGrip(root,bones,side,target,along,normal,curl=1,visualReach,limitSupportSwing=false) {
 const wrist=bones.get(side+'hand'),middle=bones.get(side+'handmiddle1'),index=bones.get(side+'handindex1'),little=bones.get(side+'handpinky1');
 if(!wrist?.parent||!middle||!index||!little)return false;
 const s=gripScratch(root);
 wrist.getWorldPosition(s.origin);
 middle.getWorldPosition(s.along).sub(s.origin).normalize();
 index.getWorldPosition(s.across).sub(little.getWorldPosition(s.spare));
 s.across.addScaledVector(s.along,-s.across.dot(s.along)).normalize();
 s.normal.crossVectors(s.across,s.along).normalize();
 s.toAlong.copy(along).normalize();s.toNormal.copy(normal).addScaledVector(s.toAlong,-normal.dot(s.toAlong)).normalize();
 s.toAcross.crossVectors(s.toAlong,s.toNormal).normalize();
 if([s.along,s.across,s.toAlong,s.toNormal].some(v=>!Number.isFinite(v.lengthSq())||v.lengthSq()<.5))return false;
 const handed=fistNormalCache.get(wrist)?.handedness ?? 1;
 if(handed<0)s.toAcross.negate();
 s.source.makeBasis(s.across,s.along,s.normal);
 s.desired.makeBasis(s.toAcross,s.toAlong,s.axis.copy(s.toNormal).multiplyScalar(handed));
 s.delta.setFromRotationMatrix(s.desired.multiply(s.source.invert()));
 wrist.getWorldQuaternion(s.world).premultiply(s.delta);
 wrist.parent.getWorldQuaternion(s.parent);
 wrist.quaternion.copy(s.parent.invert().multiply(s.world));wrist.updateWorldMatrix(false,true);
 humanoidPalmPoint(bones,side,s.palm);wrist.getWorldPosition(s.origin);
 s.offset.copy(s.palm).sub(s.origin);s.target.copy(target).sub(s.offset);
 if(visualReach){
  const shoulder=bones.get(side+'arm'),elbow=bones.get(side+'forearm');
  if(shoulder&&elbow){
   shoulder.getWorldPosition(s.shoulder);elbow.getWorldPosition(s.elbow);
   const reach=(s.shoulder.distanceTo(s.elbow)+s.elbow.distanceTo(s.origin))*.997;
   fitCosmeticSupportSocket(s.target,s.shoulder,visualReach.inward,reach,visualReach.meters,s.spare);
  }
 }
 if(!solveHumanoidLimb(root,bones,side,s.target))return false;
 wrist.parent.getWorldQuaternion(s.parent);
 wrist.quaternion.copy(s.parent.invert().multiply(s.world));wrist.updateWorldMatrix(false,true);
 if(limitSupportSwing&&side==='left'){
  const elbow=bones.get(side+'forearm');
  if(elbow){
   // Keep the already reachable rendered contact fixed; only the cosmetic
   // palm orientation and solved elbow change. No prop or gameplay changes.
   humanoidPalmPoint(bones,side,s.contact);
   wrist.getWorldPosition(s.origin);
   s.supportAxis.copy(s.origin).sub(elbow.getWorldPosition(s.elbow)).normalize();
   if(s.supportAxis.lengthSq()>.5&&limitSupportPalmSwing(s.toAlong,s.supportAxis,s.supportTangent)){
    s.delta.setFromUnitVectors(s.toAlong,s.supportTangent);
    s.world.premultiply(s.delta);
    s.toNormal.applyQuaternion(s.delta);
    s.offset.copy(s.contact).sub(s.origin).applyQuaternion(s.delta);
    s.target.copy(s.contact).sub(s.offset);
    solveHumanoidLimb(root,bones,side,s.target);
    wrist.parent.getWorldQuaternion(s.parent);
    wrist.quaternion.copy(s.parent.invert().multiply(s.world));wrist.updateWorldMatrix(false,true);
   }
  }
 }
 curlHumanoidFingers(root,bones,side,s.toNormal,curl);
 return true;
}

/** Curl using actual phalanx directions, including differently rolled rigs. */
export function curlHumanoidFingers(root,bones,side,normal,curl=1){
 const s=gripScratch(bones.get(side+'hand')||root);
 const amount=T.MathUtils.clamp(curl,0,1);
 for(const [number,finger] of ['thumb','index','middle','ring','pinky'].entries())for(let segment=1;segment<=3;segment++){
  const joint=bones.get(`${side}hand${finger}${segment}`);if(!joint?.parent)continue;
  const child=joint.children.find(o=>o.isBone);if(!child)continue;
  child.getWorldPosition(s.forward).sub(joint.getWorldPosition(s.spare)).normalize();
  s.axis.crossVectors(s.forward,normal).normalize();if(s.axis.lengthSq()<.5)continue;
  // Thumb opposition stays modest; the index remains less clenched on the trigger.
  const bend=(number===0?.28:number===1?(segment===1?.4:.7):segment===1?.65:segment===2?1.05:.65)*amount;
  s.turn.setFromAxisAngle(s.axis,bend);joint.parent.getWorldQuaternion(s.parent);
  joint.quaternion.premultiply(s.q.copy(s.parent).invert().multiply(s.turn).multiply(s.parent));
  joint.updateWorldMatrix(false,true);
 }
}
const fistNormalCache = new WeakMap();
const fistFingerNames = ['index','middle','ring','pinky'];
const fistBends = {thumb:[.10,.16,.12],index:[.34,.43,.28],middle:[.35,.47,.29],ring:[.35,.47,.3],pinky:[.32,.44,.29]};

// A handed pair produces opposite cross-product signs. Measure the true
// flexion direction from the original bind-pose PIP -> terminal-tip chords;
// capture it in wrist-local space, before an animation or IK changes the pose.
export function calibrateHumanoidFist(bones,side){
 const wrist=bones.get(side+'hand'),middle=bones.get(side+'handmiddle1'),index=bones.get(side+'handindex1'),little=bones.get(side+'handpinky1');
 if(!wrist||!middle||!index||!little)return false;
 const s=gripScratch(wrist);
 middle.getWorldPosition(s.along).sub(wrist.getWorldPosition(s.origin)).normalize();
 index.getWorldPosition(s.across).sub(little.getWorldPosition(s.spare));
 s.across.addScaledVector(s.along,-s.across.dot(s.along)).normalize();
 s.normal.crossVectors(s.across,s.along).normalize();
 if(s.normal.lengthSq()<.5)return false;
 let votes=0,measured=0;
 for(const finger of fistFingerNames){
  const root=bones.get(side+'hand'+finger+'1'),pip=bones.get(side+'hand'+finger+'2');
  const dip=bones.get(side+'hand'+finger+'3'),tip=bones.get(side+'hand'+finger+'4');
  if(!root||!pip||!dip||!tip||pip.parent!==root||dip.parent!==pip||tip.parent!==dip)continue;
  tip.getWorldPosition(s.forward).sub(pip.getWorldPosition(s.spare));
  const length=s.forward.length(), signal=s.forward.dot(s.normal);
  if(length<1e-8||Math.abs(signal)<length*.06)continue;
  votes+=Math.sign(signal);measured++;
 }
 if(measured<3||Math.abs(votes)<3)return false;
 wrist.getWorldQuaternion(s.world);
 
 const inward=s.normal.clone().multiplyScalar(Math.sign(votes));
 const inverseWrist=s.world.clone().invert();
 const directions=new Map();
 for(const finger of fistFingerNames){
  const base=bones.get(side+'hand'+finger+'1'),next=bones.get(side+'hand'+finger+'2');
  if(!base||next?.parent!==base)continue;
  const ahead=next.getWorldPosition(s.forward).sub(base.getWorldPosition(s.spare)).normalize();
  const axis=new T.Vector3().crossVectors(ahead,inward).normalize();
  if(axis.lengthSq()>.5)directions.set(finger,axis.applyQuaternion(inverseWrist));
 }
 if(directions.size!==4)return false;
 fistNormalCache.set(wrist,{directions,handedness:Math.sign(votes)});
 return true;
}

export function poseHumanoidFist(root,bones,side,amount=1){
 const wrist=bones.get(side+'hand'),middle=bones.get(side+'handmiddle1'),index=bones.get(side+'handindex1'),little=bones.get(side+'handpinky1');
 if(!wrist||!middle||!index||!little)return;
 const s=gripScratch(root);
 const inward=fistNormalCache.get(wrist);
 if(!inward){
  middle.getWorldPosition(s.along).sub(wrist.getWorldPosition(s.origin)).normalize();
  index.getWorldPosition(s.across).sub(little.getWorldPosition(s.spare)).normalize();
  s.normal.crossVectors(s.across,s.along).normalize();
  curlHumanoidFingers(root,bones,side,s.normal,amount);
  return;
 }
 const strength=T.MathUtils.clamp(Number.isFinite(amount)?amount:0,0,1);
 if(!strength)return;

 wrist.getWorldQuaternion(s.world);

 // Thumb opposition follows the palm, unlike the four finger hinge axes.
 const thumbBase=bones.get(side+'handthumb1'),thumbMid=bones.get(side+'handthumb2');
 const ringBase=bones.get(side+'handring1');
 const thumbAxis=s.toNormal.set(0,0,0);
 if(thumbBase&&thumbMid&&ringBase){
  const thumbLine=thumbMid.getWorldPosition(s.forward).sub(thumbBase.getWorldPosition(s.spare)).normalize();
  const toward=ringBase.getWorldPosition(s.target).sub(thumbBase.getWorldPosition(s.spare)).normalize();
  thumbAxis.crossVectors(thumbLine,toward).normalize();
 }
 for(const [finger,bends] of Object.entries(fistBends))for(let segment=1;segment<=3;segment++){
  const joint=bones.get(side+'hand'+finger+segment);
  const child=bones.get(side+'hand'+finger+(segment+1));
  if(!joint?.parent||child?.parent!==joint)continue;

  if(finger==='thumb')s.axis.copy(thumbAxis);
  else s.axis.copy(inward.directions.get(finger)).applyQuaternion(s.world);
  if(s.axis.lengthSq()<.5)continue;
  // Use the measured hinge for the whole finger. Re-deriving it from the
  // already-curled distal phalanx could flip its sign and straighten a digit.
  s.turn.setFromAxisAngle(s.axis,bends[segment-1]*strength);
  joint.parent.getWorldQuaternion(s.parent);
  joint.quaternion.premultiply(s.q.copy(s.parent).invert().multiply(s.turn).multiply(s.parent)).normalize();
  joint.updateWorldMatrix(false,true);
 }
}

export function mapTuriHandAnatomy(bones) {
 const result=new Map(bones), origin=new T.Vector3(),axis=new T.Vector3(),point=new T.Vector3();
 for(const side of ['left','right']){
  const at=name=>bones.get(side+'hand'+name);
  const wrist=at(''),middle=at('middle1');
  const thumb=Array.from({length:4},(_,i)=>at('thumb'+(i+1)));
  const index=Array.from({length:4},(_,i)=>at('index'+(i+1)));
  if(!wrist||!middle||thumb.some((bone,i)=>!bone||bone.parent!==(i?thumb[i-1]:wrist))||
    index.some((bone,i)=>!bone||bone.parent!==(i?index[i-1]:wrist)))continue;
  wrist.getWorldPosition(origin);
  middle.getWorldPosition(axis).sub(origin);
  const palmLength=axis.length();
  if(palmLength<1e-6)continue;
  axis.divideScalar(palmLength);
  const offset=bone=>bone.getWorldPosition(point).sub(origin).dot(axis)/palmLength;
  // This Turi export used opposite anatomical names for the short proximal
  // thumb and long row-of-knuckles index. Require measured separation and
  // both full, linked chains before overlaying names; never rename glTF nodes.
  if(offset(thumb[0])<.7||offset(index[0])>.6||offset(thumb[0])-offset(index[0])<.27)continue;
  for(let i=0;i<4;i++){
   result.set(side+'handthumb'+(i+1),index[i]);
   result.set(side+'handindex'+(i+1),thumb[i]);
  }
 }
 return result;
}

/** A selected unarmed slot is relaxed; guard and the contact beat need distinct closure. */
export function turiFistWeight(guard,punchPhase,selected) {
 if(guard)return .72;
 const rest=selected?.26:0;
 if(!Number.isFinite(punchPhase))return rest;
 const phase=T.MathUtils.clamp(punchPhase,0,1);
 const beat=T.MathUtils.smoothstep(phase,0,.16)*(1-T.MathUtils.smoothstep(phase,.63,1));
 return T.MathUtils.lerp(rest,1,beat);
}
