// @vitest-environment node
import {expect,test} from 'vitest';
import * as T from 'three';
import {facadeEdges} from '../tirana-city-source/sourceCore.mjs';
import {reviewedBuildingHeight} from '../tirana-city-source/reviewedBuildingHeights.mjs';
import {MappedBuildingCells} from './MappedBuildingCells';
import {NEIGHBOURHOOD} from './data.mjs';
import {reviewedFrontage} from './reviewedFrontage.mjs';

for(const [id,mask,expectedCount] of [['1268839477',1,3],['1210708944',2,18],['1185063314',3,1]] as const){
 test(`${id}: metric finish only on selected front-facing clay or shutter or backing face`,()=>{
  const source=NEIGHBOURHOOD.buildings.find(b=>b.id===id)!;
  const building=reviewedBuildingHeight(source);
  const rows=Array.from({length:building.visualLevels},(_,i)=>({y:(i+.52)*3.2}));
  const parts=facadeEdges(building.p).flatMap(edge=>reviewedFrontage(building,edge,rows));
  const selected=parts.filter(p=>p.surface);
  expect(selected).toHaveLength(expectedCount);
  expect(selected.every(p=>p.surface===mask&&!p.bay&&(p.y-p.h/2)>3.20)).toBe(true);
  const wall=new T.MeshStandardMaterial({vertexColors:true}),glass=new T.MeshStandardMaterial();
  const layer=new MappedBuildingCells([source],wall,glass,false,false,true,true);
  const direct=layer.build([building],true,true);
  try{
   const mesh=direct.getObjectByName('Tirana street balconies and window bands') as T.Mesh;
   const uv=mesh.geometry.getAttribute('uv'),normal=mesh.geometry.getAttribute('normal');
   const face=facadeEdges(building.p)[building.reviewedElevation as number];
   let marked=0;
   for(let i=0;i<uv.count;i++){
    const u=uv.getX(i);
    if(u>=0&&u<=1)continue;
    marked++;
    expect(mask===1?u>=2&&u<128:mask===2?u<=-2&&u>-128:u>=128).toBe(true);
    expect(face.nx*normal.getX(i)+face.nz*normal.getZ(i)).toBeCloseTo(1,4);
   }
   if(mask===3){
    const markedU=Array.from(uv.array).filter((u,i)=>i%2===0&&u>=128);
    const pos=mesh.geometry.getAttribute('position');
    for(let i=0;i<uv.count;i++)if(uv.getX(i)>=128){
     const expected=face.ux*(pos.getX(i)-face.a[0])+face.uz*(pos.getZ(i)-face.a[1]);
     expect(uv.getX(i)-128).toBeCloseTo(expected-.009,3);
    }
    expect(Math.min(...markedU)).toBe(128);
   }
   // Exactly one six-vertex face per selected original trim component.
   expect(marked).toBe(expectedCount*6);
   expect(uv.count).toBe(parts.length*36);
  }finally{
   direct.traverse(node=>{if(node instanceof T.Mesh)node.geometry.dispose();});
   layer.dispose();wall.dispose();glass.dispose();
  }
 });
}

test('Selitë: only the two confirmed olive cloth panels carry striped material coordinates',()=>{
 const source=NEIGHBOURHOOD.buildings.find(b=>b.id==='424832544')!;
 const building=reviewedBuildingHeight(source);
 const rows=Array.from({length:building.visualLevels},(_,i)=>({y:(i+.52)*3.2}));
 const edges=facadeEdges(building.p);
 const parts=edges.flatMap(edge=>reviewedFrontage(building,edge,rows));
 expect(parts.filter(p=>p.surface===4)).toEqual(
  [1,3].map(i=>expect.objectContaining({color:0x626e4c,tilt:1.31,u:edges[11].length/8*5.5,y:rows[i].y+.1+.3,d:1.8})));
 expect(reviewedFrontage(building,edges[10],rows).some(p=>p.surface===4)).toBe(false);

 const wall=new T.MeshStandardMaterial({vertexColors:true}),glass=new T.MeshStandardMaterial();
 const layer=new MappedBuildingCells([source],wall,glass,false,false,true,true);
 const direct=layer.build([building],true,true);
 try{
  const mesh=direct.getObjectByName('Tirana street balconies and window bands') as T.Mesh;
  const uv=mesh.geometry.getAttribute('uv'),normal=mesh.geometry.getAttribute('normal');
  let marked=0;
  for(let i=0;i<uv.count;i++){
   const u=uv.getX(i);
   if(u>=0&&u<=1)continue;
   marked++;
   expect(u).toBeLessThanOrEqual(-128);
   expect(Math.abs(normal.getY(i))).toBeCloseTo(Math.cos(1.31),5);
   expect([0,Math.fround(1.8)]).toContain(uv.getY(i));
  }
  expect(marked).toBe(24); // the two broad sides of two unchanged cloth boxes
  expect(uv.count).toBe(parts.length*36);
 }finally{
  direct.traverse(node=>{if(node instanceof T.Mesh)node.geometry.dispose();});
  layer.dispose();wall.dispose();glass.dispose();
 }
});

test.each([['1185063314',6],['424832544',24]])(
 '%s: shared city keeps stock frontages unless Tirana 27 opts in',
 (id,expected)=> {
  const source=NEIGHBOURHOOD.buildings.find(b=>b.id===id)!;
  const building=reviewedBuildingHeight(source);
  const snapshot=(optIn:boolean)=>{
   const wall=new T.MeshStandardMaterial({vertexColors:true}),glass=new T.MeshStandardMaterial();
   const layer=new MappedBuildingCells([source],wall,glass,false,false,true,optIn);
   const group=layer.build([building],true,true);
   try{
    const mesh=group.getObjectByName('Tirana street balconies and window bands') as T.Mesh;
    const geo=mesh.geometry;
    const material=mesh.material as T.MeshStandardMaterial;
    const shader={vertexShader:'#include <uv_pars_vertex>\n#include <uv_vertex>',
     fragmentShader:'#include <common>\n#include <color_fragment>\n#include <roughnessmap_fragment>'};
    material.onBeforeCompile(shader as never,{} as T.WebGLRenderer);
    const uv=geo.getAttribute('uv');
    let marked=0;
    for(let i=0;i<uv.count;i++)if(Math.abs(uv.getX(i))>=128)marked++;
    return {marked,program:material.customProgramCacheKey(),hasNewShader:shader.fragmentShader.includes('wallMetres'),
     geo:['position','normal','color'].map(name=>Array.from(geo.getAttribute(name).array))};
   }finally{
    group.traverse(node=>{if(node instanceof T.Mesh)node.geometry.dispose();});
    layer.dispose();wall.dispose();glass.dispose();
   }
  };
  const shared=snapshot(false),tirana=snapshot(true);
  expect(shared.marked).toBe(0);
  expect(tirana.marked).toBe(expected);
  expect(shared.geo).toEqual(tirana.geo);
  expect(shared.program).not.toBe(tirana.program);
  expect(shared.hasNewShader).toBe(false);
  expect(tirana.hasNewShader).toBe(true);
 });
