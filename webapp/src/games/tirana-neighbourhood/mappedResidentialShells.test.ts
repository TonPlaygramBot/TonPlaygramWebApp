import assert from 'node:assert/strict';
import {test} from 'vitest';
import * as T from 'three';
import {MappedBuildingCells} from './MappedBuildingCells';
import {NEIGHBOURHOOD} from './data.mjs';
import {buildingGround} from '../tirana-east/terrainCore.mjs';
import {petroMarketRow} from '../tirana-tabakeve/petroMarketRow.mjs';
import {WORLD as streets} from '../tiranastreets/shared/world.mjs';
import {WORLD as november} from '../tiranastreets-november/shared/world.mjs';
import {WORLD as racing} from '../kartroyale/racingWorld.mjs';

test('actual mapped near and distant shell geometry agrees with shared world',()=>{
 for(const [id,height] of [['651919189',22.4],['415633438',16]] as const){
  const raw=NEIGHBOURHOOD.buildings.find(b=>b.id===id)!;
  const wall=new T.MeshStandardMaterial(),glass=new T.MeshStandardMaterial();
  const cells=new MappedBuildingCells([raw],wall,glass,false,false,true);
  const internals=cells as unknown as {
   buckets:{buildings:typeof raw[]}[];
   districts:{buildings:{building:typeof raw}[];root?:T.Group}[];
   buildDistrict(district:unknown):Iterable<void>;
  };
  const [district]=internals.districts;
  const [near]=internals.buckets[0].buildings;
  const [far]=district.buildings;
  assert.equal(internals.buckets.flatMap(b=>b.buildings).length,1);
  assert.equal(district.buildings.length,1);
  assert.equal(raw.h,3.2);
  assert.strictEqual(near,far.building);
  assert.strictEqual(near.p,raw.p);
  assert.equal(near.h,height);
  const close=cells.build([near]);
  const checkTop=(obj:T.Object3D)=>{
   const walls:T.Mesh[]=[];
   obj.traverse(n=>{if(n instanceof T.Mesh&&n.material===wall)walls.push(n);});
   assert.equal(walls.length,1);
   walls[0].geometry.computeBoundingBox();
   assert.ok(Math.abs(walls[0].geometry.boundingBox!.max.y-buildingGround(raw)-height)<0.0001);
  };
  checkTop(close);
  for(const _ of internals.buildDistrict(district)) { /* complete shell batches */ }
  checkTop(district.root!);
  for(const world of [streets,november,racing]){
   const copies=world.buildings.filter(b=>b.id===id);
   assert.equal(copies.length,1);
   assert.equal(copies[0].h,height);
   assert.deepEqual(copies[0].p,raw.p);
   assert.deepEqual(copies[0].tags,raw.tags);
  }
  close.traverse(o=>{if(o instanceof T.Mesh)o.geometry.dispose();});
  cells.dispose();wall.dispose();glass.dispose();
 }
});

test('all six market bays keep their original positions, display heights and setbacks',()=>{
 for(const world of [streets,november,racing]){
  const restored=petroMarketRow(world);
  const before={...world,buildings:world.buildings.map(b=>b.id==='651919189'?{...b,h:3.2}:b)};
  assert.equal(restored.length,6);
  assert.deepEqual(restored,petroMarketRow(before));
 }
});
