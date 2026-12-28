// @vitest-environment node
import { expect, test } from 'vitest';
import { readFileSync } from 'node:fs';
import * as T from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { RaceChase } from './RaceChase';
import { KartMotion, kartWheelRate } from './KartMotion';
import { KartGround, fittedAxles } from './KartGround';
import { prepareVehicleAsset } from './vehicleAssetAdapter';
import { placeGarageCamera } from './KartStage';
import { combustionKart, KartExhaust } from './KartExhaust';
import type { Racer } from './simulation.mjs';

const racer=(patch:Partial<Racer>={}):Racer=>({
  id:'apex-player',kartId:'apex',speed:36,steering:0,yaw:0,velocityYaw:0,yawRate:0,
  acceleration:0,groundY:0,slot:0,throttle:1,input:{boost:false},...patch
} as Racer);

test.each(['apex-lod','oopi'])('fitted %s front wheels share one rear-axle turn centre in both directions',async file=>{
  const bytes=readFileSync(new URL('../../../public/assets/kart-royale/karts/'+file+'.glb',import.meta.url));
  const {scene}=await new GLTFLoader().parseAsync(Uint8Array.from(bytes).buffer,'');
  prepareVehicleAsset(scene,file.split('-')[0]);
  const wheels=['rr','fl','rl','fr'].map(id=>scene.getObjectByName('wheel_'+id)!);
  const axles=fittedAxles(wheels);
  const base=axles[0].z-axles[2].z;
  expect(base).toBeGreaterThan(1);
  const radius=scene.userData.wheelRadius;
  for(const steering of [-1,-.35,.35,1]){
    const motion=new KartMotion();
    const state=Object.freeze(racer({steering,speed:8}));
    for(let i=0;i<60;i++)motion.update(state,1/60,radius,false,axles);
    const left=axles[0].x+base/Math.tan(motion.leftSteer);
    const right=axles[1].x+base/Math.tan(motion.rightSteer);
    expect(left).toBeCloseTo(right,8);
    expect(Math.sign(left)).toBe(-Math.sign(steering));
    expect(Math.max(Math.abs(motion.leftSteer),Math.abs(motion.rightSteer))).toBeLessThan(.76);
    // At steady no-slip yaw, each contact travels its own arc about that centre.
    const yawRate=Math.sign(left);
    const turning=racer({yawRate,speed:Math.hypot(left,axles[2].z),
      velocityYaw:Math.atan2(-yawRate*axles[2].z,Math.abs(left))});
    axles.forEach((centre,i)=>{
      const angle=i===0?motion.leftSteer:i===1?motion.rightSteer:0;
      const distance=Math.hypot(left-centre.x,axles[2].z-centre.z);
      expect(kartWheelRate(turning,i,angle,radius,centre)*radius).toBeCloseTo(distance,8);
    });
  }
});

test('wheel phase follows the integrated coast through an airborne brake at 30, 60 and 120 Hz',()=>{
  const radius=.175,rate=20/radius;
  const moving=Object.freeze(racer({speed:20}));
  const airborne=Object.freeze(racer({airborne:true,braking:true,speed:0}));
  const expected=(rate+rate*(1-Math.exp(-5*.5))/5)%(2*Math.PI);
  for(const hz of [30,60,120]){
    const motion=new KartMotion();
    for(let i=0;i<hz;i++)motion.update(moving,1/hz,radius);
    for(let i=0;i<hz/2;i++)motion.update(airborne,1/hz,radius);
    for(const angle of motion.wheelAngles)expect(angle).toBeCloseTo(expected,8);
  }
});

test('tyres stop with the chassis and reverse without rolling forward first',()=>{
  const motion=new KartMotion();
  motion.update(racer({speed:12}),1/60,.2);
  motion.update(racer({speed:-3}),1/60,.2);
  expect(motion.wheelSpin).toBeCloseTo(.75,8);
  const before=[...motion.wheelAngles];
  motion.update(racer({speed:0,braking:true}),1/30,.2);
  expect(motion.wheelAngles).toEqual(before);
});

test('the chase boom stays near a moving kart, including a hairpin across ±π',()=>{
  for(const fps of [30,60,120]){
    const chase=new RaceChase();
    const kart=new T.Vector3(),target=new T.Vector3();
    const camera=new T.PerspectiveCamera(60,360/800,.15,700);
    const r=racer({speed:42,yawRate:1.15,drifting:true});
    for(let i=0;i<fps*4;i++){
      r.yaw=2.1+r.yawRate*i/fps;
      r.velocityYaw=r.yaw-.42;
      kart.x+=Math.sin(r.velocityYaw)*r.speed/fps;
      kart.z+=Math.cos(r.velocityYaw)*r.speed/fps;
      const yaw=Math.atan2(Math.sin(r.yaw),Math.cos(r.yaw));
      chase.pose(camera.position,target,kart,yaw,r,1/fps,.6,false,true);
      camera.lookAt(target);
      camera.rotateZ(chase.bank);
      camera.updateMatrixWorld();
      const projected=new T.Vector3(0,.63,0).add(kart).project(camera);
      expect(Math.abs(projected.x)).toBeLessThan(.32);
      expect(projected.y).toBeGreaterThan(-.55);
      expect(camera.position.distanceTo(kart)).toBeLessThan(9.5);
      expect(Math.abs(chase.bank)).toBeLessThan(.02);
    }
  }
});

