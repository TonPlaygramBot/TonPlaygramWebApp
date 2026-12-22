import {describe,expect,it} from 'vitest';
import {WORLD} from '../tiranastreets-november/shared/world.mjs';
import {bareLowRiseEdge,narrowFacadeBay} from './narrowFacadeBay';
import {windowRows} from './buildingAppearance';
import {cityFacadeCharacter} from './districtFacadeCharacter.mjs';
import {wallWindowProjection} from './wallWindows.mjs';
import {facadeEdges} from '../tirana-city-source/sourceCore.mjs';
const get=(id:string)=>WORLD.buildings.find(b=>String(b.id)===id)!;
describe('ordinary narrow facade detail eligibility',()=>{
 it('fits one approximate window on a formerly blank shell, without changing the source',()=>{
  const b=get('462618222'),before=JSON.stringify(b),rows=windowRows(b),style=cityFacadeCharacter(b),edges=facadeEdges(b.p);
  expect(rows).toHaveLength(1);
  expect(edges.every(e=>!wallWindowProjection(b,rows,e.length,style,true,true))).toBe(true);
  const index=bareLowRiseEdge(b,rows,style);
  expect(index).toBeGreaterThanOrEqual(0);
  expect(edges.map((e,i)=>narrowFacadeBay(b,rows,e.length,style,i===index)).filter(Boolean)).toHaveLength(1);
  expect(JSON.stringify(b)).toBe(before);
 });
 it('reuses projected narrow panes, rather than modifying existing wider ones',()=>{
  const b=get('249222792'),rows=windowRows(b),style=cityFacadeCharacter(b),edges=facadeEdges(b.p);
  expect(bareLowRiseEdge(b,rows,style)).toBe(-1);
  expect(edges.some(e=>!!narrowFacadeBay(b,rows,e.length,style))).toBe(true);
  for(const e of edges){
   const fit=narrowFacadeBay(b,rows,e.length,style);
   if(fit){expect(wallWindowProjection(b,rows,e.length,style,true,true)?.columns).toBe(1);expect(fit.glassWidth).toBeGreaterThan(0);}
  }
 });
 it('does not alter named, dedicated, elevated, roof, civic or reviewed shells',()=>{
  const b=get('462618222'),rows=windowRows(b),style=cityFacadeCharacter(b);
  for(const altered of [{...b,name:'known named shell'},{...b,reviewedWall:1},{...b,minHeight:2},{...b,roofShape:'gabled'}, {...b,tags:{...b.tags,amenity:'school'}},{...b,tags:{...b.tags,building:'garage'}}]){
   expect(bareLowRiseEdge(altered,rows,style)).toBe(-1);
   for(const e of facadeEdges(altered.p))expect(narrowFacadeBay(altered,rows,e.length,style,true)).toBeNull();
  }
 });
});

import * as T from 'three';
import {MappedBuildingCells} from './MappedBuildingCells';
import {appendBuildingShell} from './buildingShell';
it('uses the actual shared shell and close cell batches on three formerly blank map footprints',()=>{
 for(const id of ['462618222','712376981','1488055163']){
  const b=get(id),wall=new T.MeshStandardMaterial({vertexColors:true}),glass=new T.MeshStandardMaterial();
  const cells=new MappedBuildingCells([b],wall,glass,false,false,true);
  const positions:number[]=[],colors:number[]=[],facades:number[]=[],windows:number[]=[];
  const batch={indices:[],normals:[],uv:[]};
  appendBuildingShell(b,positions,colors,facades,windows,undefined,batch);
  expect(batch.indices.length/3).toBe(10);
  expect(windows.some(Boolean)).toBe(true);
  const detail=cells.build([b],true,true);
  const meshes=detail.children.filter(o=>o instanceof T.Mesh) as T.Mesh[];
  expect(meshes.find(o=>o.userData.windows)?.geometry.index?.count).toBe(6);
  const trims=meshes.find(o=>o.name==='Tirana street balconies and window bands');
  expect(trims?.geometry.getAttribute('position').count).toBe(36);
  for(const mesh of meshes)mesh.geometry.dispose();
  cells.dispose();wall.dispose();glass.dispose();
 }
});
