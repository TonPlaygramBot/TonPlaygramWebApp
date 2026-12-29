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
const rigidPalms = new WeakMap();
const scaledFits = new WeakMap();

// The 22-joint Career skins terminate at the wrist. Measure the hand once
// on the private, unposed skeleton. Its contact stays in wrist space as the
// player turns, changes camera, drives or picks up an item.
export function calibrateCareerPalms(root,bones) {
 const fit=root.children[0],scale=fit?.scale;
 if(scale && (scale.x!==scale.y || scale.z!==scale.y)){
  scaledFits.set(root,{fit,scale:scale.clone(),target:new T.Vector3(),along:new T.Vector3(),
   normal:new T.Vector3(),inward:new T.Vector3(),undo:new T.Matrix4()});
 }
 if(bones.has('lefthandmiddle1') || bones.has('righthandmiddle1'))return;
 root.updateMatrixWorld(true);
 const vertex=new T.Vector3();
 for(const side of ['left','right']){
  const wrist=bones.get(side+'hand'),other=bones.get((side==='left'?'right':'left')+'hand');
  if(!wrist?.parent||!other||rigidPalms.has(wrist))continue;
  const origin=wrist.getWorldPosition(new T.Vector3()),center=new T.Vector3();
  let count=0;
  root.traverse(mesh=>{
   if(!mesh.isSkinnedMesh)return;
   const index=mesh.skeleton.bones.indexOf(wrist);
   const {skinIndex,skinWeight}=mesh.geometry.attributes;
   if(index<0||!skinIndex||!skinWeight)return;
   for(let i=0;i<skinIndex.count;i++){
    // Only the dominant wrist influence, excluding sleeves and cuffs.
    if(skinIndex.getX(i)!==index || skinWeight.getX(i)<.6)continue;
    mesh.localToWorld(mesh.getVertexPosition(i,vertex));
    if(vertex.distanceToSquared(origin)>.3**2)continue;
    center.add(vertex);
    count++;
   }
  });
  if(!count)continue;
  center.multiplyScalar(1/count);
  const length=center.distanceTo(origin);
  if(!(length>.025 && length<.2))continue;
  // The centroid includes fingertips. Bring the grip back into the palm,
  // then measure its width from the inward-facing pair of resting hands.
  const offset=wrist.worldToLocal(center.lerp(origin,.42));
  const along=offset.clone().normalize();
  const inward=wrist.worldToLocal(other.getWorldPosition(new T.Vector3()));
  const across=new T.Vector3().crossVectors(along,inward).normalize();
  if(across.lengthSq()<.5)continue;
  const straight=wrist.worldToLocal(wrist.parent.getWorldPosition(new T.Vector3())).negate().normalize();
  const align=new T.Quaternion().setFromUnitVectors(along,straight);
  rigidPalms.set(wrist,{offset,across,align});
 }
}

// Rigid hands cannot curl fingers. Carry a guard or strike through the
// forearm instead of keeping the wrist bent at its original resting angle.
export function alignCareerPalm(bones,side,weight){
 const wrist=bones.get(side+'hand'),palm=rigidPalms.get(wrist);
 if(!palm || !(weight>0))return;
 wrist.quaternion.multiply(gripScratch(wrist).turn.identity().slerp(palm.align,weight));
}

function gripScratch(root) {
 let s=contactScratch.get(root);
 if(!s){s={origin:new T.Vector3(),along:new T.Vector3(),across:new T.Vector3(),normal:new T.Vector3(),spare:new T.Vector3(),palm:new T.Vector3(),offset:new T.Vector3(),target:new T.Vector3(),shoulder:new T.Vector3(),elbow:new T.Vector3(),toAlong:new T.Vector3(),toNormal:new T.Vector3(),toAcross:new T.Vector3(),source:new T.Matrix4(),desired:new T.Matrix4(),delta:new T.Quaternion(),world:new T.Quaternion(),parent:new T.Quaternion(),forward:new T.Vector3(),axis:new T.Vector3(),turn:new T.Quaternion(),q:new T.Quaternion()};contactScratch.set(root,s);}
 return s;
}
/** Mid-palm contact, measured from the authored metacarpals instead of treating
 * the wrist joint as the skin's contact point. No rig names or scales change. */
