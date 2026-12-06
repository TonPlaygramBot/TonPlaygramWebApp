import {Quaternion} from 'three';
import {QUATERNIUS_ROYALE_ATHLETIC as athletic} from './royaleAthleticClipData.mjs';
import {QUATERNIUS_ROYALE_TRAVERSAL as traversal} from './royaleTraversalClipData.mjs';
import {QUATERNIUS_ROYALE_CLIPS as clips} from './royaleAuthoredClipData.mjs';

// City Operator uses named torso, chest and dotted shoulders. Keep these
// aliases local to the optional track import, rather than remapping the rig.
const alternate={spine1:'torso',spine2:'chest',leftshoulder:'shoulderl',rightshoulder:'shoulderr'};
const keys=['spine1','spine2','leftshoulder','rightshoulder','leftarm','rightarm'];
const identity=new Quaternion(),worldRoot=new Quaternion(),basis=new Quaternion(),inverse=new Quaternion();
const delta=new Quaternion(),sampleA=new Quaternion(),sampleB=new Quaternion(),idleQ=new Quaternion(),aimQ=new Quaternion(),reloadQ=new Quaternion();
const unit=x=>Number.isFinite(x)?Math.max(0,Math.min(1,x)):0;
function sample(track,t,out){
 const [times,values]=track;
 let low=0,high=times.length-1;
 while(high-low>1){const middle=(low+high)>>1;if(times[middle]<=t)low=middle;else high=middle;}
 const span=times[high]-times[low];
 return out.fromArray(values[low]).normalize().slerp(sampleB.fromArray(values[high]).normalize(),
  span>0?unit((t-times[low])/span):0);
}
// Only orientation deltas of upper-body bones. Positions, bones' lengths,
// hands' IK ownership, all gameplay geometry and the camera are untouched.
// Call after the base animation and before the existing hand-contact solver.
export function applyRoyaleAuthoredMotion(root,bones,{time,aim,reloadPhase,weight=1}){
 const use=unit(weight);if(!use)return 0;
 const aiming=unit(aim),reloading=Number.isFinite(reloadPhase),phase=unit(reloadPhase);
 const idleTime=Number.isFinite(time)?((time%clips.idle.duration)+clips.idle.duration)%clips.idle.duration:0;
 const reloadWeight=reloading?Math.sin(Math.PI*phase)**2:0;
 root.getWorldQuaternion(worldRoot).invert();
 let joints=0;
 for(const id of keys){
  const bone=bones.get(id)??bones.get(alternate[id]);if(!bone)continue;
  sample(clips.idle.tracks[id],idleTime,sampleA);
  idleQ.copy(identity).slerp(sampleA,use*(1-aiming)*(1-reloadWeight)*.48);
  sample(clips.aim.tracks[id],aiming*clips.aim.duration,sampleA);
  aimQ.copy(identity).slerp(sampleA,use*aiming*(1-reloadWeight)*.42);
  sample(clips.reload.tracks[id],phase*clips.reload.duration,sampleA);
  reloadQ.copy(identity).slerp(sampleA,use*reloadWeight*.50);
  delta.copy(idleQ).multiply(aimQ).multiply(reloadQ).normalize();
  // Avoid large imported offsets on different shoulder proportions.
  const angle=identity.angleTo(delta);
  if(angle>.16)delta.slerp(identity,1-.16/angle);
  bone.getWorldQuaternion(basis).premultiply(worldRoot);
  inverse.copy(basis).invert();
  bone.quaternion.multiply(delta.premultiply(inverse).multiply(basis)).normalize();
  joints++;
 }
 return joints;
}

export function royaleCrouchPhase(time){
 if(!Number.isFinite(time))return 0;
 const seconds=traversal.crouch.duration;return ((time%seconds)+seconds)%seconds/seconds;
}
export function applyRoyaleTraversalAccent(root,bones,kind,progress,weight){
 return applyTrackAccent(root,bones,traversal[kind],progress,weight);
}
export function applyRoyaleAthleticAccent(root,bones,kind,progress,weight){
 return applyTrackAccent(root,bones,athletic[kind],progress,weight);
}
function applyTrackAccent(root,bones,clip,progress,weight){
 const use=unit(weight);
 if(!clip||!use)return 0;
 const t=unit(progress)*clip.duration;
 root.getWorldQuaternion(worldRoot).invert();
 let count=0;
 for(const id of keys){
  const track=clip.tracks[id],bone=bones.get(id)??bones.get(alternate[id]);
  if(!track||!bone)continue;
  sample(track,t,sampleA);delta.copy(identity).slerp(sampleA,.58*use);
  const angle=identity.angleTo(delta);
  if(angle>.18)delta.slerp(identity,1-.18/angle);
  bone.getWorldQuaternion(basis).premultiply(worldRoot);
  inverse.copy(basis).invert();
  bone.quaternion.multiply(delta.premultiply(inverse).multiply(basis)).normalize();
  count++;
 }
 return count;
}
