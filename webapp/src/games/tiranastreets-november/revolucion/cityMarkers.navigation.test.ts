import { test, expect } from 'vitest';
import { InstancedMesh, Matrix4, Vector3 } from 'three';
import { createCityMarkers } from './cityMarkers';
import { begin } from './campaign.mjs';
import { guideDistrict } from './cityTour.mjs';
import { preset } from './session.mjs';

test('one arrow batch continues round a corner, follows the street surface and hides on arrival',()=>{
  const t=begin(0,false,preset('free')).tour!;
  const {group, update}=createCityMarkers();
  const arrows=group.getObjectByName('District directions') as InstancedMesh;
  const p={x:0,z:0};
  t.y=0;
  t.nearby=-1;
  t.destination=1;
  t.waypoints=[{...p,y:0},{x:0,y:0,z:-3},{x:22,y:1,z:-3}];
  update(t,p,0,true);
  const matrix=new Matrix4();
  expect(arrows.count).toBe(9);
  arrows.getMatrixAt(0,matrix);
  expect(matrix.elements[14]).toBeCloseTo(-2.5);
  arrows.getMatrixAt(1,matrix);
  expect(matrix.elements[12]).toBeCloseTo(1.8);
  expect(matrix.elements[13]).toBeCloseTo(.1+1.8/22);
  expect(new Vector3(0,0,-1).transformDirection(matrix).x).toBeCloseTo(1);
  t.nearby=t.destination;
  update(t,p,1,true);
  expect(arrows.count).toBe(0);
  expect(arrows.visible).toBe(false);
});

test('a pin guides Turi out of the live battle without duplicating his shadow or arrival props',()=>{
  const state=begin(0,false,{...preset('free'),district:2});
  const {group,update}=createCityMarkers();
  expect(guideDistrict(state,1)).toBe(true);
  update(state.tour!,state.player,1,true);
  expect(group.children.filter(x=>x.visible).map(x=>x.name)).toEqual(['District directions']);
  expect(state.tour!.walking).toBe(false);
});
