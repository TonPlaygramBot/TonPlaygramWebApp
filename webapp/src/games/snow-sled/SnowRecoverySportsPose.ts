import {createWinterSignedHinges,measureWinterSignedHinge} from './winterSignedHinge.mjs';
import manifest from './winter-recovery-manifest.json';
import seated from './winter-rider-pose.json';
import * as T from 'three';
const UP=new T.Vector3(0,1,0),FWD=new T.Vector3(0,0,1),SIDE=new T.Vector3(1,0,0);
const q=()=>new T.Quaternion(),v=()=>new T.Vector3();
const semantic=(name:string)=>name.replace(/^mixamorig:?/,'');
const signedPoseLimits=createWinterSignedHinges(manifest,seated);
export function limitRecoveryJoint(name:string,local:T.Quaternion){
 const j=signedPoseLimits.get(semantic(name));if(!j)return local;
 const m=measureWinterSignedHinge(j,local);if(!Number.isFinite(m.flex)||!Number.isFinite(m.spread)||!Number.isFinite(m.twist))return j.bind.clone();
 const flex=T.MathUtils.clamp(m.flex,j.minFlex,j.maxFlex),spread=T.MathUtils.clamp(m.spread,-j.maxSpread,j.maxSpread),twist=T.MathUtils.clamp(m.twist,-j.maxTwist,j.maxTwist);
 if(Math.abs(flex-m.flex)+Math.abs(spread-m.spread)+Math.abs(twist-m.twist)<1e-8)return local;
 const plane=j.primary.clone().applyAxisAngle(j.hinge,flex),direction=plane.multiplyScalar(Math.cos(spread)).addScaledVector(j.hinge,Math.sin(spread)).normalize();
 return j.bind.clone().multiply(q().setFromUnitVectors(j.primary,direction)).multiply(q().setFromAxisAngle(j.primary,twist)).normalize();
}
export function authoredRecoveryPose(root:T.Object3D,clip:T.AnimationClip){
 if(clip.name!=='HOLD_neutral_walk_stride_IN_PLACE_60Hz_LOOP'||clip.tracks.length!==23)throw Error('Unverified recovery motion source');
 const bones=new Map<string,T.Bone>();root.traverse(n=>{if((n as T.Bone).isBone)bones.set(n.name,n as T.Bone);});
 const original=new Map([...bones].map(([n,b])=>[n,b.quaternion.clone()]));
 const motion=new Map(clip.tracks.filter(t=>t.name.endsWith('.quaternion')).map(t=>[semantic(t.name.split('.')[0]),t.createInterpolant()]));
 const sample=(name:string,phase:number)=>{const i=motion.get(semantic(name));if(!i)return null;const a=i.evaluate(((phase%1+1)%1)*clip.duration);return q().fromArray(a).normalize();};
 // Blend opposing source stride samples ONLY on the axial/arm chain. Keep
 // the exact original grounded lower-body pose, no single-foot walking freeze.
 const standing=new Map([...original].map(([n,b])=>{const s=semantic(n);if(!/^(Spine|Neck|Head|LeftShoulder|RightShoulder|LeftArm|RightArm|LeftForeArm|RightForeArm|LeftHand$|RightHand$)/.test(s))return[n,b] as const;const a=sample(n,.02),c=sample(n,.52);return[n,a&&c?a.slerp(c,.5):b] as const;}));
 for(const [name,rot] of standing)standing.set(name,limitRecoveryJoint(name,rot));
 return {standing,sample,clipDuration:clip.duration};
}
type Pose=ReturnType<typeof authoredRecoveryPose>;
type Ground=(x:number,z:number)=>number|null;
export function createSportsPushPose(root:T.Object3D,pose:Pose,sled:T.Object3D){
 const bones=new Map<string,T.Bone>();root.traverse(n=>{if((n as T.Bone).isBone)bones.set(semantic(n.name),n as T.Bone);});
 const get=(name:string)=>{const b=bones.get(name);if(!b)throw Error('Missing exact recovery bone '+name);return b;};
 const wp=(b:T.Object3D)=>b.getWorldPosition(v()),wq=(b:T.Object3D)=>b.getWorldQuaternion(q());
 const setQ=(b:T.Bone,w:T.Quaternion)=>{b.quaternion.copy(b.parent?wq(b.parent).invert().multiply(w):w);b.updateWorldMatrix(true,true);};
 const direct=(b:T.Bone,child:T.Bone,target:T.Vector3)=>{const p=wp(b),current=wp(child).sub(p).normalize(),desired=target.clone().sub(p).normalize();if(current.lengthSq()<.9||desired.lengthSq()<.9)return;setQ(b,q().setFromUnitVectors(current,desired).multiply(wq(b)));};
 function twoBone(a:T.Bone,b:T.Bone,c:T.Bone,target:T.Vector3,pole:T.Vector3){
  const A=wp(a),B=wp(b),C=wp(c),l1=A.distanceTo(B),l2=B.distanceTo(C),axis=target.clone().sub(A);const d=T.MathUtils.clamp(axis.length(),Math.abs(l1-l2)+.002,l1+l2-.002);axis.normalize();const perpendicular=pole.clone().addScaledVector(axis,-pole.dot(axis)).normalize();if(perpendicular.lengthSq()<.9)return false;
  const along=(l1*l1+d*d-l2*l2)/(2*d),height=Math.sqrt(Math.max(0,l1*l1-along*along));const mid=A.clone().addScaledVector(axis,along).addScaledVector(perpendicular,height);direct(a,b,mid);direct(b,c,A.clone().addScaledVector(axis,d));return true;
 }
 /** Exact source hinge: solve signed flex and align upper-arm basis. */
 function signedArm(a:T.Bone,b:T.Bone,c:T.Bone,target:T.Vector3,pole:T.Vector3,j:any){
  const A=wp(a),l1=b.position.length(),l2=c.position.length(),axis=target.clone().sub(A),raw=axis.length();
  if(raw<Math.abs(l1-l2)+.002||raw>l1+l2-.002)return false;
  const d=raw;axis.normalize();
  const perp=pole.clone().addScaledVector(axis,-pole.dot(axis)).normalize(),along=(l1*l1+d*d-l2*l2)/(2*d),height=Math.sqrt(Math.max(0,l1*l1-along*along));
  if(perp.lengthSq()<.9)return false;
  const E=A.clone().addScaledVector(axis,along).addScaledVector(perp,height),W=A.clone().addScaledVector(axis,d),uW=E.clone().sub(A).normalize(),lW=W.clone().sub(E).normalize(),uL=b.position.clone().normalize(),pL=c.position.clone().normalize();
  const h=j.hinge.clone(),partial=pL.clone().addScaledVector(h,-pL.dot(h)),cross=h.clone().cross(pL),parallel=h.clone().multiplyScalar(pL.dot(h));
  const aa=uL.dot(partial.applyQuaternion(j.bind)),bb=uL.dot(cross.applyQuaternion(j.bind)),cc=uL.dot(parallel.applyQuaternion(j.bind)),r=Math.hypot(aa,bb);
  if(r<1e-6)return false;
  const offset=Math.atan2(bb,aa),theta=Math.acos(T.MathUtils.clamp((uW.dot(lW)-cc)/r,-1,1));const angles=[offset+theta,offset-theta].flatMap(x=>[x,x+Math.PI*2,x-Math.PI*2]).filter(x=>x>=j.minFlex&&x<=j.maxFlex);
  if(!angles.length)return false;
  const flex=angles.sort((a,b)=>Math.abs(a)-Math.abs(b))[0],local=j.bind.clone().multiply(q().setFromAxisAngle(h,flex)),lL=pL.clone().applyQuaternion(local).normalize();
  const basis=(u:T.Vector3,l:T.Vector3)=>{const side=l.clone().addScaledVector(u,-l.dot(u)).normalize(),normal=u.clone().cross(side).normalize();return q().setFromRotationMatrix(new T.Matrix4().makeBasis(u,side,normal));};
  setQ(a,basis(uW,lW).multiply(basis(uL,lL).invert()));b.quaternion.copy(local);b.updateWorldMatrix(true,true);return true;
 }
 const saved=new Map([...bones].map(([name,b])=>[name,b.quaternion.clone()]));
 for(const b of bones.values()){const standingQ=pose.standing.get(b.name);if(standingQ)b.quaternion.copy(standingQ);}root.updateWorldMatrix(true,true);
 const inverseRoot=wq(root).invert(),flatFeet=new Map(['Left','Right'].map(name=>[name,inverseRoot.clone().multiply(wq(get(name+'Foot')))]));
 for(const [name,b] of bones)b.quaternion.copy(saved.get(name)!);root.updateWorldMatrix(true,true);
 const hinges=createWinterSignedHinges(manifest,seated);
 const targets=[{side:'Left',local:new T.Vector3(.3689831566810608,.28100000143051147,-.3008993864059448)},{side:'Right',local:new T.Vector3(-.3689831566810608,.28100000143051147,-.3008993864059448)}];
 let phase=0,lastProgress:number|null=null,metrics={handError:0,footError:0,finite:true,reachable:true};
 function apply(distance:number,progressSpeed:number,heading:T.Quaternion,ground:Ground,lean=.95){
  if(lastProgress===null)lastProgress=distance;
  const delta=distance-lastProgress;lastProgress=distance;
  phase=(phase+Math.abs(delta)/.70)%1;
  const forward=FWD.clone().applyQuaternion(heading),side=SIDE.clone().applyQuaternion(heading);
  // Authoring pose supplies arm/axial baseline and a stance-preserving foot
  // orientation. Foot steps are phase driven by actual travelled distance.
  for(const b of bones.values()){const standingQ=pose.standing.get(b.name);if(standingQ)b.quaternion.copy(standingQ);}
  root.updateWorldMatrix(true,true);
  const spine=get('Spine');setQ(spine,q().setFromAxisAngle(side,lean).multiply(wq(spine)));
  const base=wp(root);let handError=0,footError=0,reachable=true;
  for(const [i,name] of ['Left','Right'].entries()){
   const t=(phase+i*.5)%1,stance=t<.60,step=stance?.16-.32*t/.6:-.16+.32*(t-.6)/.4,lift=stance?0:.075*Math.sin(Math.PI*(t-.6)/.4);
   const ankle=base.clone().addScaledVector(side,i===0?.14:-.14).addScaledVector(forward,step-.06);
   ankle.y=(ground(ankle.x,ankle.z)??base.y+.34)+.115+lift;
   const a=get(name+'UpLeg'),b=get(name+'Leg'),c=get(name+'Foot');twoBone(a,b,c,ankle,forward.clone().addScaledVector(side,i===0?.40:-.40));
   // Toe forward, use verified source neutral foot twist rather than a world-axis guess.
   setQ(c,heading.clone().multiply(flatFeet.get(name)!));
   footError=Math.max(footError,wp(c).distanceTo(ankle));
  }
  for(const row of targets){const hand=get(row.side+'Hand'),elbow=get(row.side+'ForeArm'),upper=get(row.side+'Arm'),finger=get(row.side+'HandMiddle1');
   const goal=sled.localToWorld(row.local.clone()),handLength=wp(finger).distanceTo(wp(hand)),wrist=goal.clone().add(forward.clone().negate().addScaledVector(UP,.35).normalize().multiplyScalar(handLength)),pole=side.clone().multiplyScalar(row.side==='Left'?1:-1).addScaledVector(UP,-.65);
   if(!signedArm(upper,elbow,hand,wrist,pole,hinges.get(row.side+'ForeArm'))){reachable=false;handError=Math.max(handError,wp(finger).distanceTo(goal));continue;}direct(hand,finger,goal);const axis=wp(finger).sub(wp(hand)).normalize();setQ(hand,q().setFromAxisAngle(axis,row.side==='Left'?-0.72:0.72).multiply(wq(hand)));handError=Math.max(handError,wp(finger).distanceTo(goal));
  }
  metrics={handError,footError,reachable,finite:Number.isFinite(handError)&&Number.isFinite(footError)&&reachable};root.updateMatrixWorld(true);return metrics;
 }
 return {apply,reset(){phase=0;lastProgress=null;},inspect:()=>metrics};
}