export function humanoidPalmPoint(bones,side,out=new T.Vector3()) {
 const wrist=bones.get(side+'hand');if(!wrist)return out.set(0,0,0);
 const rigid=rigidPalms.get(wrist);
 if(rigid)return wrist.localToWorld(out.copy(rigid.offset));
 const middle=bones.get(side+'handmiddle1'),ring=bones.get(side+'handring1');
 wrist.getWorldPosition(out);
 if(!middle)return out;
 const s=gripScratch(wrist),base=middle.getWorldPosition(s.spare);
 if(ring)base.add(ring.getWorldPosition(s.origin)).multiplyScalar(.5);
 return out.lerp(base,.62);
}

/** Fix palm contact to an object in WORLD space. Desired finger/palm axes are
 * measured independently from bone rolls, then the wrist target compensates
 * for the palm offset. IK can rotate the forearm without twisting the grip. */
export function solveHumanoidGrip(root,bones,side,target,along,normal,curl=1,visualReach) {
 const scaled=scaledFits.get(root);
 if(!scaled)return solveGrip(root,bones,side,target,along,normal,curl,visualReach);
 // Norest's fitted width and depth distort world-space angles and segment
 // lengths. Undo that stretch on both the target and the skeleton for IK.
 // The visual scale is restored before either palm or item is displayed.
 const {fit,scale,undo}=scaled;
 fit.worldToLocal(scaled.target.copy(target));
 undo.copy(fit.matrixWorld).invert();
 fit.scale.setScalar(scale.y);
 try{
  fit.localToWorld(scaled.target);
  undo.premultiply(fit.matrixWorld);
  scaled.along.copy(along).transformDirection(undo);
  scaled.normal.copy(normal).transformDirection(undo);
  const reach=visualReach && {meters:visualReach.meters,inward:scaled.inward.copy(visualReach.inward).transformDirection(undo)};
  return solveGrip(root,bones,side,scaled.target,scaled.along,scaled.normal,curl,reach);
 }finally{
  fit.scale.copy(scale);
  fit.updateWorldMatrix(false,true);
 }
}

function solveGrip(root,bones,side,target,along,normal,curl,visualReach){
 const wrist=bones.get(side+'hand'),middle=bones.get(side+'handmiddle1'),index=bones.get(side+'handindex1'),little=bones.get(side+'handpinky1');
 const rigid=rigidPalms.get(wrist);
 if(!wrist?.parent||!rigid&&(!middle||!index||!little))return false;
 const s=gripScratch(root);
 wrist.getWorldPosition(s.origin);
 if(rigid){
  wrist.getWorldQuaternion(s.world);
  s.along.copy(rigid.offset).normalize().applyQuaternion(s.world);
  s.across.copy(rigid.across).applyQuaternion(s.world);
 }else{
  middle.getWorldPosition(s.along).sub(s.origin).normalize();
  index.getWorldPosition(s.across).sub(little.getWorldPosition(s.spare));
 }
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
 if(!rigid)curlHumanoidFingers(root,bones,side,s.toNormal,curl);
 return true;
}

