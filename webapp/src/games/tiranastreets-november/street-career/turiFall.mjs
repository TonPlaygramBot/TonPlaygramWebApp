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

// A controlled sit and recline uses the same measured support points as
// the fall, but rests the palms behind the hips and leaves one knee raised.
const restAngles=[
  ['hips',-.35,-1.57],['spine',.07,.015],['spine1',.045,.01],['spine2',.06,.015],
  ['neck',.09,.045],['head',.06,.055],
  ['leftupleg',-2.37,-.56],['leftleg',1.86,1.08],['leftfoot',.84,-.36],
  ['rightupleg',-2.26,-.06],['rightleg',1.70,.12],['rightfoot',.89,.14],
  ['leftshoulder',0,0],['leftarm',.52,.32],['leftforearm',-.28,-.15],['lefthand',-.38,-.12],
  ['rightshoulder',0,0],['rightarm',.59,.31],['rightforearm',-.25,-.14],['righthand',-.42,-.12]
];

class GroundPose {
  constructor(root,bones,keys) {
    this.root=root;
    this.hips=bones.get('hips');
    this.joints=[];
    this.point=new Vector3();
    this.target=new Quaternion();
    const axis=new Vector3(1,0,0).applyQuaternion(root.getWorldQuaternion(new Quaternion()));
    const inverse=new Quaternion();
    for(const [key,bend,rest] of keys){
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

  project(bend,settle,groundY) {
    if(!this.hips || !Number.isFinite(groundY) || !bend)return;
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

export class TuriFall extends GroundPose {
  constructor(root,bones){ super(root,bones,angles); }
  apply(age,groundY) {
    if(!this.hips || !Number.isFinite(groundY))return;
    this.root.visible=true;
    this.project(MathUtils.smoothstep(age,0,.24),MathUtils.smoothstep(age,.19,fallSeconds),groundY);
  }
}

export class TuriRest extends GroundPose {
  constructor(root,bones){ super(root,bones,restAngles); }
  apply(age,groundY) {
    this.project(MathUtils.smoothstep(age,0,.56),MathUtils.smoothstep(age,.51,1.16),groundY);
  }
}
