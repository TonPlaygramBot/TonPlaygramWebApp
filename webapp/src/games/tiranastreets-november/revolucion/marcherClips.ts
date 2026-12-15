import type { AnimationMixer, AnimationClip, AnimationAction } from 'three';

// Only allocate a run action for a borrowed skeleton that actually runs.
// The idle track can breathe on the clock, but both sets of feet must be
// sampled at the actor's current step, even on the first frame after LOD.
export function marcherClips(mixer: AnimationMixer, idle: AnimationClip, walk: AnimationClip, run?: AnimationClip) {
  const stand=mixer.clipAction(idle).play();
  const step=mixer.clipAction(walk).play();
  let fast: AnimationAction | undefined;
  return (time: number, weight: number, cycle?: number, sprint=0) => {
    const running=run && cycle!==undefined ? weight*sprint : 0;
    stand.setEffectiveWeight(1-weight);
    step.setEffectiveWeight(weight-running);
    if (run && running && !fast) fast=mixer.clipAction(run).play();
    fast?.setEffectiveWeight(running);
    if (cycle===undefined) {
      // Story, spectators and gallery poses keep their existing timeline.
      mixer.setTime(time);
      return;
    }
    stand.time=time%idle.duration;
    step.time=cycle*walk.duration;
    // Left foot in mid-stance at .20 in Walk and .58 in Run. Match their
    // support legs before crossfading, or the knees will move in opposition.
    if (fast && run) fast.time=((cycle+.38)%1)*run.duration;
    mixer.update(0);
  };
}