/** Curl using actual phalanx directions, including differently rolled rigs. */
export function curlHumanoidFingers(root,bones,side,normal,curl=1){
 const wrist=bones.get(side+'hand');
 const digits=fistNormalCache.get(wrist)?.digits;
 if(digits)return poseTuriDigits(wrist,digits,curl,1.8);
 const s=gripScratch(wrist||root);
 const amount=T.MathUtils.clamp(curl,0,1);
 if (!amount) return;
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
const mappedTuriWrists = new WeakSet();
const fistFingerNames = ['index','middle','ring','pinky'];
const fistBends = {thumb:[.10,.16,.12],index:[.34,.43,.28],middle:[.35,.47,.29],ring:[.35,.47,.3],pinky:[.32,.44,.29]};

// Turi's knuckles have different rolls and the fingertips fan out from
// the palm. Each hinge must be perpendicular to its own segment. Copying
// the proximal hinge to the next two joints adds twist down their length.
function measureTuriDigits(bones,side,wrist,inward){
 const joints=[],index=[],jointWorld=new T.Quaternion(),toward=new T.Vector3();
 const at=name=>bones.get(side+'hand'+name);
 for(const [finger,bends] of Object.entries(fistBends)){
  const base=at(finger+'1');
  if(base?.parent!==wrist)return;
  if(finger==='thumb'){
   // Opposition carries the thumb across the palm, outside the curled
   // fingers. Derive its plane from the knuckle row and this hand's depth.
   const middle=at('middle1').getWorldPosition(new T.Vector3());
   const span=at('index1').getWorldPosition(new T.Vector3()).distanceTo(at('pinky1').getWorldPosition(new T.Vector3()));
   toward.copy(middle).addScaledVector(inward,span)
    .sub(base.getWorldPosition(new T.Vector3())).normalize();
  }else toward.copy(inward);
  for(let i=0;i<3;i++){
   const bone=at(finger+(i+1)),next=at(finger+(i+2));
   if(!bone||next?.parent!==bone||next.position.lengthSq()<1e-12)return;
   const local=toward.clone().applyQuaternion(bone.getWorldQuaternion(jointWorld).invert());
   const hinge=new T.Vector3().crossVectors(next.position,local).normalize();
   if(!(hinge.lengthSq()>.5))return;
   // The physical index uses the source Thumb channel in Walk. Its
   // middle and distal folds are authored in the opposite direction.
   if(finger==='index'&&i>0)index.push({bone,next});
   // A staggered release follows the index and rolls to the little
   // finger. Proximal joints begin to move before the fingertip.
   const lag=({thumb:.08,index:0,middle:.06,ring:.12,pinky:.17})[finger]+i*.028;
   joints.push({bone,hinge,rest:bone.quaternion.clone(),bend:bends[i],lag,finger});
  }
 }
 return {joints,index,inward:inward.clone().applyQuaternion(wrist.getWorldQuaternion(jointWorld).invert())};
}

/** Reflect only backwards index bends about the previous phalanx. Work in
 * its local plane so wrist roll and actor orientation have no influence.
 * A shortest-arc swing leaves the authored twist and lateral spread alone. */
export function correctTuriWalkFingers(bones,weight=1){
 if(!Number.isFinite(weight)||weight<=0)return;
 for(const side of ['left','right']){
  const wrist=bones.get(side+'hand'),digits=fistNormalCache.get(wrist)?.digits;
  if(!digits)continue;
  const s=gripScratch(wrist);
  s.normal.copy(digits.inward);
  for(const {bone,next} of digits.index){
   // Carry the palm normal into the current parent's local coordinates.
   s.normal.applyQuaternion(s.q.copy(bone.parent.quaternion).invert());
   const previous=s.along.copy(bone.position).normalize();
   const walkAxis=s.axis.crossVectors(previous,s.normal).normalize();
   if(walkAxis.lengthSq()<.5)continue;
   const current=s.forward.copy(next.position).normalize().applyQuaternion(bone.quaternion);
   const angle=Math.atan2(s.across.crossVectors(previous,current).dot(walkAxis),previous.dot(current));
   if(angle>=0)continue;
   const folded=s.spare.copy(current).applyAxisAngle(walkAxis,-angle*(1+Math.min(1,weight)));
   bone.quaternion.premultiply(s.turn.setFromUnitVectors(current,folded)).normalize();
  }
 }
}

// Blend the hand from the playing clip on approach and release. An
// empty hand can close further than a hand wrapped around an object.
export function blendTuriFreeHand(bones,side,closure,weight){
 const wrist=bones.get(side+'hand'),digits=fistNormalCache.get(wrist)?.digits;
 if(!digits || !(weight>0))return false;
 const {turn}=gripScratch(wrist);
 for(const {bone,hinge,rest,bend} of digits.joints){
  turn.setFromAxisAngle(hinge,bend*2.36*closure).premultiply(rest);
  bone.quaternion.slerp(turn,weight);
 }
 return true;
}

/** Close each joint from its calibrated local rest. No aim or grip socket
 * is moved. The input is the displayed hand release, including interruption
 * easing, and the age of a shot accepted by the simulation, in seconds. */
export function poseTuriHeldHand(bones,side,rest,grip,release,indexRelease,shotAge){
 const wrist=bones.get(side+'hand'),digits=fistNormalCache.get(wrist)?.digits;
 if(!digits)return false;
 const {turn}=gripScratch(wrist);
 const open=T.MathUtils.clamp(release,0,1);
 const pressure=shotAge>=0&&shotAge<.16 ?
  T.MathUtils.smoothstep(shotAge,0,.033)*(1-T.MathUtils.smoothstep(shotAge,.04,.16)):0;
 for(const joint of digits.joints){
  const {bone,hinge,bend,lag,finger}=joint;
  let closure=grip;
  if(side==='left'){
   // Reach the open pose before the palm leaves the prop. On return
   // the outside fingers wrap first, finishing with the index finger.
   closure*=1-T.MathUtils.smoothstep(open,lag,.76+lag);
  }else if(finger==='index'){
   closure*= (.78+.22*pressure)*(1-.84*indexRelease);
  }
  bone.quaternion.copy(rest.get(bone)??joint.rest).multiply(
   turn.setFromAxisAngle(hinge,bend*1.8*T.MathUtils.clamp(closure,0,1))).normalize();
 }
 wrist.updateWorldMatrix(true,true);
 return true;
}

function poseTuriDigits(wrist,digits,amount,scale,displayRest){
 const weight=T.MathUtils.clamp(Number.isFinite(amount)?amount:0,0,1);
 if(!weight&&!displayRest)return;
 const {turn}=gripScratch(wrist);
 for(const {bone,hinge,rest,bend} of digits.joints){
  // The idle clip may already contain a fully bent digit. Apply the
  // requested closure once, relative to the captured neutral rotation.
  bone.quaternion.copy(displayRest?.get(bone)??rest)
   .multiply(turn.setFromAxisAngle(hinge,bend*scale*weight)).normalize();
 }
 wrist.updateWorldMatrix(true,true);
}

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
 const digits=mappedTuriWrists.has(wrist)?measureTuriDigits(bones,side,wrist,inward):undefined;
 fistNormalCache.set(wrist,{directions,handedness:Math.sign(votes),digits});
 return true;
}

