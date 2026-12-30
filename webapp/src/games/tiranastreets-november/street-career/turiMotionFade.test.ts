import {expect,test} from 'vitest';
import * as T from 'three';
import {TuriMotionFade} from './turiMotionFade';

test('a 90 Hz stop eases out of the stride and into idle without changing the fade duration',()=>{
  const mixer=new T.AnimationMixer(new T.Group()),fade=new TuriMotionFade();
  const actions=['Walk','Idle'].map(name=>mixer.clipAction(new T.AnimationClip(name,1,[])));
  const [walk,idle]=actions;
  let current=fade.advance(actions,undefined,walk,.18);
  const weights=[];
  for(let i=0;i<17;i++){
    current=fade.advance(actions,current,idle,1/90);
    mixer.update(1/90);
    weights.push(idle.getEffectiveWeight());
    expect(idle.getEffectiveWeight()+walk.getEffectiveWeight()).toBeCloseTo(1,6);
  }
  expect(weights[0]).toBeLessThan(.015);
  expect(weights[15]).toBeGreaterThan(.999);
  expect(weights[15]).toBeLessThan(1);
  expect(weights[16]).toBe(1);
  expect(walk.isRunning()).toBe(false);
});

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
