import {MathUtils, Quaternion, Vector3, type AnimationAction, type Bone, type Group} from 'three';
import {turiGroundCadence} from '../street-career/groundMotion.mjs';
import {solveHumanoidLimb} from '../street-career/humanoidRig.mjs';

// At one metre per second, one cycle's duration in seconds is also its
// travel in metres. Use the same toe-contact measurements as Street Career.
function cycleLength(action: AnimationAction) {
  const {name, duration} = action.getClip();
  return duration / (turiGroundCadence(1, name, duration) ?? 1);
}

const approach = (value:number, target:number, step:number) =>
  value + MathUtils.clamp(target - value, -step, step);

export function createTuriGait(walk:AnimationAction, run:AnimationAction) {
  const walkLength=cycleLength(walk), runLength=cycleLength(run);
  const pose={moving:0, forward:0, turn:0};
  let travel=0, jog=0, cadence=0;
  return (dt:number, stride:number, slip:number, turn:number, resting:boolean) => {
    if(resting)travel=jog=cadence=pose.forward=pose.turn=0;
    const speed=resting ? 0 : MathUtils.clamp(stride,0,1)*7.6;
    const target=MathUtils.smoothstep(speed,.14,1.15);
    if (!travel && target>0 && dt>0) {
      // Both clips land on the forward left foot here, matching Turi's idle.
      walk.time=walk.getClip().duration/3;
      run.time=run.getClip().duration/3;
    }
    travel=approach(travel,target,dt/.18);
    jog=approach(jog,MathUtils.smoothstep(speed,2.2,5.2),dt/.16);
    pose.moving=MathUtils.smoothstep(travel,0,1)*(1-slip);
    // Settle facing ahead before allowing the idle's over-the-shoulder
    // glance. Keep a camera or district change out of the turn signal.
    pose.forward=Math.max(pose.moving,pose.forward-dt/.55);
    pose.turn=MathUtils.damp(pose.turn,resting ? 0 : turn,18,dt);
    const metres=MathUtils.lerp(walkLength,runLength,jog);
    const rate=Math.min(speed/metres,MathUtils.lerp(1.8,2.5,jog));
    cadence=travel ? MathUtils.damp(cadence,rate,28,dt) : 0;
    // A single clock keeps both feet and opposite arm swings in phase.
    walk.setEffectiveWeight(pose.moving*(1-jog)).setEffectiveTimeScale(cadence*walk.getClip().duration);
    run.setEffectiveWeight(pose.moving*jog).setEffectiveTimeScale(cadence*run.getClip().duration);
    return pose;
  };
}

/** Soften the knees under the existing low pose. Keep each authored ankle
 * in place and preserve the sole orientation, including on a moving step. */
export function createTuriBrace(model:Group,bones:Map<string,Bone>) {
  const hips=bones.get('hips')!, base=new Vector3(), point=new Vector3(), inverse=new Quaternion();
  const legs=(['left','right'] as const).map(side=>{
    const foot=bones.get(side+'foot')!;
    return {side,foot,position:new Vector3(),rotation:new Quaternion(),
      joints:[bones.get(side+'upleg')!,bones.get(side+'leg')!,foot]
        .map(bone=>({bone,rotation:new Quaternion()}))};
  });
  let amount=0,weight=0;
  return {
    sample(dt:number, target:number, enabled:boolean){
      amount=enabled ? approach(amount,target,dt/.2) : 0;
      return MathUtils.smoothstep(amount,0,1);
    },
    restore(){
      if(!weight)return;
      hips.position.copy(base);
      for(const leg of legs)for(const {bone,rotation} of leg.joints)bone.quaternion.copy(rotation);
    },
    apply(low:number){
      weight=low;
      if(!weight)return;
      base.copy(hips.position);
      for(const leg of legs){
        leg.foot.getWorldPosition(leg.position);
        leg.foot.getWorldQuaternion(leg.rotation);
        for(const {bone,rotation} of leg.joints)rotation.copy(bone.quaternion);
      }
      model.worldToLocal(hips.getWorldPosition(point));
      point.y-=.09*weight;
      hips.position.copy(hips.parent!.worldToLocal(model.localToWorld(point)));
      for(const {side,foot,position,rotation} of legs){
        solveHumanoidLimb(model,bones,side,position,true);
        foot.quaternion.copy(foot.parent!.getWorldQuaternion(inverse).invert()).multiply(rotation);
      }
    }
  };
}
