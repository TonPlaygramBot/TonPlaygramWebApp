// @vitest-environment node
import { test } from 'vitest';
import assert from 'node:assert/strict';
import { Matrix4,PerspectiveCamera,Vector3,Group,type InstancedMesh, type MeshStandardMaterial } from 'three';
import { KartMotion, chassisImpactPose } from './KartMotion';
import { frameKartCockpit } from './KartCamera';
import { isolateKartWheelContacts } from './KartContactAnchors';
import { STEERING_WHEEL_ANGLE } from './driverPose.mjs';
import { RaceItemEffects } from './RaceItemEffects';
import { createBoostPadLayer } from './BoostPadLayer';
import { boostPads } from './arcadeRules.mjs';
import type { Racer,Track } from './simulation.mjs';

const racer=(overrides:Partial<Racer>={}):Racer=>({
  id:'visual-test', x:0,z:0,speed:8,steering:0,throttle:0,braking:false,slot:0,...overrides
} as Racer);

test('wheel rack, pedal and wheel compression visually settle together without altering control state',()=>{
  const r=racer({steering:1,braking:true,throttle:.7,suspension:{pitch:0,roll:0,height:0,wheels:[.09,0,-.03,0]}} as Partial<Racer>);
  const before=structuredClone(r);
  const motion=new KartMotion();
  motion.update(r,1/60);
  assert.ok(motion.steering>0 && motion.steering<.4);
  assert.ok(motion.brake>0 && motion.brake<.4 && motion.throttle>0 && motion.throttle<.4);
  assert.ok(motion.wheelTravel[0]>0 && motion.wheelTravel[0]<.09);
  for(let i=0;i<30;i++)motion.update(r,1/60);
  assert.ok(motion.steering>.99 && motion.brake>.99);
  assert.ok(Math.abs(motion.rightSteer)>Math.abs(motion.leftSteer));
  assert.ok(Math.abs(motion.wheelTravel[0]-.09)<.001);
  assert.deepEqual(r,before);
  motion.update(r,1/60,.28,true);
  assert.deepEqual(motion.wheelTravel,[0,0,0,0]);
});

const track={length:400,points:[{x:0,z:0},{x:0,z:100},{x:100,z:100},{x:100,z:0}]} as Track;
const mesh=(effects:RaceItemEffects,name:string)=>effects.group.getObjectByName(name) as InstancedMesh;
test('arcade FX follows observed positions, fades after removal, and respects reduced motion and disposal',()=>{
  const effects=new RaceItemEffects(),m=new Matrix4();
  const p={id:1,index:0,x:1,y:.5,z:0,vx:10,vz:0,life:1};
  const r=racer({itemRocket:p,hitFlash:.3});
  effects.update([r],r,track,0);
  const rocket=mesh(effects,'Arcade rocket shell'),trail=mesh(effects,'Arcade rocket trail'),flash=mesh(effects,'Race impact flash');
  assert.equal(rocket.count,1);
  assert.equal(trail.count,1);
  assert.equal(flash.count,1);
  rocket.getMatrixAt(0,m);
  assert.ok(new Vector3(0,1,0).transformDirection(m).distanceTo(new Vector3(1,0,0))<.0001);
  p.x=2;
  effects.update([r],r,track,.04);
  assert.equal(trail.count,2);
  trail.getMatrixAt(0,m);
  assert.ok(Math.abs(new Vector3().setFromMatrixPosition(m).x-.45)<.0001);
  const idle=racer({itemRocket:null});
  effects.update([idle],idle,track,.06);
  assert.equal(rocket.count,0);
  assert.equal(trail.count,2);
  effects.update([idle],idle,track,.30);
  assert.equal(trail.count,0);
  effects.update([r],r,track,.40,true);
  assert.equal(rocket.count,1);
  assert.equal(trail.count,0);
  assert.equal(flash.count,0);
  let disposed=0;
  trail.geometry.addEventListener('dispose',()=>disposed++);
  effects.dispose();
  assert.equal(disposed,1);
  assert.equal(effects.group.children.length,0);
});

test('cockpit composition retains both gloves and the road at mobile and wide aspect ratios',()=>{
  for(const [ratio,fov] of [[390/844,96],[360/800,96],[16/9,68]]){
    const camera=new PerspectiveCamera(fov,ratio,.025,100);
    camera.position.set(0,1.21,-.19);
    const wheel=new Vector3(0,.67,.17), aim=new Vector3();
    frameKartCockpit(camera.position,aim,wheel,0,fov);
    camera.lookAt(aim);camera.updateMatrixWorld(true);
    for(const p of [wheel,new Vector3(.13,.65,.17),new Vector3(-.13,.71,.17),new Vector3(0,.04,14)]){
      const screen=p.clone().project(camera);
      assert.ok(Math.abs(screen.x)<.96 && Math.abs(screen.y)<.94,`${ratio}: ${screen.toArray()}`);
    }
  }
});

test('boost markers remain at every gameplay pickup, with no blue surface slab',()=>{
  const group=createBoostPadLayer(track);
  const edges=group.getObjectByName('Warm boost edge markers') as InstancedMesh;
  const arrows=group.getObjectByName('Warm boost chevrons') as InstancedMesh;
  const pads=boostPads(track);
  assert.ok(pads.length>0);
  assert.equal(edges.count,pads.length*2);
  assert.equal(arrows.count,pads.length*6);
  for(const layer of [edges,arrows]){
    const material=layer.material as MeshStandardMaterial;
    assert.ok(material.color.r>material.color.b);
  }
  const matrix=new Matrix4(), scale=new Vector3();
  edges.getMatrixAt(0,matrix);
  scale.setFromMatrixScale(matrix);
  assert.ok(scale.x<.10);
  arrows.getMatrixAt(0,matrix);
  scale.setFromMatrixScale(matrix);
  assert.ok(scale.z<.2);
});

test('authored steering pivots stay planted when the chassis pitches and rolls',()=>{
  const kart=new Group(),body=new Group(),steer=new Group(),front=new Group(),rear=new Group();
  kart.add(body);body.position.set(0,.03,0);body.scale.setScalar(.75);
  body.add(steer,rear);steer.add(front);
  steer.position.set(.8,.24,.8);rear.position.set(.8,.24,-.8);
  const initial=front.getWorldPosition(new Vector3());
  isolateKartWheelContacts(kart,body,[front,rear],[steer]);
  body.rotation.x=.24;body.position.x=.13;
  assert.ok(front.getWorldPosition(new Vector3()).distanceTo(initial)<.00001);
  assert.equal(front.parent,steer);
  assert.ok(chassisImpactPose(.055)>.5 && chassisImpactPose(.19)<0);
  assert.equal(chassisImpactPose(.7),0);
  assert.ok(STEERING_WHEEL_ANGLE>.8);
});
test('aircraft-style impact starts only once per authoritative rocket contact',()=>{
  let started=0,reset=0,disposed=0;
  const effects=new RaceItemEffects(()=>({
    spawn(){started++;},update(){},reset(){reset++;},dispose(){disposed++;}
  }));
  const r=racer({hitFlash:.3,itemEvent:3,itemEventKind:'hit',itemHitImmunity:1.5});
  effects.update([r],r,track,0);
  effects.update([r],r,track,.02);
  assert.equal(started,1);
  const collision=racer({hitFlash:.3});
  effects.update([collision],collision,track,.03);
  assert.equal(started,1);
  effects.update([r],r,track,.04,true);
  assert.equal(reset,1);
  effects.dispose();
  assert.equal(disposed,1);
});
