import * as T from 'three';
import {humanoidBones} from './humanoidRig.mjs';
import reference from './data/careerMotion.json';
import soleSamples from './data/careerSoles.json';
import type {CareerCharacter} from './careerCast';

// Signed tenths of a millimetre from the lowest skinned shoe vertices at
// and between Turi keys. Each sample lasts 1/rate of a source frame.
// Measured offline by scripts/sample-career-soles.mjs.
type SoleCurve = {sha256:string; height:number; offsets:Record<string,{rates:number[]; values:number[]}>};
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
    const samples=offsets?.[name];
    // A newly sampled source cycle may have a different frame count.
    const support=samples && samples.rates?.length===samples.values.length &&
      samples.rates.reduce((total,rate)=>total+1/rate,0)===frames.length ? samples : undefined;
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
    // The lowest point changes quickly when support switches feet. Only
    // the hip translation needs extra keys there. Rates are powers of two
    // so these fractional steps land exactly on the original frame times.
    const steps=support?.values.length ?? frames.length;
    const positionTimes:number[]=[],translations:number[]=[];
    let key=0;
    for(let i=0;i<steps;i++){
      const first=Math.floor(key);
      const height=T.MathUtils.lerp(heights[first],heights[first+1],key-first);
      positionTimes.push(key*duration/frames.length);
      translations.push(base.x,height+(support?.values[i]??0)/(scale*10000),base.z);
      key+=1/(support?.rates[i]??1);
    }
    positionTimes.push(duration);
    translations.push(translations[0],translations[1],translations[2]);
    return new T.AnimationClip(name,duration,[
      ...targets.map(({joint},i)=>new T.QuaternionKeyframeTrack(joint.name+'.quaternion',times,rotations[i])),
      new T.VectorKeyframeTrack(hips.name+'.position',positionTimes,translations)
    ]);
  });
}
const neutral=new T.Quaternion(),parentWorld=new T.Quaternion();
