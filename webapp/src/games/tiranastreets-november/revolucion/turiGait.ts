import {MathUtils, Quaternion, Vector3, type AnimationAction, type Bone, type Group} from 'three';
import {createTuriFootwork, createToePlant, placeTuriBoot, strideRatio, type Footwork} from './turiFootwork';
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

export function createTuriGait(walk:AnimationAction, run:AnimationAction, model?:Group) {
  const walkLength=cycleLength(walk), runLength=cycleLength(run);
  const footwork=model && createTuriFootwork(model);
  const pose={moving:0, forward:0, turn:0, steps:{x:0,z:1,pivot:0,phase:0,transfer:0,plant:0,sprint:0}};
  let travel=0, jog=0, cadence=0;
  return (dt:number, stride:number, slip:number, turn:number, resting:boolean, calm=false) => {
    if(resting)travel=jog=cadence=pose.forward=pose.turn=0;
    const speed=resting ? 0 : MathUtils.clamp(stride,0,1)*7.6;
    // Slow analogue movement still needs separate swing and stance phases.
    // Blending the walk into idle shortens both the step and the arm swing.
    const target=Math.sqrt(MathUtils.clamp((speed-.05)/.69,0,1));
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
    if(footwork)pose.steps=footwork(dt,pose.moving,!resting && !slip,calm);
    // Side steps have less travel per cycle on the measured boot paths.
    // Shorten the cycle, retaining the same upper cadence bound for sprints.
    const length=MathUtils.lerp(walkLength,runLength,jog);
    const cap=MathUtils.lerp(1.8,2.5,jog);
    const reach=Math.max(.24,MathUtils.smoothstep(target,0,1));
    pose.steps.sprint=MathUtils.smoothstep(speed,4.9,7.6);
    const metres=length*reach*strideRatio(pose.steps.x,pose.steps.sprint);
    const rate=Math.min(speed/metres,cap);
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
  const pivot=new Quaternion(), up=new Vector3(0,1,0);
  const legs=(['left','right'] as const).map(side=>{
    const foot=bones.get(side+'foot')!;
    return {side,foot,toe:bones.get(side+'toebase'),position:new Vector3(),rotation:new Quaternion(),
      tip:new Vector3(),plant:createToePlant(),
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
    apply(low:number,step:Footwork){
      const steering=Math.max(Math.abs(step.x),1-step.z,step.transfer);
      const contact=step.plant*(1-step.transfer);
      weight=Math.max(low,steering>.001 ? steering : 0,contact);
      if(!weight) {
        for (const leg of legs) leg.plant.reset();
        return;
      }
      base.copy(hips.position);
      for(const leg of legs){
        leg.foot.getWorldPosition(leg.position);
        leg.foot.getWorldQuaternion(leg.rotation);
        leg.toe?.getWorldPosition(leg.tip).sub(leg.position);
        for(const {bone,rotation} of leg.joints)rotation.copy(bone.quaternion);
      }
      model.worldToLocal(hips.getWorldPosition(point));
      // A wider lateral stance needs a little more leg reach.
      // Shift the pelvis toward the planted foot, keeping the supporting
      // knee soft enough to turn without stretching or lifting the sole.
      point.x-=.024*step.transfer*Math.sin(step.phase);
      point.y-=.09*low+(.034*Math.abs(step.x)+.014*step.transfer)*(1-low);
      hips.position.copy(hips.parent!.worldToLocal(model.localToWorld(point)));
      for(const {side,foot,toe,position,rotation,joints,tip,plant} of legs){
        if(toe){
          if(steering>.001){
            const toeZ=model.worldToLocal(point.addVectors(position,tip)).z;
            const twist=placeTuriBoot(step,model.worldToLocal(position),toeZ,side==='left'?1:-1);
            model.localToWorld(position);
            if(twist){
              rotation.premultiply(pivot.setFromAxisAngle(up,twist));
              tip.applyQuaternion(pivot);
            }
          }
          tip.add(position);
          const height=tip.y-model.matrixWorld.elements[13];
          plant.place(contact,position,tip,height);
          if (contact && Math.abs(step.x)>.01) {
            // At the end of a shuffle, give the passing boot its own lane
            // even if the planted foot is still catching up to the root.
            model.worldToLocal(position);
            const sign=side==='left'?1:-1;
            position.x=sign*Math.max(.055,sign*position.x);
            model.localToWorld(position);
          }
          // A small idle blend can otherwise pull the toe under the street.
          position.y+=MathUtils.smoothstep(contact,0,.42)*Math.max(0,.028-height);
        }
        solveHumanoidLimb(model,bones,side,position,true);
        // Ease into the solver's knee plane even for a very small turn.
        if(!low && weight<.10){
          const fade=1-MathUtils.smoothstep(weight,0,.10);
          for(let i=0;i<2;i++)joints[i].bone.quaternion.slerp(joints[i].rotation,fade);
        }
        foot.quaternion.copy(foot.parent!.getWorldQuaternion(inverse).invert()).multiply(rotation);
      }
    }
  };
}
