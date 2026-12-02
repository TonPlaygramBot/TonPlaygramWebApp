import {Vector3, MathUtils} from 'three';
import {solveHumanoidLimb} from './humanoidRig.mjs';
import samples from './turiJumpSamples.mjs';

const clamp = value => MathUtils.clamp(value,0,1);
const smooth = t => clamp(t)**2*(3-2*clamp(t));
const stable = samples.land.frames.at(-1);

export function sampleJumpFoot(phase,progress,side,out) {
  const clip=samples[phase];
  if(!clip)return false;
  const frame=clamp(progress)*(clip.frames.length-1),n=Math.floor(frame),mix=frame-n;
  const a=clip.frames[n],b=clip.frames[Math.min(n+1,clip.frames.length-1)];
  const off=side==='left'?0:3;
  const axis=i=>MathUtils.lerp(a[off+i],b[off+i],mix)-stable[off+i];
  out.set(axis(0)*.55,axis(1)*.8,axis(2)*.62).clampLength(0,.4);
  return true;
}

/** Blend an authored landing onto the already sampled running gait.
 * At running speed a stationary source stance must not pin the feet to
 * avatar space while the simulation carries the avatar forwards. */
export function landingFootTarget(rest, gait, offset, speed, out) {
  const followGait=smooth(((Number.isFinite(speed)?speed:0)-.65)/2.15);
  return out.copy(rest).add(offset).lerp(gait,followGait).setY(
    Math.max(rest.y-.015,MathUtils.lerp(rest.y+offset.y,
      gait.y + MathUtils.clamp(offset.y*.16,-.045,.045),followGait))
  );
}

/** Takes the existing grounded state as truth, never writes to the simulation. */
export class JumpPresentationClock {
  constructor(){this.reset();}
  reset(){this.seenGround=false;this.air=0;this.land=Infinity;}
  update(grounded,vy,dt){
    if(grounded){
      this.seenGround=true;
      if(this.air>.065)this.land=0;
      this.air=0;this.land+=dt;
      if(this.land>=.25)return null;
      return {kind:'land',time:this.land/.25,weight:.9*(1-smooth(this.land/.25))};
    }
    if(!this.seenGround)return null;
    this.land=Infinity;this.air+=dt;
    if(this.air<.12&&vy>0) return {kind:'takeoff',time:.46+.54*this.air/.12,weight:smooth(this.air/.075)*.9};
    return {kind:'air',time:clamp(.28-vy*.07),weight:.9};
  }
}

export class TuriJumpPresentation {
  constructor(root,bones,restFeet){
    this.root=root;this.bones=bones;this.clock=new JumpPresentationClock();
    this.goals=new Map();this.blended=new Map();
    this.pos=new Vector3();this.offset=new Vector3();this.target=new Vector3();
    root.updateMatrixWorld(true);
    for(const [side,foot] of restFeet){this.goals.set(side,foot.clone());this.blended.set(side,new Vector3());}
  }
  update(enabled,grounded,vy,dt,groundSpeed=0){
    if(!enabled){this.clock.reset();for(const value of this.blended.values())value.set(0,0,0);return;}
    const motion=this.clock.update(grounded,vy,dt);
    if(!motion){for(const value of this.blended.values())value.set(0,0,0);return;}
    if(this.goals.size!==2)return;
    for(const [side,rest] of this.goals){
      const foot=this.bones.get(side+'foot');
      this.root.worldToLocal(foot.getWorldPosition(this.pos));
      if(!sampleJumpFoot(motion.kind,motion.time,side,this.offset))continue;
      const offset=this.blended.get(side).lerp(this.offset,1-Math.exp(-dt*15));
      if(motion.kind==='land') {
        landingFootTarget(rest,this.pos,offset,groundSpeed,this.target);
      } else {
        this.target.copy(rest).add(offset);
      }
      this.pos.lerp(this.target,motion.weight);
      solveHumanoidLimb(this.root,this.bones,side,this.root.localToWorld(this.pos),true);
    }
  }
}
