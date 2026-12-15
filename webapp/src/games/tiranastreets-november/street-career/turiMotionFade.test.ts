import {expect,test} from 'vitest';
import * as T from 'three';
import {TuriMotionFade} from './turiMotionFade';

test.each([1,2,3,9])('a reversed transition keeps the sampled pose and settles in 180 ms (%i steps per 90 ms)',steps=>{
  const root=new T.Group(),mixer=new T.AnimationMixer(root),fade=new TuriMotionFade();
  const actions=['Idle','Walk','Run'].map((name,x)=>mixer.clipAction(new T.AnimationClip(name,1,[
    new T.NumberKeyframeTrack('.position[x]',[0,1],[x,x])
  ])));
  const [idle,walk,run]=actions;
  let current:T.AnimationAction|undefined;
  function sample(next:T.AnimationAction,dt:number){
    current=fade.advance(actions,current,next,dt);
    mixer.update(dt);
  }
  const halfFade=(target:T.AnimationAction)=>{
    for(let i=0;i<steps;i++)sample(target,.09/steps);
  };
  sample(idle,0);
  halfFade(walk);
  expect(root.position.x).toBeCloseTo(.5,6);
  halfFade(run);
  expect(root.position.x).toBeCloseTo(1.25,6);
  const time=mixer.time;
  for(let i=0;i<20;i++)sample(idle,0);
  expect(current).toBe(run);
  expect(mixer.time).toBe(time);
  expect(root.position.x).toBeCloseTo(1.25,6);
  halfFade(walk);
  expect(root.position.x).toBeCloseTo(1.125,6);
  halfFade(walk);
  expect(root.position.x).toBeCloseTo(1,6);
  expect(actions.map(a=>a.isRunning())).toEqual([false,true,false]);
  expect(actions.map(a=>a.weight)).toEqual([1,1,1]);
});
