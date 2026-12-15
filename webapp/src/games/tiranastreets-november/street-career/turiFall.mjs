import {MathUtils,Quaternion,Vector3} from 'three';

// Two poses for Turi's existing skeleton. First the knees give way and
// the hips meet the pavement, then the back settles and one knee relaxes.
// Pitch is relative to each joint's bind pose in avatar space.
const angles=[
  ['hips',-.59,-1.59],['spine',.19,.015],['spine1',.11,.025],['spine2',.08,.04],
  ['neck',.12,.06],['head',.06,.04],
  ['leftupleg',-1.33,-.65],['leftleg',1.27,1.22],['leftfoot',-.36,-.43],
  ['rightupleg',-1.18,-.13],['rightleg',1.04,.23],['rightfoot',-.24,.02],
  ['leftshoulder',0,0],['leftarm',-.46,.11],['leftforearm',-.57,-.04],['lefthand',0,0],
  ['rightshoulder',0,0],['rightarm',.18,.15],['rightforearm',-.15,.07],['righthand',0,0]
];

export const fallSeconds=.42;

export class TuriFall {
  constructor(root,bones) {
    this.root=root;
    this.hips=bones.get('hips');
    this.joints=[];
    this.point=new Vector3();
    this.target=new Quaternion();
    const axis=new Vector3(1,0,0).applyQuaternion(root.getWorldQuaternion(new Quaternion()));
    const inverse=new Quaternion();
    for(const [key,bend,rest] of angles){
      const bone=bones.get(key);
      if(!bone?.parent)continue;
      const local=axis.clone().applyQuaternion(bone.parent.getWorldQuaternion(inverse).invert());
      const pose=pitch=>new Quaternion().setFromAxisAngle(local,pitch).multiply(bone.quaternion);
      this.joints.push({bone,bent:pose(bend),settled:pose(rest)});
    }
    this.supports=[['hips',.144],['spine2',.126],['head',.13],
      ['leftfoot',.155],['rightfoot',.155],['lefttoebase',.045],['righttoebase',.045],
      ['lefthand',.045],['righthand',.045]]
      .map(([key,radius])=>[bones.get(key),radius,key.endsWith('foot')]).filter(([bone])=>bone);
  }

  apply(age,groundY) {
    if(!this.hips || !Number.isFinite(groundY))return;
    const bend=MathUtils.smoothstep(age,0,.24);
    const settle=MathUtils.smoothstep(age,.19,fallSeconds);
    this.root.visible=true;
    if(!bend)return;
    for(const {bone,bent,settled} of this.joints) {
      this.target.slerpQuaternions(bent,settled,settle);
      bone.quaternion.slerp(this.target,bend);
    }
    // Ground the lowest contact using the actual limb lengths, including
    // the initial stride or crouch. Only move the presentation root.
    let lift=-Infinity;
    for(const [bone,radius,foot] of this.supports) {
      // As the feet roll onto the heels, the ankle sits closer to the floor.
      const sole=foot ? radius-.06*settle : radius;
      lift=Math.max(lift,groundY+sole-bone.getWorldPosition(this.point).y);
    }
    this.root.position.y+=lift*MathUtils.smoothstep(bend,0,.35);
  }
}
