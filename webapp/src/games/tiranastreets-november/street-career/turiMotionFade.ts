import {MathUtils,type AnimationAction} from 'three';
import {stridePhase} from './groundMotion.mjs';

const fadeSeconds=.18;

// Three's fadeOut starts at full weight, even halfway through another
// fade. Advance the existing mixture towards one target in real seconds.
export class TuriMotionFade {
  private remaining=0;

  advance(actions:readonly AnimationAction[],previous:AnimationAction|undefined,next:AnimationAction,dt:number){
    if(!previous){
      // Fade in from the rig's bind pose on the first frame as well.
      // A full-weight start snaps Hija's left wrist straight into Idle.
      this.remaining=fadeSeconds;
      previous=next.reset().setEffectiveWeight(0).play();
    }
    if(!(dt>0))return previous;
    if(next!==previous){
      // On a reversal the incoming action may still be contributing.
      // Keep its live sample. Only seed a newly started stride.
      if(!next.isScheduled()||!next.enabled||next.getEffectiveWeight()===0){
        const phase=previous.getClip().name!=='Idle'&&next.getClip().name!=='Idle'
          ?stridePhase(previous.time,previous.getClip().duration):0;
        next.reset().setEffectiveWeight(0).play();
        next.time=phase*next.getClip().duration;
      }
      this.remaining=fadeSeconds;
    }
    if(!this.remaining)return next;
    if(this.remaining-dt<=1e-9){
      this.finish(actions,next);
      return next;
    }
    // Ease the transfer back to standing. Starting a stride keeps its
    // calibrated linear takeoff so the leading shoe clears the ground.
    // Use only this frame's fraction of the remaining curve on reversal.
    const stopping=next.getClip().name==='Idle';
    const before=this.remaining;
    this.remaining-=dt;
    const step=stopping
      ? 1-MathUtils.smoothstep(this.remaining,0,fadeSeconds)/MathUtils.smoothstep(before,0,fadeSeconds)
      : dt/before;
    for(const action of actions){
      if(!action.enabled||!action.isScheduled())continue;
      const weight=action.getEffectiveWeight();
      action.setEffectiveWeight(weight+(Number(action===next)-weight)*step);
    }
    return next;
  }

  finish(actions:readonly AnimationAction[],target?:AnimationAction){
    if(!this.remaining)return;
    this.remaining=0;
    for(const action of actions){
      if(!action.enabled||!action.isScheduled())continue;
      // Match Three's completed fadeOut. Disabled clips contribute zero
      // and retain the default base weight when reset by another pose.
      action.enabled=action===target;
      action.setEffectiveWeight(1);
    }
  }
}
