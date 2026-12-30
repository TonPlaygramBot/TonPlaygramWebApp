// @vitest-environment node
import {expect,it,vi} from 'vitest';
import * as T from 'three';
import {prepareModelWheels} from './rollingWheels';

vi.mock('./shared/rollingWheelRigs.mjs',()=>{
 const rig={axis:[1,0,0],wheels:[{center:[0,1,0],radius:1},{center:[0,1,3],radius:1}]};
 return {default:{
  split:{...rig,meshes:{
   mixed:{triangles:4,runs:[[0,1,1],[1,1,-1],[2,1,1],[3,1,0]]},
   complete:{triangles:1,runs:[[0,1,0]]}
  }},
  large:{...rig,meshes:{mixed:{triangles:21847,runs:[[0,21846,0],[21846,1,-1]]}}}
 }};
});

function mesh(name:string,count:number){
 const g=new T.BufferGeometry();
 g.setAttribute('position',new T.Float32BufferAttribute(count*3,3));
 for(let i=0;i<count;i++)g.attributes.position.setXYZ(i,i,-i,0);
 return Object.assign(new T.Mesh(g),{name});
}
const geometry=(root:T.Group,name:string)=>(root.getObjectByName(name) as T.Mesh).geometry;

it('preserves run order, shared vertices and raw normalized interleaved components in each part',()=>{
 const root=new T.Group(),mixed=mesh('mixed',5),whole=mesh('complete',3);
 mixed.geometry.setIndex([4,2,1, 1,2,4, 4,3,2, 1,3,0]);
 const data=new T.InterleavedBuffer(new Uint8Array([
  99,0,255, 99,1,254, 99,2,253, 99,3,252, 99,4,251
 ]),3);
 mixed.geometry.setAttribute('uv',new T.InterleavedBufferAttribute(data,2,1,true));
 whole.geometry.setIndex([0,1,2]);
 const read=vi.spyOn(whole.geometry.index!,'getX');
 const disposed=vi.fn();
 mixed.geometry.addEventListener('dispose',disposed);
 root.add(mixed,whole);
 prepareModelWheels(root,'split');
 expect(disposed).toHaveBeenCalledOnce();
 expect(read).not.toHaveBeenCalled();
 expect(whole.parent?.name).toBe('Rolling-wheel-0');
 for(const [name,vertices,indices]of [
  ['mixed-wheel-1',[4,2,1,3],[0,1,2,0,3,1]],
  ['mixed-stationary',[1,2,4],[0,1,2]],
  ['mixed-wheel-0',[1,3,0],[0,1,2]]
 ] as const){
  const g=geometry(root,name);
  expect(g.index!.array).toEqual(new Uint16Array(indices));
  expect(g.attributes.position.array).toEqual(new Float32Array(vertices.flatMap(i=>[i,-i,0])));
  expect(g.attributes.uv.normalized).toBe(true);
  expect(g.attributes.uv.array).toEqual(new Uint8Array(vertices.flatMap(i=>[i,255-i])));
  expect(g.boundingBox!.max.x).toBe(Math.max(...vertices));
  expect(g.boundingSphere!.radius).toBeGreaterThan(0);
 }
});

it('preserves non-indexed source offsets even for repeated runs of a wheel',()=>{
 const root=new T.Group().add(mesh('mixed',12),mesh('complete',3));
 prepareModelWheels(root,'split');
 const part=geometry(root,'mixed-wheel-1');
 expect(part.index!.array).toEqual(new Uint16Array([0,1,2,3,4,5]));
 expect(Array.from(part.attributes.position.array).filter((_,i)=>i%3===0)).toEqual([0,1,2,6,7,8]);
});

it.each([65535,65536])('matches Three index width for %i unique local vertices',used=>{
 const mixed=mesh('mixed',65536),root=new T.Group().add(mixed);
 const indices=Uint32Array.from({length:21847*3},(_,i)=>i%used);
 mixed.geometry.setIndex(new T.BufferAttribute(indices,1));
 prepareModelWheels(root,'large');
 const part=geometry(root,'mixed-wheel-0');
 expect(part.index!.array).toBeInstanceOf(used===65535?Uint16Array:Uint32Array);
 expect(part.index!.getX(65535)).toBe(65535%used);
 expect(part.attributes.position.count).toBe(used);
});

it('leaves the whole model untouched on a later manifest mismatch',()=>{
 const mixed=mesh('mixed',12),whole=mesh('complete',6),root=new T.Group().add(mixed,whole);
 prepareModelWheels(root,'split');
 expect(root.userData.wheelRigWarning).toBe('Wheel geometry changed: complete');
 expect(root.children).toEqual([mixed,whole]);
});