export function poseHumanoidFist(root,bones,side,amount=1,displayRest){
 const wrist=bones.get(side+'hand'),middle=bones.get(side+'handmiddle1'),index=bones.get(side+'handindex1'),little=bones.get(side+'handpinky1');
 if(!wrist||!middle||!index||!little)return;
 const s=gripScratch(root);
 const inward=fistNormalCache.get(wrist);
 if(inward?.digits)return poseTuriDigits(wrist,inward.digits,amount,displayRest?1.8:1,displayRest);
 if(!inward){
  middle.getWorldPosition(s.along).sub(wrist.getWorldPosition(s.origin)).normalize();
  index.getWorldPosition(s.across).sub(little.getWorldPosition(s.spare)).normalize();
  s.normal.crossVectors(s.across,s.along).normalize();
  curlHumanoidFingers(root,bones,side,s.normal,amount);
  return;
 }
 // The first-person layer starts at the authored rest pose. Otherwise
 // fingers inherit whatever curl is still fading out of the previous clip.
 // The existing additive gesture keeps its smaller range on top of a clip.
 if (displayRest) {
  for (const finger of Object.keys(fistBends)) for (let segment=1;segment<=3;segment++) {
   const joint=bones.get(side+'hand'+finger+segment);
   const rotation=displayRest.get(joint);
   if (rotation) joint.quaternion.copy(rotation);
  }
  wrist.updateWorldMatrix(false,true);
 }
 const strength=T.MathUtils.clamp(Number.isFinite(amount)?amount:0,0,1)*(displayRest?1.8:1);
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
  mappedTuriWrists.add(wrist);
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
