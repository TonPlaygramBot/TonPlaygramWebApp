// @vitest-environment node
import {expect,test} from 'vitest';
import * as T from 'three';
import {facadeEdges} from '../tirana-city-source/sourceCore.mjs';
import {reviewedBuildingHeight} from '../tirana-city-source/reviewedBuildingHeights.mjs';
import {MappedBuildingCells} from './MappedBuildingCells';
import {NEIGHBOURHOOD} from './data.mjs';
import {reviewedFrontage} from './reviewedFrontage.mjs';

for(const [id,mask,expectedCount] of [['1268839477',1,3],['1210708944',2,18],['1185063314',0,0]] as const){
 test(`${id}: metric finish only on selected front-facing clay or shutter faces`,()=>{
  const source=NEIGHBOURHOOD.buildings.find(b=>b.id===id)!;
  const building=reviewedBuildingHeight(source);
  const rows=Array.from({length:building.visualLevels},(_,i)=>({y:(i+.52)*3.2}));
  const parts=facadeEdges(building.p).flatMap(edge=>reviewedFrontage(building,edge,rows));
  const selected=parts.filter(p=>p.surface);
  expect(selected).toHaveLength(expectedCount);
  expect(selected.every(p=>p.surface===mask&&!p.bay&&(p.y-p.h/2)>3.20)).toBe(true);
  const wall=new T.MeshStandardMaterial({vertexColors:true}),glass=new T.MeshStandardMaterial();
  const layer=new MappedBuildingCells([source],wall,glass,false,false,true);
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
    expect(mask===1?u>=2:u<=-2).toBe(true);
    expect(face.nx*normal.getX(i)+face.nz*normal.getZ(i)).toBeCloseTo(1,4);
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
