import {describe,it,expect} from 'vitest';
import {Mesh,Group} from 'three';
import {WORLD} from '../tiranastreets/shared/world.mjs';
import {type Road,staticRoadBends,splitRoadCells,signedArea} from '../tirana-environment/roadSurfaceCore.mjs';
import {pavingCell} from '../tirana-environment/roadSurfaceRegistry';
import {pavementFinish} from '../tirana-environment/pavementFinish.mjs';
import {streetSurfaceStyle,reviewedSurface} from './streetCorridorMaterial.mjs';
import {STREET_DETAILS} from '../tirana-street-detail/sharedRoadDetails.mjs';
import {UrbanRoadCells} from './UrbanRoadCells';
const ways=new Set(['670029927','671530072','671530070']),source:readonly Road[]=WORLD.roads;
const reviewed=source.filter(r=>ways.has(r.way));
const finish=(r:Road)=>{const s=reviewedSurface(r);return pavementFinish(s,streetSurfaceStyle(s));};
describe('three reviewed explicit asphalt side paths',()=>{
 it('uses the actual untiled asphalt finish on all 51 native segments, with no authored cycle visual owner',()=>{
  expect(reviewed.length).toBe(51);
  expect(reviewed.reduce((length,r)=>length+Math.hypot(r.b[0]-r.a[0],r.b[1]-r.a[1]),0)).toBeCloseTo(1029.25,1);
  const owner:readonly unknown[]=[...STREET_DETAILS.cycles,...(STREET_DETAILS.parkCycles??[]),...(STREET_DETAILS.sideTracks??[])];
  expect(owner.filter(s=>{
   if(!s||typeof s!=='object')return false;
   const row=s as {way?:unknown;archiveWay?:unknown};
   return typeof row.way==='string'&&ways.has(row.way.replace('way/',''))||
    typeof row.archiveWay==='string'&&ways.has(row.archiveWay);
  })).toEqual([]);
  expect(reviewed.every(r=>finish(r)===26)).toBe(true);
 });
 it('keeps other cycle owners and changed source evidence on the original finish',()=>{
  const road=reviewed[0];
  expect(pavementFinish(road,7)).toBe(7);
  for(const changed of [
    {...road,a:[road.a[0]+.01,road.a[1]]},
    {...road,nodeA:'changed'},
    {...road,bridge:true},
    {...road,layer:1},
    {...road,w:1.2},
    {...road,tags:{...road.tags,surface:'concrete'}},
    {...road,tags:{...road.tags,foot:'yes'}},
    {...road,tags:{...road.tags,'cycleway:colour':'red'}}
  ])expect(pavementFinish(changed,0)).toBe(0);
  expect(pavementFinish(source.find(r=>r.id==='671536310:16')!,0)).toBe(0);
 });
 it('actual native paving partition has 50 retained source records / about733.8m² on the reviewed finish',()=>{
  const bends=staticRoadBends(WORLD.roads),cells=splitRoadCells(WORLD.roads,240,bends);let count=0,area=0;const seen=new Set<string>();
  for(const c of cells.values()){
   if(!c.roads.some(r=>ways.has(r.way)))continue;count++;
   for(const p of pavingCell(c,bends)){if(!p||!ways.has(p.r.way))continue;seen.add(p.r.id);area+=p.polygon.reduce((a,r,i)=>a+(i?-1:1)*Math.abs(signedArea(r)),0);expect(pavementFinish(p.r,p.base,p.right)).toBe(26);}
  }
  expect(count).toBe(8);expect(seen.size).toBe(50);expect(area).toBeCloseTo(733.800311,4);
 });
 it('actual Career district and nearby mesh use the reviewed material byte',()=>{
  const layer=new UrbanRoadCells(false,true,undefined,true);
  try{
   const targets=['670029927:26','671530072:3','671530070:0'].map(id=>reviewed.find(r=>r.id===id)!);
   const district={key:'source-cycle-style-proof',roads:targets,bounds:[-1200,200,-400,1600],used:0,root:undefined as Group|undefined};
   [...layer['buildDistrict'](district)];
   const styleSet=new Set<number>();
   district.root!.traverse(o=>{if(o instanceof Mesh){const g=o.geometry,a=g.getAttribute('corridorMaterial'),idx=g.index;if(a&&idx)for(let i=0;i<idx.count;i++)styleSet.add(a.getX(idx.getX(i)));}});
   expect([...styleSet]).toEqual([26]);
   // Exercise real close paving generation with native adjacent source roads.
   const cell=layer['cells'].get('-3:6')!;layer['visible'].add(cell);
   [...layer['buildRoad'](cell)];[...layer['buildPaving'](cell)];
   const target=new Set<string>(),key=(x:number,z:number)=>Math.fround(x)+','+Math.fround(z);
   for(const donor of pavingCell(cell,layer['bends']))if(donor&&ways.has(donor.r.way))for(const [x,z] of donor.polygon[0])target.add(key(x,z));
   const geometry=cell.paving!.geometry,styles=geometry.getAttribute('corridorMaterial'),positions=geometry.getAttribute('position');
   let matched=0;for(let i=0;i<positions.count;i++)if(styles.getX(i)===26&&target.has(key(positions.getX(i),positions.getZ(i))))matched++;
   expect(matched).toBeGreaterThan(0);
  }finally{layer.dispose();}
 },30000);
});
