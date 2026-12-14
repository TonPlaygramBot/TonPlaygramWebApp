import {expect,it} from 'vitest';
import * as T from 'three';
import {retailCapacity,uploadRetailBatch} from './retailBatches';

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
