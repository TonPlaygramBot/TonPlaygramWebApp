import { MathUtils, Quaternion, Vector3 } from 'three';
import { solveHumanoidLimb } from './humanoidRig.mjs';

const pitchAxis=new Vector3(1,0,0);
export const approachRun=speed=>MathUtils.smoothstep(Number.isFinite(speed)?speed:0,3.1,6.2);

// The IK solver chooses its own knee/elbow plane even for a target that is
// only a millimetre away. Fade the joint rotations to avoid popping into that
// plane at either end of the animation. All targets are in actor space.
export class TuriTraversalPose {
  constructor(root,bones){
    this.root=root;this.bones=bones;
    this.upper=new Quaternion();this.lower=new Quaternion();this.foot=new Quaternion();
    this.goal=new Quaternion();this.rotation=new Quaternion();this.target=new Vector3();
    this.soles=new Map();
    // The optional jump module may finish loading partway through a stride.
    // Read neutral ankle orientations from the skin's inverse bind matrices.
    root.traverse(mesh=>{
      if(!mesh.isSkinnedMesh||!mesh.skeleton||this.soles.size===2)return;
      for(const side of ['left','right']){
        const i=mesh.skeleton.bones.indexOf(bones.get(side+'foot'));
        const inverse=mesh.skeleton.boneInverses[i];
        if(inverse)this.soles.set(side,new Quaternion().setFromRotationMatrix(inverse).invert().normalize());
      }
    });
  }
  leadingFoot(){
    const left=this.bones.get('leftfoot'),right=this.bones.get('rightfoot');
    if(!left||!right)return 'right';
    const lead=this.root.worldToLocal(left.getWorldPosition(this.target)).z;
    return lead>this.root.worldToLocal(right.getWorldPosition(this.target)).z?'left':'right';
  }
  solve(side,leg,target,weight,pitch=0){
    if(!(weight>0))return;
    const upper=this.bones.get(side+(leg?'upleg':'arm'));
    const lower=this.bones.get(side+(leg?'leg':'forearm'));
    const end=this.bones.get(side+(leg?'foot':'hand'));
    if(!upper||!lower||!end)return;
    this.upper.copy(upper.quaternion);this.lower.copy(lower.quaternion);
    const sole=leg&&this.soles.get(side);
    if(sole)end.getWorldQuaternion(this.foot);
    if(!solveHumanoidLimb(this.root,this.bones,side,this.root.localToWorld(this.target.copy(target)),leg))return;
    upper.quaternion.slerp(this.upper,1-weight);
    lower.quaternion.slerp(this.lower,1-weight);
    // Lift the heel in flight, level the sole for contact. Blending in world
    // space prevents the shin's bend from folding the toes under the ankle.
    if(sole){
      this.root.getWorldQuaternion(this.goal).multiply(this.rotation.setFromAxisAngle(pitchAxis,pitch)).multiply(sole);
      lower.getWorldQuaternion(this.rotation).invert();
      end.quaternion.multiplyQuaternions(this.rotation,this.foot.slerp(this.goal,weight)).normalize();
    }
    upper.updateWorldMatrix(false,true);
  }
}
