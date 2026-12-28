// @vitest-environment node
import {expect, test} from 'vitest';
import {PerspectiveCamera, Vector3} from 'three';
import {RaceChase} from './RaceChase';
import {KartMotion} from './KartMotion';
import {DriverDynamics} from './driverPose.mjs';
import type {Racer,Track} from './simulation.mjs';

const racer=(overrides:Partial<Racer>={})=>Object.freeze({
  x:0,z:0,yaw:0,index:0,velocityYaw:0,speed:30,slot:0,steering:0,
  yawRate:0,throttle:1,braking:false,acceleration:0,...overrides
} as Racer);
function turn(sign:number,closing=false){
  const points=[{x:0,z:-60},{x:0,z:9},{x:sign*50,z:9},{x:sign*50,z:-60}];
  if(closing)points.push(points.shift()!);
  return {width:8,points} as Track;
}
function view(r:Racer,track?:Track,reduced=false){
  const rig=new RaceChase(), eye=new Vector3(), target=new Vector3(), kart=new Vector3(r.x,0,r.z);
  rig.pose(eye,target,kart,r.yaw,r,1/60,0,reduced,true,track);
  return {eye,target,fov:rig.fovExtra};
}

test.each([-1,1])('spots bend %i before input, across the start line and from either lane',sign=>{
  for(const closing of [true,false]){
    const track=turn(sign,closing);
    const r=racer({index:closing?3:0});
    const v=view(r,track);
    expect(v.target.x*sign).toBeGreaterThan(1);
    expect(v.eye.x*sign).toBeLessThan(-.35);
    expect(v.eye.y).toBeGreaterThan(view(r).eye.y+.4);
    expect(v.fov).toBeGreaterThan(2);
    const other=view(racer({...r,x:2}),track);
    expect(other.target.x-v.target.x).toBeCloseTo(2);
    expect(other.eye.x-v.eye.x).toBeCloseTo(2);
    for(const patch of [{x:12},{velocityYaw:Math.PI},{speed:0},{reversing:true},{index:82},{wallContact:true}]){
      const idle=racer({...r,...patch});
      expect(view(idle,track)).toEqual(view(idle));
    }
    expect(view(r,track,true)).toEqual(view(r,undefined,true));
  }
});

test.each([360/800,390/844])('holds portrait kart scale through acceleration and turbo at aspect %f',aspect=>{
  const kart=new Vector3(),target=new Vector3(),wheel=new Vector3();
  for(const fps of [30,60,120]){
    const rig=new RaceChase(),camera=new PerspectiveCamera(60,aspect,.15,700);
    let rest=0,min=1,max=0;
    for(let i=0;i<=2*fps;i++){
      const t=i/fps, speed=Math.min(45,t*45),boost=Math.min(1,Math.max(0,t-1)*4);
      const r=racer({speed,acceleration:t>0&&t<1?32:0});
      rig.pose(camera.position,target,kart,0,r,1/fps,boost,false,true);
      camera.fov=60+rig.fovExtra;
      camera.updateProjectionMatrix();
      camera.lookAt(target);
      camera.updateMatrixWorld();
      const width=Math.abs(wheel.set(.79,0,-1).project(camera).x);
      if(!i)rest=width;
      min=Math.min(min,width);
      max=Math.max(max,width);
    }
    expect(camera.fov).toBeGreaterThan(63);
    expect(camera.fov).toBeLessThanOrEqual(64.25);
    expect(camera.position.y).toBeLessThan(2.4);
    expect(min).toBeGreaterThan(rest*.95);
    expect(max).toBeLessThan(rest*1.05);
  }
});

test.each([-1,1])('looks between nose and travel during slide %i and cuts cleanly on reset',sign=>{
  const drift=racer({drifting:true,velocityYaw:sign*.55});
  const {eye,target}=view(drift);
  const boom=Math.atan2(-eye.x,-eye.z)*sign;
  const look=Math.atan2(target.x,target.z)*sign;
  expect(boom).toBeGreaterThan(0);
  expect(look).toBeGreaterThan(boom);
  expect(look).toBeLessThan(.55);
  const rig=new RaceChase(),kart=new Vector3();
  rig.pose(eye,target,kart,0,racer({...drift,yawRate:sign}),1/30,1,false,true);
  rig.reset();
  expect([rig.fovExtra,rig.bank]).toEqual([0,0]);
  rig.pose(eye,target,kart,0,racer(),0,0,false,true);
  const fresh=view(racer());
  expect(eye).toEqual(fresh.eye);
  expect(target).toEqual(fresh.target);
  expect(rig.fovExtra).toBe(fresh.fov);
});

