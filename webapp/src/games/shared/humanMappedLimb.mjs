// Developer-only contact-gated candidate solver; no game imports this module
// until its game-specific contact and visual gate has actually passed.
import {Quaternion,Vector3} from 'three';
import {constrainLocalRotation} from './humanPoseConstraints.mjs';
const finite=n=>Number.isFinite(n);
const finiteQ=q=>q&&[q.x,q.y,q.z,q.w].every(finite)&&q.lengthSq()>.99&&q.lengthSq()<1.01;
const finiteV=v=>v&&[v.x,v.y,v.z].every(finite);
function rawAimProposal(bone,endpoint,target){
 if(!bone.parent)return null;
 const origin=bone.getWorldPosition(new Vector3()),from=endpoint.getWorldPosition(new Vector3()).sub(origin),to=target.clone().sub(origin);
 if(from.lengthSq()<1e-12||to.lengthSq()<1e-12)return null;
 const delta=new Quaternion().setFromUnitVectors(from.normalize(),to.normalize());
 const world=bone.getWorldQuaternion(new Quaternion()),parent=bone.parent.getWorldQuaternion(new Quaternion()).invert();
 return parent.multiply(delta.multiply(world));
}
function aimProposal(adapter,bone,endpoint,target){
 const requested=rawAimProposal(bone,endpoint,target),joint=adapter.joint(bone);
 return requested&&joint?constrainLocalRotation(joint,requested):null;
}
const angularDifference=(a,b)=>a.clone().normalize().angleTo(b.clone().normalize());
/** A transactional bounded two-joint IK candidate. It starts from the
 * pre-IK orientation, constrains every analytic/CCD proposal inside the
 * solve, then compares to the established contact-preserving reference.
 * A failed bound/contact/pole gate restores the exact reference pose.
 * No blanket post-clamp, no game physics or other chain mutation. */
export function tryBoundedMappedLimb(adapter,upper,lower,end,initialUpper,initialLower,limits={}){
 if(!adapter?.joint(upper)||!adapter.joint(lower)||!adapter.joint(end)||lower.parent!==upper||end.parent!==lower||!finiteQ(initialUpper)||!finiteQ(initialLower))return false;
 const maxEnd=limits.maxEnd??.0015,maxElbow=limits.maxElbow??.004,maxRotation=limits.maxRotation??.035;
 const referenceUpper=upper.quaternion.clone(),referenceLower=lower.quaternion.clone();
 const referenceElbow=lower.getWorldPosition(new Vector3()),referenceEnd=end.getWorldPosition(new Vector3());
 if(!finiteQ(referenceUpper)||!finiteQ(referenceLower)||!finiteV(referenceElbow)||!finiteV(referenceEnd))return false;
 adapter.stats.attempts++;
 const restore=()=>{upper.quaternion.copy(referenceUpper);lower.quaternion.copy(referenceLower);upper.updateWorldMatrix(true,true);};
 const measure=()=>({end:end.getWorldPosition(new Vector3()).distanceTo(referenceEnd),elbow:lower.getWorldPosition(new Vector3()).distanceTo(referenceElbow)});
 const score=m=>m.end*m.end+.32*m.elbow*m.elbow;
 const propose=(bone,endpoint,target)=>{const q=aimProposal(adapter,bone,endpoint,target);if(!q||!finiteQ(q))return false;bone.quaternion.copy(q);return true;};
 try{
  upper.quaternion.copy(initialUpper);lower.quaternion.copy(initialLower);
  if(!propose(upper,lower,referenceElbow)||!propose(lower,end,referenceEnd))throw Error('bounded proposal unavailable');
  for(let i=0;i<3;i++){
   for(const bone of [lower,upper]){
    const previous=bone.quaternion.clone(),before=score(measure());
    if(!propose(bone,end,referenceEnd)||score(measure())>before+1e-12)bone.quaternion.copy(previous);
   }
  }
  const m=measure(),rotation=Math.max(upper.quaternion.angleTo(referenceUpper),lower.quaternion.angleTo(referenceLower));
  const stable=[upper,lower].every(b=>b.quaternion.angleTo(constrainLocalRotation(adapter.joint(b),b.quaternion))<.0005);
  if(!finite(m.end)||!finite(m.elbow)||!finite(rotation)||!stable||m.end>maxEnd||m.elbow>maxElbow||rotation>maxRotation)throw Error('bounded contact gate');
  adapter.stats.accepted++;if(rotation>1e-5)adapter.stats.changed++;
  adapter.stats.maxEndDelta=Math.max(adapter.stats.maxEndDelta,m.end);adapter.stats.maxElbowDelta=Math.max(adapter.stats.maxElbowDelta,m.elbow);adapter.stats.maxRotationDelta=Math.max(adapter.stats.maxRotationDelta,rotation);
  upper.updateWorldMatrix(true,true);return true;
 }catch{restore();adapter.stats.rejected++;return false;}
}

