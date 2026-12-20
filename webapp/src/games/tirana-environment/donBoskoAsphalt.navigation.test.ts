// @vitest-environment node
import {describe,expect,it} from 'vitest';
import {WORLD} from '../tiranastreets/shared/world.mjs';
import {UrbanRoadCells} from '../tirana-neighbourhood/UrbanRoadCells';
import {asphaltFinish,streetWearBands} from './asphaltWear.mjs';
import {reviewedSurface,streetSurfaceStyle} from '../tirana-neighbourhood/streetCorridorMaterial.mjs';

const way=WORLD.roads.filter(r=>String(r.way)==='175802318');
const patch=way.filter(r=>['175802318:1','175802318:2','175802318:3'].includes(r.id));
describe('Don Bosko photo-reviewed asphalt',()=>{
 it('only opts in the three archived edges, with the same texture warp and wear bands',()=>{
  expect(way.length).toBe(7);expect(patch.length).toBe(3);
  expect(WORLD.roads.filter(road=>{
   const r=reviewedSurface(road),s=streetSurfaceStyle(r);
   return asphaltFinish(r,s,true)!==asphaltFinish(r,s);
  }).map(r=>r.id)).toEqual(patch.map(r=>r.id));
  for(const raw of patch){
   const r=reviewedSurface(raw),s=streetSurfaceStyle(r);
   expect(s).toBe(23);expect(asphaltFinish(r,s)).toBe(23);
   expect(asphaltFinish(r,s,true)).toBe(31);expect(streetWearBands(r,s)).toBe(7);
   expect(asphaltFinish({...r,a:[r.a[0]+.01,r.a[1]]},s,true)).toBe(23);
   expect(asphaltFinish({...r,a:r.b,b:r.a},s,true)).toBe(23);
   expect(asphaltFinish({...r,tags:{...r.tags,access:'private'}},s,true)).toBe(23);
   expect(asphaltFinish({...r,tags:{...r.tags,smoothness:'excellent'}},s,true)).toBe(29);
   expect(asphaltFinish({...r,bridge:true},s,true)).toBe(23);
  }
 });
 it('keeps production road position, normal, UV and index arrays exact',()=>{
  const a=new UrbanRoadCells(false),b=new UrbanRoadCells(false,true);
  try{
   const groups=[a,b].map(layer=>{
    const d=layer['districts'].find(d=>d.key==='-2:-2')!;
    expect(d).toBeTruthy();
    const local:typeof d={...d,roads:way,root:undefined};
    [...layer['buildDistrict'](local)];
    return local.root!.children.map((m:any)=>m.geometry);
   });
   expect(groups[0].length).toBe(groups[1].length);
   let changed=0;
   for(let i=0;i<groups[0].length;i++){
    const [before,after]=groups.map(g=>g[i]);
    for(const key of ['position','normal','uv'])
     expect(after.getAttribute(key).array).toEqual(before.getAttribute(key).array);
    expect(after.index?.array).toEqual(before.index?.array);
    const x=before.getAttribute('corridorMaterial').array;
    const y=after.getAttribute('corridorMaterial').array;
    expect(y.length).toBe(x.length);
    for(let j=0;j<x.length;j++)if(x[j]!==y[j]){
     expect(j%2).toBe(0);expect(x[j]).toBe(23+224);expect(y[j]).toBe(31+224);changed++;
    }
   }
   expect(changed).toBeGreaterThanOrEqual(12);
  }finally{a.dispose();b.dispose();}
 },60000);
});
