// @vitest-environment node
import {it,expect} from 'vitest';
import * as T from 'three';
import {DriverDynamics,passingSide} from './driverPose.mjs';
import {KartMotion} from './KartMotion';
import {driverCamera} from './DriverCamera';
import {createLocalRaceHighlights,sampleLocalReplay} from './localRaceHighlights.mjs';
import type {Racer} from './simulation.mjs';

const racer=(extra:Partial<Racer>={}):Racer=>({
  id:'me',x:0,z:0,yaw:0,speed:25,yawRate:0,steering:0,acceleration:0,throttle:.8,slot:0,
  ...extra
} as Racer);
it('anticipates the corner, loads the torso more slowly and responds to braking without steering the kart',()=>{
  const left=Object.freeze(racer({steering:-1,yawRate:1.6,acceleration:-25,braking:true}));
  const solve=(fps:number)=>{
    const driver=new DriverDynamics();
    driver.sample(racer(),0);
    let pose=driver.sample(left,1/fps);
    expect(pose.headYaw).toBeGreaterThan(-pose.torsoRoll);
    for(let i=2;i<=fps;i++)pose=driver.sample(left,i/fps);
    return pose;
  };
  const settled=solve(30);
  expect(settled.torsoRoll).toBeLessThan(-.12);
  expect(settled.torsoPitch).toBeGreaterThan(.095);
  expect(settled.headYaw).toBeGreaterThan(.25);
  for(const fps of [60,120]){
    const pose=solve(fps);
    expect(pose.torsoRoll).toBeCloseTo(settled.torsoRoll,6);
    expect(pose.headYaw).toBeCloseTo(settled.headYaw,6);
    expect(pose.torsoPitch).toBeCloseTo(settled.torsoPitch,6);
  }
  const after=new DriverDynamics().sample(racer({acceleration:20}),1);
  expect(after.torsoPitch).toBeLessThan(0);
});
it('repeated snapshots do not retrigger a landing or impact and reduced motion keeps driving contacts',()=>{
  const d=new DriverDynamics();
  const hit=racer({impactId:7,impactNx:1,impactNz:0,impact:1,landingImpact:.95});
  d.sample(hit,0);
  const pose=d.sample(hit,.08);
  expect(pose.torsoRoll).toBeLessThan(-.02);
  expect(pose.headPitch).toBeGreaterThan(.03);
  expect(d.sample(hit,.08)).toEqual(pose);
  for(let i=1;i<30;i++)d.sample(hit,.08+i*.05);
  expect(d.sample(hit,1.58).torsoRoll).toBeCloseTo(0,4);
  const quiet=d.sample(racer({...hit,steering:1,braking:true}),1.60,true,undefined,1);
  expect(quiet.headYaw).toBe(0);expect(quiet.torsoPitch).toBe(0);
  expect(quiet.wheelAngle).toBeGreaterThan(.8);expect(quiet.legs.l.pedal).toBe(1);
  d.reset();
  expect(d.sample(racer(),0).torsoRoll).toBeCloseTo(0,5);
});
it('a passing kart draws one short glance on its own side, never through another road level',()=>{
  const self=racer({yaw:Math.PI/2});
  const other=racer({id:'ai',z:-2,yaw:Math.PI/2});
  expect(passingSide(self,[self,other])).toBe(1);
  expect(passingSide(self,[{...other,z:2}])).toBe(-1);
  for(const change of [{groundY:4},{disconnected:true},{retired:true},{x:6},{yaw:-Math.PI/2}]){
    expect(passingSide(self,[{...other,...change}])).toBe(0);
  }
  const driver=new DriverDynamics();
  let first=0;
  for(let i=0;i<120;i++){
    const pose=driver.sample(self,i/60,false,undefined,1);
    if(i===17)first=pose.headYaw;
    if(i>90)expect(Math.abs(pose.headYaw)).toBeLessThan(.001);
  }
  expect(first).toBeGreaterThan(.39);
});
it('portrait rear view frames the face and wheel, stays on the kart and turns with it',()=>{
  const camera=new T.PerspectiveCamera(),origin=new T.Vector3(180,4,-29);
  for(const aspect of [360/800,390/844,430/932,844/390]){
    for(const yaw of [0,1.7,-Math.PI]){
      camera.aspect=aspect;
      driverCamera(camera,new T.Vector3(),origin,yaw);
      camera.updateMatrixWorld();
      const relative=camera.position.clone().sub(origin).applyAxisAngle(new T.Vector3(0,1,0),-yaw);
      expect(relative.z).toBeLessThan(1);expect(relative.z).toBeGreaterThan(.85);
      for(const point of [[0,1.22,-.1],[.15,.55,.10],[-.15,.55,.10]]){
        const p=new T.Vector3(...point).applyAxisAngle(new T.Vector3(0,1,0),yaw).add(origin).project(camera);
        expect(Math.abs(p.x)).toBeLessThan(1);expect(Math.abs(p.y)).toBeLessThan(1);
      }
    }
  }
});
it('a final-pass replay interpolates recorded steering, acceleration and slip across the yaw seam',()=>{
  const highlights=createLocalRaceHighlights();
  const grid=(t:number)=>[
    racer({speed:12,z:12*t+(t<4?-1:1),progress:t/10+(t<4?-.002:.002),
      steering:t/5,velocityYaw:t<2.5?3.13:-3.13,throttle:t/5,acceleration:2*t,braking:t>=4.5,
      ai:false,finished:t===5,finishTime:t===5?5:0}),
    racer({id:'other',x:2,z:12*t,progress:t/10,ai:true})
  ];
  for(let i=0;i<50;i++)highlights.sample(i/10,grid(i/10),'me');
  const clip=highlights.finish(5,grid(5),'me',{mode:'circuit'})!.replay!;
  expect(clip.frames.length).toBeLessThanOrEqual(65);
  const pose=sampleLocalReplay(clip,2.45)!.racers[0];
  expect(pose.steering).toBeCloseTo(.49,5);
  expect(pose.acceleration).toBeCloseTo(4.9,5);
  expect(Math.abs(pose.velocityYaw!)).toBeGreaterThan(3.12);
  expect(pose.braking).toBe(false);
  expect(sampleLocalReplay(clip,4.9)!.racers[0].braking).toBe(true);
});

