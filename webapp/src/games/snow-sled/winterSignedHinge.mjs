import {Quaternion,Vector3,MathUtils} from 'three';
const D=MathUtils.degToRad;
const exact='70c5b0739abef197adf8a62964cff16849b3923f51e8b439c51a3ebfe99f5c70';
const jointNames=['LeftForeArm','RightForeArm','LeftLeg','RightLeg'];
const cleanName=s=>s.replace(/^mixamorig:?/,'');
const finite=v=>v.every(Number.isFinite);
const vec=a=>new Vector3(...a).normalize();
const quat=a=>new Quaternion(...a).normalize();
const signed=a=>Math.atan2(Math.sin(a),Math.cos(a));
function swingAndTwist(bind,primary,local){
 const q=bind.clone().invert().multiply(local).normalize();if(q.w<0)q.set(-q.x,-q.y,-q.z,-q.w);
 const p=new Vector3(q.x,q.y,q.z).dot(primary);
 const t=new Quaternion(primary.x*p,primary.y*p,primary.z*p,q.w);
 if(t.lengthSq()<1e-12)t.identity();else t.normalize();
 const direction=primary.clone().applyQuaternion(q.clone().multiply(t.clone().invert())).normalize();
 const twist=signed(2*Math.atan2(new Vector3(t.x,t.y,t.z).dot(primary),t.w));
 return {direction,twist};
}
/** Source-bound signed *sports pose* flex planes. The seated contact pose is
 * the calibration authority, not a generic humanoid forward-axis guess. */
export function createWinterSignedHinges(manifest,pose){
 if(manifest?.sha256!==exact||manifest.jointCount!==52||pose?.sourceSha!==exact||pose.bones?.length!==52||pose.samples?.length!==9)throw Error('Winter sports rig identity mismatch');
 const by=new Map(manifest.bones.map(x=>[x.semantic,x]));
 return new Map(jointNames.map(name=>{
  const b=by.get(name),i=pose.bones.findIndex(n=>cleanName(n)===name);
  if(!b||i<0||!finite(b.localPrimaryAxis??[])||!finite(b.localRotation??[]))throw Error('Missing signed sports joint');
  const primary=vec(b.localPrimaryAxis),bind=quat(b.localRotation),samples=pose.samples.map(s=>{
    const local=quat(s.quaternions[i]);const {direction}=swingAndTwist(bind,primary,local);
    return primary.clone().cross(direction).normalize();
  });
  if(samples.some(x=>x.lengthSq()<.99))throw Error('Degenerate authored flex direction');
  const hinge=samples.reduce((a,v)=>a.add(v),new Vector3()).normalize();
  const maxAxisDeviation=Math.max(...samples.map(x=>hinge.angleTo(x)));
  if(Math.abs(hinge.dot(primary))>1e-6||maxAxisDeviation>D(1))throw Error('Unstable signed sports hinge');
  return [name,{name,parent:b.parent,bind,primary,hinge,maxAxisDeviation,
    minFlex:D(name.endsWith('ForeArm')?-3:0),maxFlex:D(145),maxSpread:D(8),maxTwist:D(name.endsWith('ForeArm')?74:12)}];
 }));
}
/** Measure a parent-local quaternion, preserving sign and separating twist. */
export function measureWinterSignedHinge(joint,local){
 const {direction,twist}=swingAndTwist(joint.bind,joint.primary,local);
 const plane=direction.clone().addScaledVector(joint.hinge,-direction.dot(joint.hinge));
 const flex=plane.lengthSq()>1e-12?Math.atan2(joint.hinge.dot(joint.primary.clone().cross(plane.normalize())),joint.primary.dot(plane)):0;
 return {flex,spread:Math.asin(MathUtils.clamp(direction.dot(joint.hinge),-1,1)),twist};
}
/** Pure candidate for a soft signed flex stop. No teleport, no bone mutation,
 * no automatic injection into the already validated ragdoll. Dynamics must be
 * verified against actual Cannon contact/pivot/error tests before activation. */
export function computeWinterSignedStop(joint,angle,angularRate,{stiffness=12,damping=1.4,maxTorque=14}={}){
 if(!Number.isFinite(angle)||!Number.isFinite(angularRate))return 0;
 if(angle<joint.minFlex)return MathUtils.clamp(stiffness*(joint.minFlex-angle)-damping*Math.min(0,angularRate),0,maxTorque);
 if(angle>joint.maxFlex)return MathUtils.clamp(-stiffness*(angle-joint.maxFlex)-damping*Math.max(0,angularRate),-maxTorque,0);
 return 0;
}

/** Optional coupled swing/twist soft-stop, computed in exact parent-local
 * coordinates. Returns a bounded correction torque; no transform clamping. */
export function computeWinterAngularStop(joint,local,relativeAngularVelocity,{stiffness=35,damping=3,maxTorque=35}={}){
 if(!finite(local.toArray())||!finite(relativeAngularVelocity.toArray()))return new Vector3();
 const m=measureWinterSignedHinge(joint,local),f=MathUtils.clamp(m.flex,joint.minFlex,joint.maxFlex),sp=MathUtils.clamp(m.spread,-joint.maxSpread,joint.maxSpread),tw=MathUtils.clamp(m.twist,-joint.maxTwist,joint.maxTwist);
 if(Math.max(Math.abs(m.flex-f),Math.abs(m.spread-sp),Math.abs(m.twist-tw))<1e-7)return new Vector3();
 const plane=joint.primary.clone().applyAxisAngle(joint.hinge,f);
 const direction=plane.multiplyScalar(Math.cos(sp)).addScaledVector(joint.hinge,Math.sin(sp)).normalize();
 const target=joint.bind.clone().multiply(new Quaternion().setFromUnitVectors(joint.primary,direction)).multiply(new Quaternion().setFromAxisAngle(joint.primary,tw)).normalize();
 const error=target.multiply(local.clone().invert()).normalize();if(error.w<0)error.set(-error.x,-error.y,-error.z,-error.w);
 const axis=new Vector3(error.x,error.y,error.z),l=axis.length();if(l<1e-8)return new Vector3();
 axis.divideScalar(l);const angle=2*Math.atan2(l,error.w),rate=relativeAngularVelocity.dot(axis);
 return axis.multiplyScalar(MathUtils.clamp(stiffness*angle-damping*Math.min(0,rate),0,maxTorque));
}

