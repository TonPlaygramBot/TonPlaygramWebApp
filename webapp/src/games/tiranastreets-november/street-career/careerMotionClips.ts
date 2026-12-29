import * as T from 'three';
import {humanoidBones} from './humanoidRig.mjs';
import reference from './data/careerMotion.json';
import soleSamples from './data/careerSoles.json';
import type {CareerCharacter} from './careerCast';

// Signed tenths of a millimetre from the lowest skinned shoe vertices at
// and between Turi keys. Measured offline by scripts/sample-career-soles.mjs.
type SoleCurve = {sha256:string; height:number; offsets:Record<string,number[]>};
const curves:Record<string,SoleCurve>=soleSamples;

// Bind the three in-place Turi cycles once at character load. The fitted rig
// keeps its original bone lengths, roll, mesh, skin weights and attachment IDs.
// Only local rotations and the vertical shoe correction go into the mixer.
export function careerMotionClips(root:T.Group,character?:CareerCharacter) {
  const curve=character && curves[character.id];
  const offsets=curve && character && curve.sha256===character.sha256 && curve.height===character.height
    ? curve.offsets : undefined;
  root.updateMatrixWorld(true);
  const bones=humanoidBones(root);
  const position=(name:string)=>bones.get(name)!.getWorldPosition(new T.Vector3());
  const targets=[...reference.joints,...reference.limbs.map(([start])=>start)].map((key,i)=>{
    const joint=bones.get(key)!;
    const end=reference.limbs[i-reference.joints.length]?.[1];
    const axis=end?position(end).sub(position(key)).normalize():undefined;
    // A wide bind pose (e.g. the personal avatar) is not a resting pose.
    // Lower the elbows and let the wrists hang a little forward of the hips.
    // Keep the original axis for the rotation and all moving cycles.
    const idleAxis=axis && key.endsWith('arm') && Math.abs(axis.x)>.42 ?
      new T.Vector3(Math.sign(axis.x)*(key.endsWith('forearm')?.06:.24),-1,
        key.endsWith('forearm')?.16:-.04).normalize() : axis;
    return {
      joint,rest:joint.quaternion.clone(),bind:joint.getWorldQuaternion(new T.Quaternion()),
      axis,idleAxis
    };
  });
  const hips=bones.get('hips')!, base=hips.position.clone();
  const scale=hips.parent!.getWorldScale(new T.Vector3()).y;
  const feet=['left','right'].map(side=>{
    const ankle=bones.get(side+'foot')!, toe=bones.get(side+'toebase')!;
    const heel=position(side+'foot'),tip=position(side+'toebase');
    // Keep the support samples on the original ground plane in bind pose.
    heel.y=tip.y=0;
    return {ankle,toe,heel:ankle.worldToLocal(heel),tip:toe.worldToLocal(tip)};
  });
  const up=new T.Vector3(),direction=new T.Vector3(),q=new T.Quaternion();
  return reference.clips.map(({name,duration,frames})=>{
    const idle=name==='Idle';
    const support=offsets?.[name];
    const rotations=targets.map(()=>[] as number[]);
    const times:number[]=[],heights:number[]=[];
    for(let frame=0;frame<=frames.length;frame++){
      const values=frames[frame%frames.length];
      times.push(frame*duration/frames.length);
      hips.position.copy(base);
      let offset=0;
      for(const [i,{joint,bind,axis,idleAxis}] of targets.entries()){
        if(axis){
          direction.fromArray(values,offset).normalize();
          offset+=3;
          // The original idle looks over one shoulder in a wide stance.
          // Retain a relaxed stance on narrower bodies and avoid leg crossing.
          if(idle && idleAxis)direction.lerp(idleAxis,.68).normalize();
          q.setFromUnitVectors(axis,direction);
        }else{
          q.fromArray(values,offset).normalize();
          offset+=4;
          q.slerp(neutral,idle?.74:.34);
        }
        q.multiply(bind);
        joint.quaternion.copy(joint.parent!.getWorldQuaternion(parentWorld).invert().multiply(q));
        rotations[i].push(...joint.quaternion.toArray());
      }
      let lowest=Infinity;
      for(const foot of feet){
        lowest=Math.min(lowest,foot.ankle.localToWorld(up.copy(foot.heel)).y,
          foot.toe.localToWorld(up.copy(foot.tip)).y);
      }
      heights.push(base.y-lowest/scale);
    }
    for(const {joint,rest} of targets)joint.quaternion.copy(rest);
    root.updateMatrixWorld(true);
    // Interpolating joint rotations between keys swings the sole in an arc.
    // Use a denser translation track for the faster cycles without resampling
    // any rotations or doing skinning work on the phone.
    const curve=support?.length && support.length%frames.length===0 ? support : undefined;
    const steps=curve?.length ?? frames.length;
    const positionTimes:number[]=[],translations:number[]=[];
    for(let i=0;i<=steps;i++){
      const sample=i%steps;
      const key=sample*frames.length/steps;
      const first=Math.floor(key);
      const height=T.MathUtils.lerp(heights[first],heights[first+1],key-first);
      positionTimes.push(i*duration/steps);
      translations.push(base.x,height+(curve?.[sample]??0)/(scale*10000),base.z);
    }
    return new T.AnimationClip(name,duration,[
      ...targets.map(({joint},i)=>new T.QuaternionKeyframeTrack(joint.name+'.quaternion',times,rotations[i])),
      new T.VectorKeyframeTrack(hips.name+'.position',positionTimes,translations)
    ]);
  });
}
const neutral=new T.Quaternion(),parentWorld=new T.Quaternion();
