// @vitest-environment node
import {expect, it} from 'vitest';
import {readFileSync} from 'node:fs';
import {Texture,Vector3} from 'three';
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js';
import {MeshoptDecoder} from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import {humanoidPalmPoint} from '../tiranastreets-november/street-career/humanoidHands.mjs';
import {selectedPlayerUrl} from '../tiranastreets-november/playerCatalog.mjs';
import {prepareVehicleAsset} from './vehicleAssetAdapter';
import {KartMotion} from './KartMotion';
import {RACE_ITEM_RULES} from './raceItems.mjs';
import {DriverDynamics, STEERING_WHEEL_ANGLE} from './driverPose.mjs';
import {TuriKartDriver} from './TuriKartDriver';
import {TyreSmoke} from './tyreSmoke';
import type {Racer} from './simulation.mjs';

const duration=RACE_ITEM_RULES.tumbleDuration;
function impact(age:number,yaw=Math.PI/2):Racer{
  return {
    id:'turi',slot:0,x:0,z:0,speed:17,yaw:0,velocityYaw:0,yawRate:0,throttle:.5,steering:0,
    braking:false,airborne:false,rollTime:0,groundY:0,hitFlash:0,acceleration:0,
    itemImpact:{id:4,yaw,x:0,y:.65,z:0,at:2},
    itemHitImmunity:Math.max(0,RACE_ITEM_RULES.hitImmunity-age),
  } as Racer;
}

it('holds the sampled roll side through steering, unloads all axles and lands once at every frame rate',()=>{
  for(const fps of [30,60,120]){
    const left=new KartMotion(),right=new KartMotion();
    for(let n=0;n<=fps/2;n++){
      const a=impact(n/fps),b=impact(n/fps,-Math.PI/2);
      if(n>0){a.yaw=Math.PI;b.yaw=-Math.PI;}
      left.update(Object.freeze(a),1/fps);
      right.update(Object.freeze(b),1/fps);
      expect(left.tumble).toBeCloseTo(-right.tumble,5);
      expect(left.lift).toBeCloseTo(right.lift,5);
    }
    expect(left.tumble).toBeLessThan(-Math.PI);
    expect(Math.max(...left.wheelTravel)).toBeLessThan(-.04);
    expect(left.rollBrace).toBe(1);
    for(const motion of [left,right]){
      const landed=impact(duration+.05);
      motion.update(landed,1/fps);
      expect(motion.lift).toBe(0);
      expect(motion.height).toBeLessThan(-.03);
      expect(Math.max(...motion.wheelTravel.map(Math.abs))).toBeLessThanOrEqual(.012);
      const atRest=motion.height;
      motion.update(landed,0);
      expect(motion.height).toBe(atRest);
      motion.update(impact(duration+.19),1/fps);
      expect(motion.height).toBeGreaterThan(0);
      motion.update(impact(duration+.54),1/fps);
      expect(motion.rollBrace).toBe(0);
      expect(motion.rollSettle).toBe(0);
    }
  }
});

it('leaves authored collision rolls intact and reduced motion disables new posture and suspension cues',()=>{
  const motion=new KartMotion(),driver=new DriverDynamics();
  const r=Object.assign(impact(.4),{rollTime:.95,rollAngle:.8,lift:1.24,steering:1});
  motion.update(r,.05);
  expect(motion.tumble).toBe(.8);
  expect(motion.lift).toBe(1.24);
  expect(driver.sample(r,1,false,motion,1).torsoPitch).toBeGreaterThan(.12);
  motion.update(r,.05,.28,true);
  expect([motion.tumble,motion.rollBrace,motion.rollSettle,motion.lift]).toEqual([0,0,0,0]);
  const pose=driver.sample(r,1.05,true,motion,1);
  expect(pose.torsoPitch).toBe(0);
  expect(pose.wheelAngle).toBeGreaterThan(.5);
});

it('prevents tyre effects during inversion and produces one dry touchdown cue',()=>{
  const smoke=new TyreSmoke();
  const visible=()=>Array.from(smoke.mesh.geometry.attributes.opacity.array).filter(a=>a>0).length;
  for(let i=0;i<15;i++)smoke.update(1/60,[{...impact(.25+i/60),drifting:true}],()=>1);
  expect(visible()).toBe(0);
  smoke.update(1/60,[impact(duration+.02)]);
  expect(visible()).toBe(4);
  smoke.update(1/60,[impact(duration+.02)]);
  expect(visible()).toBe(4);
  smoke.clear();
  smoke.update(1/60,[impact(duration+.06)]);
  expect(visible()).toBe(0);
  smoke.dispose();
});

it('keeps the actual Turi pelvis and both palms anchored through a full Apex roll and recovery',async()=>{
  const loader=new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  loader.register(()=>({name:'EXT_texture_webp',loadTexture:async()=>new Texture()}));
  const load=async (path:string)=>{
    const data=readFileSync(new URL('../../../public'+path,import.meta.url));
    return (await loader.parseAsync(data.buffer.slice(data.byteOffset,data.byteOffset+data.byteLength),'')).scene;
  };
  const kart=prepareVehicleAsset(await load('/assets/kart-royale/karts/apex.glb'),'apex');
  const body=kart.getObjectByName('body')!,wheel=kart.getObjectByName('steering_wheel')!;
  const actor=new TuriKartDriver(await load(selectedPlayerUrl()),'#fff');
  actor.mount(body,wheel);
  const grip=(side:'left'|'right')=>wheel.worldToLocal(humanoidPalmPoint(actor.bones,side));
  const bone=(name:string)=>body.worldToLocal(actor.bones.get(name)!.getWorldPosition(new Vector3()));
  const left=grip('left'),right=grip('right'),hips=bone('hips'),head=bone('head');
  const motion=new KartMotion();
  for(let n=0;n<=45;n++){
    const time=n/30,r=impact(time);
    r.steering=Math.sin(time*9);
    motion.update(r,1/30);
    kart.position.y=motion.lift;
    kart.rotation.set(motion.deckPitch,r.yaw,motion.tumble);
    body.rotation.set(motion.pitch,0,motion.roll);
    wheel.rotation.z=motion.steering*STEERING_WHEEL_ANGLE;
    actor.update(r,time,false,false,motion,n===8?1:0);
    expect(grip('left').distanceTo(left)).toBeLessThan(.001);
    expect(grip('right').distanceTo(right)).toBeLessThan(.001);
    expect(bone('hips').distanceTo(hips)).toBeLessThan(.0001);
    if(n===15)expect(bone('head').z-head.z).toBeGreaterThan(.035);
  }
  expect(Math.abs(bone('head').z-head.z)).toBeLessThan(.01);
  actor.dispose();
},30000);
