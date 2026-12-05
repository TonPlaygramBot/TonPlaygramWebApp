import assert from 'node:assert/strict';
import {test} from 'vitest';
import {NEIGHBOURHOOD} from './data.mjs';
import {petroGorenjeUpperParts} from '../tirana-tabakeve/petroGorenjeUpperParts.mjs';
import * as T from 'three';
import {MappedBuildingCells} from './MappedBuildingCells';
import {buildingGround} from '../tirana-east/terrainCore.mjs';
test('actual near and far mapped mesh leaves the upper mass above the retained podium',()=>{
 const [part]=petroGorenjeUpperParts(NEIGHBOURHOOD.buildings);
 const wall=new T.MeshStandardMaterial(),glass=new T.MeshStandardMaterial();
 const cells=new MappedBuildingCells([part],wall,glass,false,false,true);
 const internals=cells as unknown as {
  buckets:{buildings:typeof part[]}[];districts:{buildings:{building:typeof part}[];root?:T.Group}[];
  buildDistrict(district:unknown):Iterable<void>;
 };
 const [near]=internals.buckets[0].buildings,[district]=internals.districts;
 assert.equal(near,district.buildings[0].building);
 const close=cells.build([near]);for(const _ of internals.buildDistrict(district)) { /* complete batches */ }
 const base=buildingGround(part);
 for(const obj of [close,district.root]){
  const actual:T.BufferGeometry[]=[];obj!.traverse(o=>{if(o instanceof T.Mesh&&o.material===wall)actual.push(o.geometry);});
  assert.equal(actual.length,1);
  actual[0].computeBoundingBox();const {min,max}=actual[0].boundingBox!;
  assert.ok(Math.abs(min.y-base-3.2)<1e-4);
  assert.ok(Math.abs(max.y-base-28.8)<1e-4);
 }
 close.traverse(o=>{if(o instanceof T.Mesh)o.geometry.dispose();});
 cells.dispose();wall.dispose();glass.dispose();
});
