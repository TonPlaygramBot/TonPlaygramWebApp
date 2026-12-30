import {expect, test} from 'vitest';
import {fixedStepBudget} from '../shared/frameBudget.mjs';
import {createBody, stepMotor, MOTOR} from './playerCore.mjs';
import {FootPresentation} from './FootPresentation';

function walker() {
  return {player:{x:0,z:0,health:100,speed:0},body:createBody()} as Parameters<FootPresentation['begin']>[0];
}

function run(hz:number, smooth:boolean) {
  const sim=walker(), view=new FootPresentation(), state={mode:'solo',elapsed:0};
  const world={move(p:{x:number;z:number},dx:number,dz:number){p.x+=dx;p.z+=dz;return true;},clearance(){return true;},surface(){return 0;}};
  const intent={yaw:0,pitch:0,x:1,y:0,fast:false};
  const distances:number[]=[];
  let pending=0, last=0;
  for(let i=0;i<hz*3;i++){
    const budget=fixedStepBudget(pending,1/hz);
    pending=budget.remainder;
    const fast=smooth && view.pace(1/hz);
    for(let j=0;j<budget.steps;j++){
      if(fast && j===budget.steps-1) view.begin(sim,'eyes',budget.step);
      state.elapsed+=budget.step;
      stepMotor(state,sim.player,sim.body,intent,budget.step,world,()=>{},()=>{});
    }
    const frame=view.sample(sim,'eyes',pending);
    const x=frame?.x??sim.player.x;
    if(frame){
      expect(x).toBeLessThanOrEqual(sim.player.x);
      expect(frame.gait).toBeCloseTo(2.6*x,7);
    }
    if(i>=hz)distances.push(x-last);
    last=x;
  }
  return {sim,distances};
}
test.each([30,60,90,120])('constant-speed walk advances on each frame at %i Hz without changing the player',hz=>{
  const direct=run(hz,false), rendered=run(hz,true);
  expect(rendered.sim).toEqual(direct.sim);
  if(hz>60) expect(direct.distances.filter(dx=>dx===0)).toHaveLength(2*(hz-60));
  for(const distance of rendered.distances) expect(distance).toBeCloseTo(MOTOR.run/hz,8);
});
test('only interpolate actual travel, discard the segment on a pause, wall, discontinuity or special action',()=>{
  for(const reason of ['pause','wall','warp','camera','jump','car','aim','arrest','interaction','step','replacement']){
    let sim=walker();
    const view=new FootPresentation();
    view.begin(sim,'eyes',1/60);
    sim.player.x=.03;
    sim.body.travelX=1.8;
    expect(view.sample(sim,'eyes',1/120)?.x).toBeCloseTo(.015);
    switch(reason){
      case 'pause':view.reset();break;
      case 'wall':sim.player.x=0;sim.body.travelX=0;break;
      case 'warp':sim.player.z=.06;break;
      case 'jump':sim.body.grounded=false;break;
      case 'car':sim.player.carId='taxi';break;
      case 'aim':sim.body.aim=true;break;
      case 'arrest':sim.player.arrest={phase:'escort',at:0,started:0,officerId:'a',reason:'test'};break;
      case 'interaction':sim.body.interaction='boarding';break;
      case 'step':sim.body.y+=.23;break;
      case 'replacement':sim={...sim,player:{...sim.player}};break;
    }
    expect(view.sample(sim,reason==='camera'?'wide':'eyes',.01),reason).toBeUndefined();
    expect(view.sample(sim,'eyes',.01)).toBeUndefined();
  }
});

test('recognises sustained fast callbacks without switching for a single late or early frame',()=>{
  const view=new FootPresentation();
  for(const dt of [1/60,.013,1/60,.017]) expect(view.pace(dt)).toBe(false);
  for(let n=0;n<4;n++)view.pace(1/90);
  expect(view.pace(2/90)).toBe(true);
  expect(view.pace(1/90)).toBe(true);
  for(let n=0;n<4;n++)view.pace(1/60);
  expect(view.pace(.014)).toBe(false);
  for(let n=0;n<4;n++)view.pace(1/90);
  expect(view.pace(.12)).toBe(false);
  expect(view.pace(1/90)).toBe(false);
});