it('tracks the axle climbing the crest and braces for descent without changing the racer',()=>{
  const motion = new KartMotion();
  const hump = Object.freeze(racer({suspension:{height:0,velocity:1,pitch:0,pitchVelocity:0,
    roll:0,rollVelocity:0,grip:1,wheels:[.27,.27,.07,.07]}}));
  motion.update(hump,1/60);
  expect(motion.wheelTravel[0]).toBeGreaterThan(.25);
  expect(motion.pitch).toBeLessThan(-.04);
  expect(motion.height).toBeGreaterThan(.11);
  expect(hump.suspension!.height).toBe(0);
  const pose=(jumpVelocity:number,calm=false)=>new DriverDynamics().sample(
    racer({airborne:true,jumpVelocity}),0,calm,motion);
  expect(pose(-5).torsoPitch - pose(5).torsoPitch).toBeGreaterThan(.12);
  expect(pose(-5,true).torsoPitch).toBe(0);
});


it('loads Turi into the harness under real braking, then releases the shoulders smoothly with wheel contact fixed',()=>{
 const run=(fps:number)=>{
  const driver=new DriverDynamics();
  driver.sample(racer(),0);
  let hard=driver.sample(racer(),0),coast=hard,settled=hard;
  for(let i=1;i<=Math.round(.9*fps);i++){
   const t=i/fps;
   if(t<=.3)hard=driver.sample(racer({speed:20,braking:true,acceleration:-25}),t);
   else {
    settled=driver.sample(racer({speed:15}),t);
    if(t<=.4)coast=settled;
   }
  }
  return {hard,coast,settled};
 };
 const {hard,coast,settled}=run(60);
 expect(hard.torsoPitch).toBeGreaterThan(.12);
 expect(coast.torsoPitch).toBeGreaterThan(.02);
 expect(settled.torsoPitch).toBeCloseTo(0,2);
 expect(hard.arms.l.hand).toEqual(settled.arms.l.hand);
 expect(hard.legs.l.pedal).toBe(1);
 for(const fps of [30,120])expect(run(fps).hard.torsoPitch).toBeCloseTo(hard.torsoPitch,5);
 const atRest=new DriverDynamics().sample(racer({speed:0,braking:true,acceleration:0}),0);
 expect(atRest.torsoPitch).toBe(0);
 const reduced=new DriverDynamics().sample(racer({speed:20,braking:true,acceleration:-25}),0,true);
 expect(reduced.torsoPitch).toBe(0);
 expect(reduced.legs.l.pedal).toBe(1);
});

it('loads both shoulders in a slide or over a crest and softens the release at any frame rate', () => {
  const slide=Object.freeze(racer({steering:.85,yawRate:1.5,drifting:true,velocityYaw:-.43}));
  const crest=racer({suspension:{velocity:1.8} as Racer['suspension']});
  for (const fps of [30,60,120]) {
    const d=new DriverDynamics();
    d.sample(racer(),0);
    for (let i=1;i<=fps/5;i++) d.sample(slide,i/fps);
    const pose=d.sample(slide,.2);
    expect(pose.shoulderBrace).toBeCloseTo(.6615,2);
    expect(d.sample(slide,.2)).toEqual(pose);
    expect(d.sample(crest,.3).shoulderBrace).toBeGreaterThan(.78);
    expect(d.sample(racer(),.4).shoulderBrace).toBeCloseTo(.32,2);
    expect(d.sample(crest,.5,true).shoulderBrace).toBe(0);
    expect(d.sample(racer(),0).shoulderBrace).toBe(0);
  }
});