/** Narrow opt-in for a chain whose proximal ball joint is validated but
 * distal hinge calibration is not yet contact-approved. The proximal
 * proposal is bounded before solving the remaining joint to the established
 * endpoint. No clamp or new limit is applied to the distal joint. */
export function tryBoundedUpperLimb(adapter,upper,lower,end,initialUpper,initialLower,limits={}){
 const proximal=adapter?.joint(upper);
 if(!proximal||proximal.rules.kind!=='ball'||!adapter.joint(lower)||!adapter.joint(end)||lower.parent!==upper||end.parent!==lower||!finiteQ(initialUpper)||!finiteQ(initialLower))return false;
 const maxEnd=limits.maxEnd??.0015,maxElbow=limits.maxElbow??.004,maxRotation=limits.maxRotation??.035;
 const referenceUpper=upper.quaternion.clone(),referenceLower=lower.quaternion.clone();
 const referenceElbow=lower.getWorldPosition(new Vector3()),referenceEnd=end.getWorldPosition(new Vector3());
 if(!finiteQ(referenceUpper)||!finiteQ(referenceLower)||!finiteV(referenceElbow)||!finiteV(referenceEnd))return false;
 adapter.stats.attempts++;
 const restore=()=>{upper.quaternion.copy(referenceUpper);lower.quaternion.copy(referenceLower);upper.updateWorldMatrix(true,true);};
 try{
  upper.quaternion.copy(initialUpper);lower.quaternion.copy(initialLower);
  const bounded=aimProposal(adapter,upper,lower,referenceElbow);
  if(!bounded||!finiteQ(bounded))throw Error('bounded upper unavailable');
  upper.quaternion.copy(bounded);
  // Distal hinge is deliberately the existing freely aimed IK, not constrained.
  const distal=rawAimProposal(lower,end,referenceEnd);
  if(!distal||!finiteQ(distal))throw Error('distal reach unavailable');
  lower.quaternion.copy(distal);
  const endDelta=end.getWorldPosition(new Vector3()).distanceTo(referenceEnd),elbowDelta=lower.getWorldPosition(new Vector3()).distanceTo(referenceElbow);
  const rotation=Math.max(angularDifference(upper.quaternion,referenceUpper),angularDifference(lower.quaternion,referenceLower));
  const stable=angularDifference(upper.quaternion,constrainLocalRotation(proximal,upper.quaternion))<.0005;
  if(!finite(endDelta)||!finite(elbowDelta)||!finite(rotation)||!stable||endDelta>maxEnd||elbowDelta>maxElbow||rotation>maxRotation)throw Error('bounded upper contact gate');
  adapter.stats.accepted++;if(rotation>1e-5)adapter.stats.changed++;
  adapter.stats.maxEndDelta=Math.max(adapter.stats.maxEndDelta,endDelta);adapter.stats.maxElbowDelta=Math.max(adapter.stats.maxElbowDelta,elbowDelta);adapter.stats.maxRotationDelta=Math.max(adapter.stats.maxRotationDelta,rotation);
  upper.updateWorldMatrix(true,true);return true;
 }catch{restore();adapter.stats.rejected++;return false;}
}

