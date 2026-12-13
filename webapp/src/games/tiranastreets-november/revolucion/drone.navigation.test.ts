// @vitest-environment node
import { expect, it } from 'vitest';
import { Group, Box3, InstancedMesh } from 'three';
import { createPressFlight } from './pressFlight';
import { createPress } from './newsroom.mjs';
import { createDrone, poseDrone } from './cast';
import { begin } from './campaign.mjs';
import { preset } from './session.mjs';
import { markStreet, moveDrone } from './streetStatus.mjs';

it('keeps the drone visible through contact, clears the street bin and settles on the skids',()=>{
  const s=begin(0,false,preset('free'));
  const body=createDrone(), air=s.duel.drone;
  const bin={id:1,x:3.6,z:air.z,warn:2,age:5,life:12,active:true};
  s.duel.obstacles.push(bin);
  air.x=bin.x;
  poseDrone(body,air,s.elapsed,false);
  expect(markStreet(s,{kind:'chalk',author:-1},{drone:true})).toBe(true);
  const blades=body.children.find(c=>c instanceof InstancedMesh) as InstancedMesh;
  expect(blades.count).toBe(4);
  const bounds=new Box3();
  const before={...air};
  poseDrone(body,air,s.elapsed,true);
  expect(air).toEqual(before);
  for (let i=0; i<80; i++) {
    s.elapsed+=1/60;
    moveDrone(s,1/60);
    poseDrone(body,air,s.elapsed,false);
    expect(body.visible).toBe(true);
    expect(body.position.y).toBe(air.y);
    bounds.setFromObject(body,true);
    expect(bounds.min.y).toBeGreaterThan(-.001);
    if (bounds.min.y<1.4) expect(bounds.max.x).toBeLessThan(bin.x-.725);
  }
  expect(bounds.min.y).toBeCloseTo(0,4);
  expect(air.flight).toBe('grounded');
  expect(blades.count).toBe(8);
  const parts=blades.instanceMatrix.array.slice();
  const rotation=body.quaternion.clone();
  poseDrone(body,air,s.elapsed+2,false);
  expect(body.quaternion.equals(rotation)).toBe(true);
  expect(blades.instanceMatrix.array).toEqual(parts);
  poseDrone(body,{...air,flight:'hover',active:true},0,true);
  expect(blades.count).toBe(4);
  body.visible=false;
  poseDrone(body,air,s.elapsed+2,false);
  expect(body.visible).toBe(false);
});

it('shares the field crew frame, with two stable aerial views across pause, motion settings and travel',()=>{
  const flight=createPressFlight(), press=createPress(), crew=new Group();
  const sample=(t:number, calm:boolean)=>{
    flight.update(press,crew,t,calm);
    flight.group.updateMatrixWorld(true);
    return flight.group.children.map(a=>a.matrixWorld.toArray());
  };
  const initial=sample(0,false);
  expect(initial).toHaveLength(2);
  expect(initial[0]).not.toEqual(initial[1]);
  expect(sample(0,false)).toEqual(initial);
  expect(sample(2,false)).not.toEqual(initial);
  expect(sample(9,true)).toEqual(sample(3,true));
  const before=sample(4,false);
  press.focus.x+=2;
  expect(sample(4,false)).not.toEqual(before);
  expect(sample(4,false)[0].slice(12,15)).toEqual(before[0].slice(12,15));
  crew.position.set(18,.4,-35);
  crew.rotation.y=1.2;
  const after=sample(4,false);
  expect(after[0].slice(12,15)).not.toEqual(before[0].slice(12,15));
  expect(after.flat().every(Number.isFinite)).toBe(true);
  for (const camera of flight.group.children) expect(camera.children.length).toBe(2);
});
