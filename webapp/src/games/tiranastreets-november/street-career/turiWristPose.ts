import {Bone,MathUtils,Object3D,Quaternion,Vector3} from 'three';
import {solveHumanoidLimb} from './humanoidRig.mjs';

type Side='left'|'right';

function measure(bones:Map<string,Bone>,side:Side){
  const hand=bones.get(side+'hand'),forearm=bones.get(side+'forearm');
  const middle=bones.get(side+'handmiddle1'),ring=bones.get(side+'handring1');
  if(!hand || !forearm || hand.parent!==forearm || !middle || !ring ||
    middle.parent!==hand || ring.parent!==hand || hand.position.lengthSq()<1e-8)return;
  return {hand,forearm,axis:hand.position.clone().normalize(),rest:hand.quaternion.clone(),
    // Match humanoidPalmPoint, expressed in the hand's unscaled local space.
    palm:middle.position.clone().add(ring.position).multiplyScalar(.31)};
}

/** Split the hand solver's rotation into wrist flexion and forearm roll.
 * Turi's exported joints have different local axes on each side. */
export class TuriWristPose {
  private readonly joints:Record<Side,ReturnType<typeof measure>>;
  private readonly relative=new Quaternion();
  private readonly rotation=new Quaternion();
  private readonly axis=new Vector3();
  private readonly offset=new Vector3();
  private readonly previous:Partial<Record<Side,number>>={};

  constructor(private readonly bones:Map<string,Bone>){
    this.joints={left:measure(bones,'left'),right:measure(bones,'right')};
  }

  reset(){
    this.previous.left=this.previous.right=undefined;
  }

  fit(root:Object3D,side:Side,dt:number){
    const joint=this.joints[side];
    if(!joint)return;
    const {hand,forearm,axis,rest,palm}=joint;
    const wanted=hand.quaternion;
    const delta=this.relative.copy(rest).invert().premultiply(wanted);
    const dot=axis.x*delta.x+axis.y*delta.y+axis.z*delta.z;
    let roll=2*Math.atan2(dot,delta.w);
    if(roll>Math.PI)roll-=2*Math.PI;
    if(roll< -Math.PI)roll+=2*Math.PI;
    // At the antipode +180 and -180 denote the same orientation. Keep a
    // continuous turn instead of rolling the entire sleeve inside out.
    const previous=this.previous[side];
    if(previous!==undefined){
      if(Math.abs(roll)>2.55 && roll*previous<0)roll=-roll;
      roll=MathUtils.clamp(roll,previous-dt*9,previous+dt*9);
    }
    roll=this.previous[side]=MathUtils.clamp(roll,-2,2);
    const turn=this.axis.copy(axis).applyQuaternion(delta);
    const angle=axis.angleTo(turn);
    const newHand=this.rotation.identity();
    if(angle>1e-6){
      turn.crossVectors(axis,turn).normalize();
      if(turn.lengthSq()>.5)newHand.setFromAxisAngle(turn,Math.min(.46,angle));
    }
    newHand.multiply(delta.setFromAxisAngle(axis,roll)).multiply(rest);

    // Move the wrist back by the change in palm offset. Reuse the existing
    // limb solver, so the elbow can follow without stretching any bones.
    const offset=this.offset.copy(palm).applyQuaternion(wanted)
      .sub(turn.copy(palm).applyQuaternion(newHand));
    if(offset.lengthSq()>1e-8){
      forearm.localToWorld(offset.add(hand.position));
      solveHumanoidLimb(root,this.bones,side,offset);
    }
    // Most of a palm turn comes from forearm rotation. Counter-rotate the
    // wrist by the same amount to keep the displayed hand in place.
    delta.setFromAxisAngle(axis,roll*.8);
    forearm.quaternion.multiply(delta);
    hand.quaternion.copy(newHand).premultiply(delta.invert());
  }
}
