// @vitest-environment node
import {expect,it} from 'vitest';
import {Frustum, Group, PerspectiveCamera, Quaternion, Vector3} from 'three';
import {RoadContacts} from './RoadContacts';
import {StaticCityView} from './StaticCityView';
import {ROAD_LEVEL} from '../../tirana-neighbourhood/sidewalkLevels';

function vehicle(z:number) {
  const group=new Group();
  group.position.z=z;
  const wheels=[-1,1].flatMap(x=>[-1,1].map(side=>{
    const pivot=new Group();
    pivot.position.set(x*.8,.35,side*1.4);
    group.add(pivot);
    return {pivot,rest:new Quaternion(),axis:new Vector3(1,0,0),angle:0,radius:.35};
  }));
  return {group,wheels};
}

it('anchors four independent tyre patches to live hubs and fades a lifted wheel on the road',()=>{
  const camera=new PerspectiveCamera(66,390/844,.15,2000);
  const frustum=new StaticCityView().select(camera);
  const batch=new RoadContacts(), g=batch.mesh.geometry;
  const car=vehicle(-10);
  car.group.rotation.y=.45;
  const point=car.wheels[0].pivot.getWorldPosition(new Vector3());
  const draw=(shadows=false)=>{
    batch.consider(car,camera.position,frustum);
    batch.flush(shadows);
    return g.attributes.color.getW(0);
  };
  const base=draw();
  expect(g.drawRange.count).toBe(30);
  const pos=g.attributes.position;
  const first=new Vector3().fromBufferAttribute(pos,0);
  const last=new Vector3().fromBufferAttribute(pos,2);
  const centre=first.lerp(last,.5);
  expect(centre.x).toBeCloseTo(point.x,5);
  expect(centre.z).toBeCloseTo(point.z,5);
  expect(centre.y).toBeCloseTo(ROAD_LEVEL+.004,5);
  expect(draw(true)).toBeLessThan(base);
  car.wheels[0].pivot.position.y+=.2;
  expect(draw()).toBeLessThan(base);
  expect(g.attributes.color.getW(4)).toBe(base);
  car.wheels[0].pivot.position.y+=.2;
  draw();
  expect(g.drawRange.count).toBe(24);
  car.group.position.y=1;
  draw();
  expect(batch.mesh.visible).toBe(false);
  expect(g.drawRange.count).toBe(0);
});

it('selects only visible nearby road cars and resets the one batch between views',()=>{
  const batch=new RoadContacts(), camera=new PerspectiveCamera(66,360/800,.15,2000);
  const frustum=new StaticCityView().select(camera);
  expect(frustum).toBeInstanceOf(Frustum);
  const hidden=vehicle(-12);
  hidden.group.visible=false;
  const bike=vehicle(-8);
  bike.wheels.length=2;
  for(const car of [hidden,bike,vehicle(15),vehicle(-40)])batch.consider(car,camera.position,frustum);
  batch.flush(false);
  expect(batch.mesh.visible).toBe(false);
  for(let i=32;i>=11;i--)batch.consider(vehicle(-i),camera.position,frustum);
  batch.flush(false);
  const g=batch.mesh.geometry;
  expect(g.drawRange.count).toBe(8*30);
  for(let i=0;i<160;i++)expect(g.attributes.position.getZ(i)).toBeGreaterThan(-21);
  batch.flush(false);
  expect(batch.mesh.visible).toBe(false);
  expect(g.drawRange.count).toBe(0);
  batch.consider(vehicle(-30),camera.position,frustum);
  batch.flush(false);
  expect(g.attributes.color.getW(0)).toBeGreaterThan(0);
  expect(g.attributes.color.getW(0)).toBeLessThan(.2);
  expect(g.attributes.position).toMatchObject({updateRanges:[{start:0,count:60}]});
});

it('uses the boulevard surface for NPCs and releases cached support off-road',()=>{
  const contacts=new RoadContacts(), root=new Group();
  // Recorded starting positions on Dëshmorët e Kombit and the pedestrian square.
  expect(contacts.roadHeight(root,95.55,516.6,22,true)).toBeCloseTo(.08);
  expect(contacts.roadHeight(root,95.55,516.6,22,false)).toBe(.03);
  expect(contacts.roadHeight(root,95.55,516.6,40,true)).toBeCloseTo(.055);
  expect(contacts.roadHeight(root,95.55,516.6,46,true)).toBeUndefined();
  expect(contacts.roadHeight(root,0,0,4,true)).toBeUndefined();
  expect(contacts.roadHeight(root,104.28,587.82,15,true)).toBeCloseTo(.08);
});
