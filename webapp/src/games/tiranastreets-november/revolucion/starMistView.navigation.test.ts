// @vitest-environment node
import { expect, it } from 'vitest';
import * as THREE from 'three';
import { begin } from './campaign.mjs';
import { preset } from './session.mjs';
import { capsuleRestY, mistRadius, sampleLight } from './mistLight.mjs';
import { createStarMist } from './starMistView';

function flight() {
  const state=begin(0,false,preset('free'));
  const root=new THREE.Group(), draw=createStarMist(root);
  const light=state.duel.light;
  Object.assign(light,{phase:'arrive',age:.84,fromX:-3,fromY:2,fromZ:-7,toX:2,toZ:-12});
  sampleLight(light,light.age,light);
  draw(state,false,false);
  function find(name:string) {
    return root.getObjectByName('Mist capsule · '+name) as THREE.Mesh;
  }
  return {root,state,light,find,paint:(reduced=false)=>draw(state,reduced,false)};
}

it('shows the destination at ground level while the collectible and its wake travel above it',()=>{
  const {state,light,find,paint}=flight();
  const body=find('shell'), shadow=find('contact'), halo=find('radius'), wake=find('wake');
  expect(body.geometry.getAttribute('color').count).toBeGreaterThan(100);
  expect(shadow.parent).toBe(body.parent);
  expect((halo.geometry as THREE.RingGeometry).parameters.outerRadius).toBe(mistRadius);
  const positions=wake.geometry.getAttribute('position') as THREE.BufferAttribute;
  for (const age of [.84,1.1,1.35]) {
    light.age=age;
    sampleLight(light,age,light);
    const before=structuredClone(light);
    paint();
    expect(light).toEqual(before);
    expect(halo.visible && wake.visible).toBe(true);
    const centre=halo.getWorldPosition(new THREE.Vector3());
    expect(centre.distanceTo(new THREE.Vector3(light.toX,.04,light.toZ))).toBeLessThan(1e-6);
    expect(wake.geometry.drawRange.count).toBe(16*6);
    expect(wake.geometry.getAttribute('position')).toBe(positions);
    expect(positions.array.every(Number.isFinite)).toBe(true);
    const end=new THREE.Vector3();
    sampleLight(light,age-16*.033,end);
    end.sub(wake.parent!.position);
    expect(new THREE.Vector3().fromBufferAttribute(positions,32).distanceTo(end)).toBeLessThan(1e-5);
  }
  state.session!.camera.pitch=1;
  paint(true);
  expect(body.rotation.x).toBeCloseTo(0);
  expect(wake.visible || find('pulse').visible).toBe(false);
  expect(halo.visible).toBe(true);
  expect(wake.geometry.drawRange.count).toBe(0);
});

it('emits paired eddies and one landing wave, keeping the ring and still mist for reduced motion',()=>{
  const {state,light,find,paint}=flight();
  Object.assign(light,{phase:'cloud',x:light.toX,y:capsuleRestY,z:light.toZ,age:.12});
  state.session!.camera.yaw=0;
  const cloud=find('billows') as THREE.InstancedMesh;
  const pulse=find('pulse'), timer=find('time');
  paint();
  expect(pulse.visible && timer.visible).toBe(true);
  expect(cloud.count).toBe(16);
  const first=pulse.scale.x;
  const matrices=cloud.instanceMatrix.array;
  const paused=matrices.slice();
  paint();
  expect(matrices).toEqual(paused);
  for (let i=0;i<cloud.count;i+=2) {
    expect(matrices[16*i+12]).toBeLessThan(0);
    expect(matrices[16*(i+1)+12]).toBeGreaterThan(0);
  }
  light.age=.48;
  paint();
  expect(pulse.scale.x).toBeGreaterThan(first);
  expect(matrices).not.toEqual(paused);
  light.age=1;
  paint();
  expect(pulse.visible).toBe(false);
  paint(true);
  const still=matrices.slice(), remaining=timer.geometry.drawRange.count;
  expect(cloud.count).toBe(8);
  state.elapsed+=2;
  light.age+=2;
  paint(true);
  expect(cloud.instanceMatrix.array).toBe(matrices);
  expect(matrices).toEqual(still);
  expect(timer.geometry.drawRange.count).toBeLessThan(remaining);
  light.phase='held';
  paint();
  expect(cloud.count).toBe(0);
  expect(timer.visible || find('radius').visible || find('contact').visible).toBe(false);
});

it('settles on the road at a fixed time with a stationary contact patch and no run-on motion',()=>{
  const {state,light,find,paint}=flight();
  const body=find('shell'), shadow=find('contact');
  Object.assign(light,{phase:'cloud',x:light.toX,y:capsuleRestY,z:light.toZ,age:0});
  paint();
  const contact=shadow.getWorldPosition(new THREE.Vector3());
  expect(shadow.visible).toBe(true);
  expect(contact.y).toBeCloseTo(.028);
  const home=body.getWorldPosition(new THREE.Vector3());
  expect(home.y).toBeCloseTo(capsuleRestY);
  light.age=.155;
  paint();
  const peak=body.position.y;
  expect(peak).toBeGreaterThan(.1);
  const rotation=body.rotation.toArray();
  state.elapsed+=3;
  paint();
  expect(body.position.y).toBe(peak);
  expect(body.rotation.toArray()).toEqual(rotation);
  expect(shadow.getWorldPosition(new THREE.Vector3())).toEqual(contact);
  light.age=.40;
  paint();
  expect(body.position.y).toBeGreaterThan(0);
  expect(body.position.y).toBeLessThan(peak);
  paint(true);
  expect(body.getWorldPosition(new THREE.Vector3())).toEqual(home);
  expect(body.rotation.z).toBe(0);
  light.age=.51;
  paint();
  expect(body.getWorldPosition(new THREE.Vector3())).toEqual(home);
  light.phase='held';
  state.session!.camera.pitch=1;
  paint(true);
  expect(body.rotation.x).toBeCloseTo(.8);
  expect(body.scale.x).toBeLessThan(.5);
  expect(shadow.visible).toBe(false);
  expect(find('droplets').visible).toBe(false);
});

it('shares a weathered shell across every pickup and keeps the two bands visually distinct',()=>{
  const {root,find,light,paint}=flight();
  const body=find('shell') as THREE.Mesh<THREE.LatheGeometry,THREE.MeshStandardMaterial>;
  const bonuses=root.getObjectsByProperty('name','Sprint capsule') as typeof body[];
  expect(bonuses).toHaveLength(3);
  expect(body.geometry.type).toBe('LatheGeometry');
  expect(body.material.metalness).toBeGreaterThan(0);
  expect(body.material.map).toBe(body.material.roughnessMap);
  expect(body.material.emissiveMap).toBeInstanceOf(THREE.DataTexture);
  for (const bonus of bonuses) {
    expect(bonus.geometry).toBe(body.geometry);
    expect(bonus.material.map).toBe(body.material.map);
    expect(bonus.material.emissiveMap).toBe(body.material.emissiveMap);
    expect(bonus.material.emissive.getHex()).not.toBe(body.material.emissive.getHex());
  }
  const active=body.material.emissive.getHex();
  Object.assign(light,{phase:'signal',source:'fnsh'});
  paint();
  expect(body.material.emissive.getHex()).not.toBe(active);
  expect(root.getObjectsByProperty('name','Sprint capsule')).toEqual(bonuses);
});
