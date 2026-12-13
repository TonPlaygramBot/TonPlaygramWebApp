// @vitest-environment node
import { expect, it } from 'vitest';
import { Box3 } from 'three';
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
  const rotation=body.quaternion.clone();
  poseDrone(body,air,s.elapsed+2,false);
  expect(body.quaternion.equals(rotation)).toBe(true);
  body.visible=false;
  poseDrone(body,air,s.elapsed+2,false);
  expect(body.visible).toBe(false);
});
