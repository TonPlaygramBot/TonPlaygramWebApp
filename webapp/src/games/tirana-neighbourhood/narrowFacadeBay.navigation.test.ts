// @vitest-environment node
import {expect,it} from 'vitest';
import * as T from 'three';
import {facadeEdges} from '../tirana-city-source/sourceCore.mjs';
import {NEIGHBOURHOOD} from './data.mjs';
import {cityFacadeCharacter} from './districtFacadeCharacter.mjs';
import {windowRows} from './buildingAppearance';
import {appendBuildingShell} from './buildingShell';
import {regionalWindowBayDimensions,wallWindowProjection,windowBayDimensions} from './wallWindows.mjs';
import {narrowFacadeBay} from './narrowFacadeBay';
import {MappedBuildingCells} from './MappedBuildingCells';
import type {PartyWalls} from './partyWalls.mjs';

// The last 3.972 m edge on Rruga Arben Broci falls between the 3.95 m
// neutral district pitch and the streamed renderer's 4 m minimum.
const house=NEIGHBOURHOOD.buildings.find(b=>b.id==='344111028')!;
const edge=facadeEdges(house.p)[15];
const rows=windowRows(house);
const style=cityFacadeCharacter(house);

it('fits the existing projected column only in Career and preserves the owner exclusions',()=>{
 expect(windowBayDimensions(edge.length,style).columns).toBe(1);
 expect(regionalWindowBayDimensions(edge.length,style).columns).toBe(0);
 expect(narrowFacadeBay(house,rows,edge.length,style)).toBeNull();
 const bay=narrowFacadeBay(house,rows,edge.length,style,false,true)!;
 const projection=wallWindowProjection(house,rows,edge.length,style,true,true)!;
 expect(bay.columns).toBe(projection.columns);
 expect(Math.round(bay.glassWidth*255/edge.length)).toBe(projection.size>>8);
 expect(narrowFacadeBay(house,rows,4,style,false,true)).toBeNull();
 for(const altered of [{name:'Named'},{reviewedWall:1},{minHeight:1},{tags:{...house.tags,shop:'yes'}}]){
  expect(narrowFacadeBay({...house,...altered},rows,edge.length,style,false,true)).toBeNull();
 }
});

function measure(careerDetail:boolean,covered=0){
 const wall=new T.MeshStandardMaterial({vertexColors:true}),glass=new T.MeshStandardMaterial();
 const cells=new MappedBuildingCells([house],wall,glass,true,false,true,true,careerDetail);
 // Simulate an adjacent roof on this one edge using the normal party-wall lookup.
 const {partyWalls}=cells as unknown as {partyWalls:PartyWalls};
 if(covered)partyWalls.set(edge.a,{...house,h:covered});
 const batch={indices:[],normals:[],uv:[],careerDetail};
 const positions:number[]=[],windows:number[]=[];
 appendBuildingShell(house,positions,[],[],windows,partyWalls,batch,undefined,true);
 const group=cells.build([house],true,true);
 try{
  const meshes=group.children as T.Mesh[];
  const panes=meshes.find(m=>m.userData.windows)!.geometry;
  const p=panes.getAttribute('position');
  const ys:number[]=[];
  for(let i=0;i<p.count;i+=4){
   const x=(p.getX(i)+p.getX(i+3))/2-edge.x,z=(p.getZ(i)+p.getZ(i+3))/2-edge.z;
   if(Math.hypot(x-.055*edge.nx,z-.055*edge.nz)<.001){
    ys.push((p.getY(i)+p.getY(i+3))/2);
    expect(Math.hypot(p.getX(i)-p.getX(i+2),p.getZ(i)-p.getZ(i+2))).toBeCloseTo(1.08,3);
   }
  }
  const triangles=meshes.reduce((n,{geometry:g})=>n+(g.index?.count??g.getAttribute('position').count)/3,0);
  return {ys,draws:meshes.length,triangles,panes:panes.index!.count/6,positions,indices:batch.indices};
 }finally{
  group.children.forEach(o=>(o as T.Mesh).geometry.dispose());
  cells.dispose();wall.dispose();glass.dispose();
 }
}

it('adds one glass quad and one sill per exposed floor without changing the distant shell',()=>{
 const before=measure(false),after=measure(true);
 expect(after.positions).toEqual(before.positions);
 expect(after.indices).toEqual(before.indices);
 expect(before.ys).toHaveLength(0);
 expect(after.ys).toHaveLength(2);
 rows.forEach((row,i)=>expect(after.ys[i]).toBeCloseTo(row.y,3));
 expect(after.panes-before.panes).toBe(2);
 expect(after.triangles-before.triangles).toBe(2*(2+12));
 expect(after.draws).toBe(before.draws);
 expect(measure(true,3.2).ys).toEqual(after.ys.slice(1));
 expect(measure(true,house.h).ys).toHaveLength(0);
});
