import {MathUtils,Quaternion,Vector3} from 'three';
import {canonicalHumanoidBone} from './humanoidRig.mjs';

const up=new Vector3(0,1,0);
const radians=Math.PI/180;

// Use the head skin's own skeleton. A prop, another actor or a second armature
// under the same wrapper can have identically named joints. Never rename nodes.
export function mapTuriBody(root) {
  let skin,ambiguous=false;
  root.traverse(mesh=>{
    if(!mesh.isSkinnedMesh || mesh.material?.name!=='Turi multi-view head')return;
    const count=mesh.geometry?.attributes?.position?.count;
    const oral=count===130294 && mesh.geometry.userData?.turiOralSlit==='c99d2b79-oral-v1' && mesh.geometry.index?.count===288510;
    if(count!==130154 && count!==45062 && !oral)return;
    if(skin && skin.skeleton!==mesh.skeleton)ambiguous=true;
    skin=mesh;
  });
  const skeleton=skin?.skeleton;
  if(ambiguous || skeleton?.bones?.length!==66 || skeleton.boneInverses?.length!==66)return;
  const bones=new Map(skeleton.bones.map(b=>[canonicalHumanoidBone(b.name),b]));
  const chain=(...keys)=>keys.every((key,i)=>bones.get(key)?.isBone &&
    (!i||bones.get(key).parent===bones.get(keys[i-1])));
  if(!chain('hips','spine','spine1','spine2','neck','head','headfront'))return;
  const body={hips:bones.get('hips'),spine:bones.get('spine'),spine1:bones.get('spine1'),
    chest:bones.get('spine2'),neck:bones.get('neck'),head:bones.get('head')};
  const inverse=bone=>skeleton.boneInverses[skeleton.bones.indexOf(bone)];
  const bind=bone=>inverse(bone).clone().invert();
  for(const side of ['left','right']){
    const at=key=>bones.get(side+key);
    if(!chain('spine2',side+'shoulder',side+'arm',side+'forearm',side+'hand') ||
       !chain('hips',side+'upleg',side+'leg',side+'foot',side+'toebase'))return;
    // In this +Z-facing bind pose anatomical left lies on positive X.
    const sign=side==='left'?1:-1;
    if(!(sign*bind(at('arm')).elements[12]>.1 && sign*bind(at('upleg')).elements[12]>.05))return;
    body[side]={clavicle:at('shoulder'),shoulder:at('arm'),elbow:at('forearm'),wrist:at('hand'),
      hip:at('upleg'),knee:at('leg'),ankle:at('foot'),toes:at('toebase')};
  }
  const headLocal=bind(body.head).premultiply(inverse(body.neck));
  const offset=new Vector3().setFromMatrixPosition(headLocal);
  if(!(offset.y>.05&&offset.y<.08&&Math.hypot(offset.x,offset.z)<.0001))return;
  const rotation=m=>new Quaternion().setFromRotationMatrix(m).normalize().invert();
  body.headRestInverse=rotation(headLocal);
  body.neckRestInverse=rotation(bind(body.neck).premultiply(inverse(body.chest)));
  body.chestRestInverse=rotation(bind(body.chest));
  return body;
}

// Signed twist about the joint's longitudinal axis, independent of flexion.
// The soft limit has unit slope on entry, avoiding a snap at the threshold.
const twist=q=>2*Math.atan2(q.w<0?-q.y:q.y,Math.abs(q.w));
function ease(angle,start,range){
  const excess=Math.abs(angle)-start*radians;
  if(excess<=0)return 0;
  return Math.sign(angle)*(range*radians*Math.tanh(excess/(range*radians))-excess);
}

export function createTuriPosture(root) {
  const body=mapTuriBody(root);
  if(!body)return;
  const {hips,spine,spine1,chest,neck,head}=body;
  const lower=new Quaternion(),upper=new Quaternion(),turn=new Quaternion(),axis=new Vector3();
  const trunk=[spine,spine1,chest];
  // AnimationMixer skips unchanged tracks, including individual joints on
  // paused frames. Recover that joint's unmodified sample before reapplying
  // the correction, even when the idle blend weight changes while paused.
  const sample=(joints,apply)=>{
    const cache=joints.map(bone=>({q:bone.quaternion,raw:bone.quaternion.clone(),last:bone.quaternion.clone()}));
    return weight=>{
      for(const {q,raw,last} of cache){
        if(q.equals(last))q.copy(raw);
        else raw.copy(q);
      }
      apply(weight);
      for(const {q,last} of cache)last.copy(q);
    };
  };
  return {
    // Called on a freshly sampled pose, after any additive glance. The idle
    // concentrates up to 52 degrees at the skull. Share up to eight degrees
    // with the lower neck. Both turns use the neck-to-head axis so the head
    // pivot stays fixed and looking up or down is still authored by the clip.
    settleNeck:sample([neck,head],()=>{
      upper.multiplyQuaternions(head.quaternion,body.headRestInverse);
      lower.multiplyQuaternions(body.neckRestInverse,neck.quaternion);
      const total=ease(twist(lower.multiply(upper)),38,12);
      const share=MathUtils.clamp(total-ease(twist(upper),29,9),-8*radians,8*radians);
      if(!Number.isFinite(share)||(!share&&!total))return;
      neck.quaternion.multiply(turn.setFromAxisAngle(up,share)).normalize();
      head.quaternion.premultiply(turn.setFromAxisAngle(up,total-share)).normalize();
    }),
    // In eye view the idle's over-the-shoulder turn takes both arms almost
    // side-on. Distribute the excess yaw across the three spinal segments.
    // Leave the pelvis, feet, root, clip timing and camera untouched.
    steadyTorso:sample(trunk,idleWeight=>{
      if(!(idleWeight>0))return;
      upper.copy(hips.quaternion);
      for(const bone of trunk)upper.multiply(bone.quaternion);
      const yaw=twist(upper.multiply(body.chestRestInverse));
      const correction=MathUtils.clamp(ease(yaw,17,18),-48*radians,48*radians)*Math.min(idleWeight,1);
      if(!correction||!Number.isFinite(correction))return;
      upper.copy(hips.quaternion);
      for(const bone of trunk){
        axis.copy(up).applyQuaternion(lower.copy(upper).invert());
        bone.quaternion.premultiply(turn.setFromAxisAngle(axis,correction/3)).normalize();
        upper.multiply(bone.quaternion);
      }
    })
  };
}