test('portrait at maximum slide, boost and braking keeps all four wheels inside the frame',()=>{
  const pose=new Vector3(), target=new Vector3(), projected=new Vector3();
  for(const fps of [30,60,120]){
    const rig=new RaceChase(),camera=new PerspectiveCamera(60,360/800,.15,700);
    for(let i=0;i<=fps;i++){
      const left=i<fps*.5;
      const r=racer({speed:45,velocityYaw:left?-.55:.55,yawRate:left?1.6:-1.6,
        acceleration:left?30:-30,drifting:true});
      rig.pose(camera.position,target,pose,0,r,1/fps,1,false,true,turn(left?1:-1));
      camera.lookAt(target);
      camera.rotateZ(rig.bank);
      camera.updateMatrixWorld();
      for(const x of [-.79,.79])for(const z of [-1,1]){
        projected.set(x,0,z).project(camera);
        expect(Math.abs(projected.x)).toBeLessThan(.9);
        expect(projected.y).toBeGreaterThan(-.64);
      }
    }
  }
});

test.each([30,60,120])('lens and chassis compress once on landing, freeze on pause and settle at %i Hz',fps=>{
  const rig=new RaceChase(),motion=new KartMotion();
  const kart=new Vector3(), eye=new Vector3(), target=new Vector3();
  const suspension={height:0,velocity:0,pitch:0,pitchVelocity:0,roll:0,rollVelocity:0,
    wheels:[0,0,0,0],grip:1};
  const ground=racer({suspension}), jump=racer({airborne:true,jumpHeight:2,suspension});
  const hit=racer({landingImpact:.95,suspension});
  function draw(r:Racer,dt=1/fps){
    kart.y=r.jumpHeight??0;
    rig.pose(eye,target,kart,0,r,dt,0,false,true);
    motion.update(r,dt);
  }
  draw(ground);
  const rest=eye.y;
  for(let i=0;i<fps;i++)draw(jump);
  expect(eye.y-rest).toBeGreaterThan(.8);
  expect(eye.y-rest).toBeLessThan(1.1);
  for(let i=0;i<fps/15;i++)draw(hit);
  const under=eye.clone();
  const compressed=motion.height;
  expect(compressed).toBeLessThan(-.04);
  draw(hit,0);
  expect(eye).toEqual(under);
  expect(motion.height).toBe(compressed);
  for(let i=0;i<fps*2;i++)draw(hit);
  expect(eye.y).toBeCloseTo(rest,5);
  expect(motion.height).toBe(0);
  rig.reset();
  draw(hit);
  expect(eye.y).toBeCloseTo(rest,5);
});

test('Turi tucks into a draft, lifts on exit and keeps looking through a countersteer with hands on the rim',()=>{
  const d=new DriverDynamics();
  const start=d.sample(racer(),0);
  const draft=d.sample(racer({slipstream:1.5}),.3);
  const boost=d.sample(racer({boosting:true}),.6);
  const out=d.sample(racer({braking:true}),.9);
  expect(draft.torsoPitch-start.torsoPitch).toBeGreaterThan(.04);
  expect(boost.torsoPitch).toBeGreaterThan(draft.torsoPitch);
  expect(boost.headPitch).toBeLessThan(start.headPitch);
  expect(out.torsoPitch).toBeLessThan(draft.torsoPitch);
  expect(boost.arms.l.hand).toEqual(start.arms.l.hand);
  expect(d.sample(racer({boosting:true}),1,true).torsoPitch).toBe(0);
  for(const sign of [-1,1]){
    const slide=racer({yawRate:sign*1.2,steering:sign,velocityYaw:-sign*.4,drifting:true});
    const pose=new DriverDynamics().sample(slide,0);
    expect(pose.headYaw*sign).toBeGreaterThan(.2);
    expect(pose.wheelAngle*sign).toBeGreaterThan(.8);
  }
});

test('the chase camera closes up in the wake and widens on draft release',()=>{
  const rig=new RaceChase(),eye=new Vector3(),target=new Vector3(),kart=new Vector3();
  const sample=(slipstream:number,boost:number,reduced=false)=>{
    const driver=racer({speed:36,slipstream});
    for(let i=0;i<60;i++)rig.pose(eye,target,kart,0,driver,1/60,boost,reduced,true);
    return {distance:eye.distanceTo(kart),angle:rig.fovExtra};
  };
  const cruise=sample(0,0),tow=sample(1.4,0),release=sample(0,1);
  expect(tow.distance).toBeLessThan(cruise.distance);
  expect(tow.angle).toBeLessThan(cruise.angle);
  expect(release.distance).toBeGreaterThan(cruise.distance);
  expect(release.angle).toBeGreaterThan(cruise.angle);
  expect(sample(1.4,0,true)).toEqual(sample(0,1,true));
});
