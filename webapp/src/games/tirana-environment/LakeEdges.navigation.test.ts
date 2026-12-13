import {expect,it} from 'vitest';
import * as T from 'three';
import {LakeEdges} from './LakeEdges';
import {PIERS} from './parkLakeSites.mjs';
import {pierGeometry,rushGeometry,stoneGeometry} from './lakeKits';

it('keeps the geometry in its allotted footprint and caps the number of triangles',()=>{
  for(const g of [rushGeometry(),stoneGeometry()]){
    const p=g.getAttribute('position');
    let limit=0;
    for(let i=0;i<p.count;i++)limit=Math.max(limit,Math.hypot(p.getX(i),p.getZ(i)));
    expect(limit*1.112+.15).toBeLessThan(1.2);
    expect(g.index!.count/3).toBeLessThan(500);
    g.dispose();
  }
  for(const site of PIERS){
    const geo=pierGeometry(site);
    expect(geo.index!.count/3).toBeLessThan(7000);
    expect(geo.boundingSphere!.radius).toBeLessThan(15);
    expect(geo.getAttribute('color').count).toBe(geo.getAttribute('position').count);
    geo.dispose();
  }
});

it('builds on approach, retains batches, responds to battery changes and disposes all buffers',()=>{
  const layer=new LakeEdges(true,.075),look={x:-316,z:2185};
  layer.update({x:0,z:0},0,false);
  expect(layer.group.children).toHaveLength(0);
  layer.update(look,1,false);
  const batch=layer.group.getObjectByName('Wetland rushes') as T.InstancedMesh;
  expect(batch.count).toBe(64);
  const version=batch.instanceMatrix.version;
  layer.update(look,3,false);
  expect(batch.instanceMatrix.version).toBe(version);
  layer.update(look,3,true);
  expect(batch.count).toBe(20);
  layer.update({x:-484,z:1854},3,false);
  expect(batch.visible).toBe(false);
  expect(layer.group.getObjectByName('Moli Henry Dunant')?.visible).toBe(true);
  layer.update({x:0,z:1680},4,false);
  expect(layer.group.children.filter(p=>p.visible)).toHaveLength(2);
  layer.update(look,4,false);
  expect(layer.group.children).toHaveLength(4);
  expect(batch.visible).toBe(true);
  let geometry=0,material=0,released=0;
  batch.addEventListener('dispose',()=>released++);
  for(const child of layer.group.children as T.Mesh[])child.geometry.addEventListener('dispose',()=>geometry++);
  for(const m of new Set(layer.group.children.map(c=>(c as T.Mesh).material as T.Material)))m.addEventListener('dispose',()=>material++);
  layer.dispose();
  expect([geometry,material,released,layer.group.children.length]).toEqual([4,2,1,0]);
});

it('filters track overlap without shifting a pier or adding it to the wrong lake',()=>{
  const blocked=new LakeEdges(true,.075,()=>true);
  blocked.update({x:46,z:1684},0,false);
  expect(blocked.group.userData).toEqual({eligible:0,decks:0});
  expect(blocked.group.children).toHaveLength(0);
  blocked.dispose();
  const small=new LakeEdges(false,.075);
  expect(small.group.userData).toEqual({eligible:402,decks:0});
  small.update({x:-314,z:2853},0,false);
  expect(small.group.children[0].name).toBe('Shore stones');
  small.dispose();
});
