import {describe,expect,it} from 'vitest';
import * as T from 'three';
import {LanaBanks,LANA_TREES,seatBankTrees} from './LanaBanks';
import {LANA_PLANTS,LANA_VERGE,LANA_TRUNK_LEVELS} from './lanaBankData.mjs';

const [,x,z]=LANA_VERGE.find(([kind])=>kind==='lamp')!;
describe('Lana promenade and river planting',()=>{
 it('uses a bounded local pool, updates glass with the same night value and retires cleanly',()=>{
  const layer=new LanaBanks();
  layer.update(0,{x:9000,z:9000});
  expect(layer.group.children).toHaveLength(0);
  layer.update(1,{x,z});
  const meshes=layer.group.children as T.InstancedMesh<T.BufferGeometry,T.MeshStandardMaterial>[];
  expect(meshes.length).toBe(5);
  expect(meshes.every(m=>m.count<=m.instanceMatrix.count)).toBe(true);
  const glass=meshes.find(m=>m.name.endsWith('opal glass'))!;
  expect(glass.count).toBeGreaterThan(0);
  expect(glass.material.emissiveIntensity).toBe(0);
  layer.update(1.05,{x,z},false,1);
  expect(glass.material.emissiveIntensity).toBeCloseTo(3.6);
  const [u,v]=LANA_PLANTS[23];
  layer.update(2,{x:u,z:v},true);
  expect(meshes[3].count+meshes[4].count).toBeGreaterThan(0);
  expect(meshes[3].count+meshes[4].count).toBeLessThanOrEqual(46);
  expect(meshes[2]).toBe(glass);
  let freed=0;
  for(const m of meshes)m.geometry.addEventListener('dispose',()=>freed++);
  layer.update(3,{x:9000,z:9000});
  expect(layer.group.visible).toBe(false);
  layer.dispose();layer.dispose();layer.update(4,{x,z});
  expect(freed).toBe(5);
  expect(layer.group.children.length).toBe(0);
 });
 it('seats mapped trunks on the slope without moving a source point into concrete',()=>{
  const sample=LANA_TREES[0];
  const id='node/4642389784';
  const drop=LANA_TRUNK_LEVELS.find(([,level])=>level===null)![0];
  const applied=seatBankTrees([sample,{...sample,id},{...sample,id:drop}]);
  expect(applied).toHaveLength(2);
  expect(applied[0]).toBe(sample);
  expect(applied[1]).toMatchObject({id,x:sample.x,z:sample.z});
  expect(applied[1].baseOffset).toBeCloseTo(-.264);
 });
 it('excludes the race ribbon and keeps canopy sites stable',()=>{
  const layer=new LanaBanks(()=>true);
  layer.update(1,{x,z});
  expect(layer.group.visible).toBe(false);
  expect(layer.group.children.length).toBe(0);
  expect(new Set(LANA_TREES.map(t=>t.id)).size).toBe(LANA_VERGE.filter(([kind])=>kind==='tree').length);
  layer.dispose();
 });
});
