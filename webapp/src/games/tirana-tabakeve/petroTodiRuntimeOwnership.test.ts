// @vitest-environment jsdom
import * as T from 'three';
import {afterEach, beforeEach, expect, it, vi} from 'vitest';
import {TabakeveQuarterLayer} from './TabakeveQuarterLayer';
import {petroTodiBlockFacades, petroTodiBlockParts} from './petroTodiBlocks.mjs';
import {NEIGHBOURHOOD} from '../tirana-neighbourhood/data.mjs';
import {HERO_IDS} from '../tirana-neighbourhood/assets.mjs';
import {COMPLETED_BUILDING_IDS} from '../tirana-city-completion/buildingRegistry.mjs';
import {NEIGHBOURHOOD_REFERENCE_PROFILES} from '../tirana-city-source/neighbourhoodProfiles.mjs';
import {WORLD} from '../tiranastreets/shared/world.mjs';

const blocks=petroTodiBlockFacades(NEIGHBOURHOOD.buildings);
beforeEach(()=>{
 vi.spyOn(HTMLCanvasElement.prototype,'getContext').mockImplementation(
  (()=>new Proxy({}, {get:(o,key)=>Reflect.has(o,key)?Reflect.get(o,key):()=>{}})) as typeof HTMLCanvasElement.prototype.getContext);
});
afterEach(()=>vi.restoreAllMocks());

it('keeps one world footprint per mapped ID with a defined visual-shell route',()=>{
 expect(blocks.map((b:any)=>[b.id,b.levels])).toEqual([
  ['620369881',9],['736721581',10],['682723386',11],['548100908',9],['548010392',2],['548611500',2],
 ]);
 for(const b of blocks){
  const worldRows=WORLD.buildings.filter((w:any)=>String(w.id)===b.id);
  expect(worldRows).toHaveLength(1);
  expect(worldRows[0].h).toBe(b.h);
  expect(NEIGHBOURHOOD.buildings.find((w:any)=>String(w.id)===b.id)?.p).toEqual(worldRows[0].p);
  expect(Boolean(NEIGHBOURHOOD_REFERENCE_PROFILES[b.id])).toBe(false);
 }
 expect(blocks.filter((b:any)=>HERO_IDS.has(b.id)).map((b:any)=>b.id)).toEqual(['682723386','548100908']);
 expect(blocks.filter((b:any)=>COMPLETED_BUILDING_IDS.has(b.id)).map((b:any)=>b.id)).toEqual(['736721581']);
});

function hasPatchedPart(layer:TabakeveQuarterLayer,part:{x:number;y:number;z:number}){
 const matrix=new T.Matrix4(), position=new T.Vector3();
 return layer.group.children.some(mesh=>{
  if(!(mesh instanceof T.InstancedMesh)||!mesh.visible)return false;
  for(let i=0;i<mesh.count;i++){
   mesh.getMatrixAt(i,matrix);
   position.setFromMatrixPosition(matrix);
   if(Math.hypot(position.x-part.x,position.y-part.y,position.z-part.z)<.001)return true;
  }
  return false;
 });
}

it('streams actual frontage instances at Todi in both profiles, rejects race intersections, and drops them out of range',()=>{
 for(const b of blocks.filter((b:any)=>['620369881','736721581','682723386','548100908','548010392','548611500'].includes(b.id))){
  const p=petroTodiBlockParts(b)[0];
  const viewer={x:p.x+b.edge.nx*20,z:p.z+b.edge.nz*20};
  const street=new TabakeveQuarterLayer({profile:'street'});
  const racing=new TabakeveQuarterLayer({profile:'fps'});
  const overlappingTrack=new TabakeveQuarterLayer({profile:'fps',track:{width:9,points:[{x:p.x-30,z:p.z},{x:p.x+30,z:p.z}]}});
  try{
   for(const layer of [street,racing,overlappingTrack]) layer.update(0,viewer,true);
   expect(hasPatchedPart(street,p)).toBe(true);
   expect(hasPatchedPart(racing,p)).toBe(true);
   expect(hasPatchedPart(overlappingTrack,p)).toBe(false);
   street.update(1,{x:p.x+350,z:p.z+350},true);
   expect(hasPatchedPart(street,p)).toBe(false);
  }finally{street.dispose();racing.dispose();overlappingTrack.dispose();}
 }
});