test('chase can reset in place and disables all boost and bank cues for reduced motion',()=>{
  const chase=new RaceChase(), eye=new T.Vector3(),target=new T.Vector3(),p=new T.Vector3();
  const r=racer({velocityYaw:-.52,yawRate:1.25,acceleration:32});
  chase.pose(eye,target,p,0,r,1/60,1,false,true);
  expect(chase.fovExtra).toBeGreaterThan(0);
  expect(chase.bank).toBeGreaterThan(0);
  chase.reset();
  p.set(20,1,100);
  chase.pose(eye,target,p,Math.PI/2,r,0,1,true,true);
  expect(eye.z).toBeCloseTo(p.z);
  expect(target.z).toBeCloseTo(p.z);
  expect(target.x).toBeGreaterThan(p.x);
  expect(chase.fovExtra).toBe(0);
  expect(chase.bank).toBe(0);
});

test('whole-kart lift and pitch leave the axle springs free to unload, compress and settle',()=>{
  const motion=new KartMotion();
  const airborne=Object.freeze(racer({airborne:true,jumpPitch:-.19,hop:0}));
  for(let i=0;i<16;i++)motion.update(airborne,1/60);
  expect(motion.deckPitch).toBe(-.19);
  expect(Math.max(...motion.wheelTravel)).toBeLessThan(-.04);
  const landing=racer({landingImpact:.9,suspension:{height:0,velocity:0,pitch:0,pitchVelocity:0,
    roll:0,rollVelocity:0,wheels:[0,0,0,0],grip:1}});
  motion.update(landing,1/30);
  expect(motion.height).toBeLessThan(-.03);
  expect(motion.wheelTravel).toEqual([0,0,0,0]);
  const y=motion.height;
  motion.update(landing,0);
  expect(motion.height).toBe(y);
  for(let i=0;i<5;i++)motion.update(landing,1/30);
  expect(motion.height).toBeGreaterThan(0);
  for(let i=0;i<18;i++)motion.update(landing,1/30);
  expect(motion.height).toBe(0);
  const inverted=racer({rollAngle:Math.PI,lift:1.42});
  motion.update(inverted,1/60);
  expect(motion.tumble).toBe(Math.PI);
  expect(motion.lift).toBe(1.42);
  motion.update(inverted,1/60,.28,true);
  expect([motion.lift,motion.deckPitch,motion.tumble,motion.height]).toEqual([0,0,0,0]);
});

test('rear traces diverge in a turn, stop in flight, break across resets and stay in the fixed pool',()=>{
  const road=new KartGround(),motion=new KartMotion(),visual=new T.Group();
  const axles=fittedAxles([]), r=racer({drifting:true,velocityYaw:.3});
  visual.position.y=.13;
  function draw(low=false){
    road.begin();
    road.add(r,visual,axles,motion,true,low);
    road.end();
  }
  draw();
  expect(road.rubber.count).toBe(0);
  expect(road.shade.count).toBe(5);
  visual.position.z+=.7;
  visual.rotation.y=.31;
  draw();
  expect(road.rubber.count).toBe(2);
  const a=new T.Matrix4(),b=new T.Matrix4();
  road.rubber.getMatrixAt(0,a);road.rubber.getMatrixAt(1,b);
  const length=(m:T.Matrix4)=>new T.Vector3().setFromMatrixScale(m).z;
  expect(length(a)).toBeLessThan(length(b));
  r.airborne=true;
  draw();
  expect(road.shade.count).toBe(1);
  r.airborne=false;
  visual.position.z+=1;draw(true);
  expect(road.shade.count).toBe(1);
  visual.position.z+=123;draw();
  expect(road.rubber.count).toBe(2);
  for(let i=0;i<400;i++){visual.position.z+=.8;draw();}
  expect(road.rubber.count).toBe(512);
  expect(road.shade.material.map?.userData.ephemeral).toBe(true);
});

test('electric bodies have no combustion pipe and mobile performance mode skips the puff pool',()=>{
  expect(combustionKart('apex')).toBe(true);
  for(const id of ['photon','vortex','aegis','ion-02','forge-06'])expect(combustionKart(id)).toBe(false);
  const exhaust=new KartExhaust();
  exhaust.update(racer(),.1,.1,false,true);
  expect(exhaust.root.children.filter(o=>o.visible)).toHaveLength(2);
});

test('showroom crops neither the face nor the bumpers at representative canvas sizes',()=>{
  for(const [width,height] of [[360,242],[390,250],[430,250],[625,660]]){
    const camera=new T.PerspectiveCamera(45,width/height,.15,700);
    placeGarageCamera(camera,new T.Vector3());
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    const yAxis=new T.Vector3(0,1,0);
    for(const angle of [-.62,-.35,-.08]){
      for(const [x,y,z] of [[0,1.46,-.2],[.78,0,.62],[-.78,0,.62],[.7,0,-.65],[-.7,0,-.65],[0,.12,.99],[0,.12,-.99]]){
        const screen=new T.Vector3(x,y,z).applyAxisAngle(yAxis,angle).project(camera);
        expect(Math.abs(screen.x)).toBeLessThan(.94);
        expect(screen.y).toBeGreaterThan(-.95);
        expect(screen.y).toBeLessThan(.79);
      }
    }
  }
});

test('arcade contact rolls the whole kart once with road clearance and no camera dependency',()=>{
  const motion=new KartMotion();
  const r=racer({itemHitImmunity:1.5-.46});
  motion.update(r,.016);
  expect(motion.tumble).toBeCloseTo(Math.PI);
  expect(motion.lift).toBeGreaterThan(1.42);
  motion.update(r,.033,.28,true);
  expect([motion.lift,motion.tumble]).toEqual([0,0]);
  motion.update(r,.033,.28,false);
  expect(motion.tumble).toBeCloseTo(Math.PI);
  r.itemHitImmunity=.25;
  motion.update(r,.016);
  expect([motion.lift,motion.tumble]).toEqual([0,0]);
});
