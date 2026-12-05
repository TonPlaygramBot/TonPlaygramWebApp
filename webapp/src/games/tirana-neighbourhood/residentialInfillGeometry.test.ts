import assert from 'node:assert/strict';
import {test} from 'vitest';
import * as T from 'three';
import {MappedBuildingCells} from './MappedBuildingCells';
import {buildingGround} from '../tirana-east/terrainCore.mjs';
import fixture from '../../../../test/fixtures/tirana-pasho-hysa-shell.json';

test('a corroborated infill shell reaches near and distant mesh geometry with the same footprint',()=>{
 const raw={...fixture,neighbourhood:true,tags:{building:'house'}},height=11.8;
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

 close.traverse(o=>{if(o instanceof T.Mesh)o.geometry.dispose();});
 cells.dispose();wall.dispose();glass.dispose();
});
