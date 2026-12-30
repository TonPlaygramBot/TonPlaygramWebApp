import {expect,it} from 'vitest';
import * as T from 'three';
import {retailCapacity,RetailChanges,uploadRetailBatch} from './retailBatches';

it('reserves even disconnected heavy stores and all eligible trims without reserving empty primitives',()=>{
 const part=(shape:string)=>({shape,color:1,p:[0,0,0],s:[1,1,1]});
 const fronts=Array.from({length:150},(_,i)=>({
   parts:[part('box'),part(i<3?'glass':'cylinder'),{...part('box'),surface:0 as const}],
   trim:Array.from({length:i<5?5:2},()=>part('box'))
 }));
 const capacity=retailCapacity(fronts,fronts.slice(0,17),false);
 expect(capacity('box',7008)).toBe(96+12+10*5+4*2);
 expect(capacity('glass',6720)).toBe(6);
 expect(capacity('cylinder',6720)).toBe(108);
 expect(capacity('cone',6720)).toBe(1);
 expect(retailCapacity(fronts,[],true)('box',48)).toBe(48);
});

it('replaces pending uploads in component units for shrinking and empty batches',()=>{
 const mesh=new T.InstancedMesh(new T.BoxGeometry(),new T.MeshBasicMaterial(),128);
 const uv=new T.InstancedBufferAttribute(new Float32Array(4*128),4);
 mesh.setColorAt(0,new T.Color());
 for(const n of [96,3,0,24]){
  mesh.count=n;
  uploadRetailBatch(mesh,uv);
  expect(mesh.visible).toBe(n>0);
  for(const field of [mesh.instanceMatrix,mesh.instanceColor!,uv])
   expect(field.updateRanges).toEqual(n?[{start:0,count:field.itemSize*n}]:[]);
 }
 mesh.dispose();mesh.geometry.dispose();mesh.material.dispose();
});

it('keeps pending uploads intact and skips unchanged matrix, colour and atlas prefixes in Career',()=>{
 const changes=new RetailChanges();
 const mesh=new T.InstancedMesh(new T.BoxGeometry(),new T.MeshBasicMaterial(),128);
 const uv=new T.InstancedBufferAttribute(new Float32Array(4*128),4);
 mesh.setColorAt(0,new T.Color());
 mesh.count=96;
 const fields=[mesh.instanceMatrix,mesh.instanceColor!,uv];
 const versions=()=>fields.map(f=>f.version);
 const bytes=()=>fields.reduce((n,f)=>n+f.updateRanges.reduce((m,r)=>m+r.count*4,0),0);
 changes.commit(mesh,uv);
 const initial=versions();
 expect(bytes()).toBe(8832);
 changes.commit(mesh,uv);
 expect(versions()).toEqual(initial);
 expect(bytes()).toBe(8832);
 for(const f of fields)f.clearUpdateRanges();
 uv.setX(112,.5); // Unused capacity is deliberately ignored.
 changes.commit(mesh,uv);
 expect(bytes()).toBe(0);
 expect(versions()).toEqual(initial);
 uv.setW(95,.25);
 changes.commit(mesh,uv);
 expect(versions()).toEqual([initial[0],initial[1],initial[2]+1]);
 expect(bytes()).toBe(96*4*4);
 for(const n of [2,0,120]){
  mesh.count=n;
  changes.commit(mesh,uv);
  expect(mesh.visible).toBe(n>0);
  expect(bytes()).toBe(n*23*4);
 }
 mesh.dispose();mesh.geometry.dispose();mesh.material.dispose();
});
