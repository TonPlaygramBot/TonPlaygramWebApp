import {Bone, MathUtils, Quaternion, Vector3} from 'three';
import {humanoidPalmPoint} from './humanoidHands.mjs';

const armJoint=/^(?:left|right)(?:shoulder|arm|forearm|hand(?:(?:index|middle|ring|pinky|thumb)[123])?)$/;

/** The mixer and hand solver each produce a complete pose. Ease the handoff
 * between them on Turi's existing skeleton, after both have been evaluated.
 * The body, head, feet and action clocks are independent of this pass. */
export class TuriArmTransition {
  private readonly joints:{bone:Bone;shown:Quaternion}[]=[];
  private readonly targetPalm=new Vector3();
  private readonly shownPalm=new Vector3();
  private item?:string;
  private gesture='';
  private elapsed=0;
  private duration=0;

  constructor(private readonly bones:Map<string,Bone>){
    for(const [name,bone] of bones)if(armJoint.test(name))
      this.joints.push({bone,shown:bone.quaternion.clone()});
  }

  reset(){
    this.item=undefined;
    this.duration=0;
  }

  apply(dt:number,motion:string,item:string,gesture:string,display?:Vector3){
    // Keep the mixer's existing walk/run transitions and free arm swing.
    // A handoff back to a moving clip finishes on its original 180 ms fade.
    if(this.item!==undefined && (this.item!==item || this.gesture!==gesture)){
      this.elapsed=0;
      if(this.item!==item)this.duration=.22;
      else if(gesture==='punch')this.duration=.14;
      else this.duration=motion==='Idle' ? .20 : .18;
    }
    this.item=item;
    this.gesture=gesture;
    let weight=1;
    if(this.duration){
      // Advance only the remaining fraction of the curve. This reaches the
      // live target exactly and follows the shortest arc even on interruption.
      const before=MathUtils.smoothstep(this.elapsed,0,this.duration);
      this.elapsed+=dt;
      const after=MathUtils.smoothstep(this.elapsed,0,this.duration);
      if(after>=1)this.duration=0;
      else weight=(after-before)/(1-before);
    }
    if(weight<1 && display)humanoidPalmPoint(this.bones,'right',this.targetPalm);
    for(const {bone,shown} of this.joints){
      if(weight<1)bone.quaternion.copy(shown.slerp(bone.quaternion,weight));
      else shown.copy(bone.quaternion);
    }
    if(weight<1 && display){
      // Keep the same cosmetic contact as the incoming pose while the
      // wrist is still travelling. Only the rendered copy follows the hand.
      humanoidPalmPoint(this.bones,'right',this.shownPalm);
      display.add(this.shownPalm.sub(this.targetPalm));
    }
  }
}
