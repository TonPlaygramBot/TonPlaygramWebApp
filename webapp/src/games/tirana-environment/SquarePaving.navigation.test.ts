// @vitest-environment node
import * as T from 'three';
import {expect,it,vi} from 'vitest';
import {squareStonePalette} from './SquarePaving';
import {GroundDetailLayer} from './GroundDetailLayer';
vi.mock('./riverGeometry',()=>({CHANNEL_RINGS:[]}));
vi.mock('./parkAprons',()=>({overParkApron:()=>false}));
vi.mock('./MappedCourts',()=>({
  MappedCourts:class {group=new T.Group();dispose(){}},
  overCourt:()=>false
}));
vi.mock('./SquarePaving',async importOriginal=>{
 const original=await importOriginal<typeof import('./SquarePaving')>();
 return {...original,squarePavingTexture:()=>new T.Texture()};
});

it('bakes a north-south colour gradation without touching the plaza shape or tiling',()=>{
 const geometry=new T.PlaneGeometry(60,120,1,2).rotateX(-Math.PI/2);
 const snap=()=>({
  positions:Array.from(geometry.getAttribute('position').array),
  uv:Array.from(geometry.getAttribute('uv').array),
  normals:Array.from(geometry.getAttribute('normal').array),
  indices:Array.from(geometry.index!.array)
 });
 const before=snap();
 squareStonePalette(geometry);
 expect(snap()).toEqual(before);
 const rgb=geometry.getAttribute('color'),pos=geometry.getAttribute('position');
 expect(rgb.count).toEqual(pos.count);
 for(let i=0;i<pos.count;i++){
  const z=pos.getZ(i);
  expect(rgb.getX(i)).toBeCloseTo(.84+(1.04-.84)*(z+60)/120,5);
  expect(rgb.getZ(i)).toBeCloseTo(.99+(.90-.99)*(z+60)/120,5);
 }
 geometry.dispose();
});

it('changes only the opted-in mapped square and leaves the base-paving bypass unchanged',()=>{
 const world={landmarks:[{id:'square',x:0,z:0}],areas:[[[-35,-70],[38,-70],[39,58],[-50,61]],[[75,-70],[91,-70],[99,-44],[75,-48]]],parks:[],roads:[]};
 const layers=[new GroundDetailLayer(world),new GroundDetailLayer(world,{squareStoneFinish:true}),new GroundDetailLayer(world,{useBasePaving:true,squareStoneFinish:true})];
 const paving=(layer:GroundDetailLayer)=>layer.group.children.filter(c=>c instanceof T.Mesh) as T.Mesh<T.BufferGeometry,T.MeshStandardMaterial>[];
 try{
  const [prior,next,base]=layers.map(paving);
  expect(prior).toHaveLength(1);expect(next).toHaveLength(1);expect(base).toHaveLength(0);
  expect(prior[0].material.vertexColors).toBe(false);
  expect(next[0].material.vertexColors).toBe(true);
  expect(next[0].geometry.getAttribute('position').array).toEqual(prior[0].geometry.getAttribute('position').array);
  expect(next[0].geometry.getAttribute('uv').array).toEqual(prior[0].geometry.getAttribute('uv').array);
  expect(next[0].geometry.index!.array).toEqual(prior[0].geometry.index!.array);
  expect(next[0].material.roughness).toEqual(prior[0].material.roughness);
  expect(next[0].receiveShadow).toBe(prior[0].receiveShadow);
 }finally{for(const layer of layers)layer.dispose();}
});

it('keeps the Tirana 27 stone top below standing soles without changing slab geometry in plan',()=>{
 const ring=[[-35,-70],[38,-70],[39,58],[-50,61]],other=[[75,-70],[91,-70],[99,-44],[75,-48]];
 const world={landmarks:[{id:'square',x:0,z:0}],areas:[ring,other],parks:[],roads:[]};
 const stock=new GroundDetailLayer(world,{squareStoneFinish:true});
 const fixed=new GroundDetailLayer(world,{squareStoneFinish:true,squarePavingContact:true});
 try{
  const a=stock.group.children.find(c=>c instanceof T.Mesh) as T.Mesh;
  const b=fixed.group.children.find(c=>c instanceof T.Mesh) as T.Mesh;
  const posA=a.geometry.getAttribute('position'),posB=b.geometry.getAttribute('position');
  expect(posA.getY(0)).toBeCloseTo(.072,6);
  for(let i=0;i<posA.count;i++){
   expect(posB.getY(i)).toBeCloseTo(.006,6);
   expect(posB.getY(i)).toBeLessThan(.009);
   expect(posB.getX(i)).toEqual(posA.getX(i));
   expect(posB.getZ(i)).toEqual(posA.getZ(i));
  }
  expect(b.geometry.getAttribute('uv').array).toEqual(a.geometry.getAttribute('uv').array);
  expect(b.geometry.index!.array).toEqual(a.geometry.index!.array);
  expect(b.geometry.getAttribute('color').array).toEqual(a.geometry.getAttribute('color').array);
 }finally{stock.dispose();fixed.dispose();}
});
