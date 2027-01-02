import {describe,expect,it,vi} from 'vitest';
import * as T from 'three';
import {mergeGeometries} from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import {NEIGHBOURHOOD} from './data.mjs';
import {COURTS} from '../tirana-environment/courtSites.mjs';
import {reviewedHardPitch} from './reviewedHardPitch.mjs';
import {MappedNeighbourhood} from './MappedNeighbourhood';
import {neighbourhoodCover} from './lanaBankCover';
const ids=['459473477','461850192','462397721','464305377','469339381','474623375','538949265','539208059','539208060','539238047','539590123','539590124','539622698','539622699'].map(x=>'way/'+x);
const outer=(f:any)=>!f.p.every((v:number[])=>v[0]>=-805&&v[0]<=660&&v[1]>=-380&&v[1]<=1150);
const key=(f:any)=>f.tags.man_made==='reservoir_covered'?0xb0b2a6:f.tags.leisure==='pitch'?0x536f4d:f.tags.amenity==='marketplace'?0xb5aa8d:0x788360;
const area=(p:number[][])=>Math.abs(p.reduce((n,a,i)=>{const b=p[(i+1)%p.length];return n+a[0]*b[1]-a[1]*b[0];},0))/2;
const geometry=(rows:any[])=>{
 const parts=rows.flatMap(f=>neighbourhoodCover(f.id,f.p,f.holes??[],f.tags.man_made==='reservoir_covered'?.18:.05));
 const merged=mergeGeometries(parts)!;parts.forEach(g=>g.dispose());return merged;
};
function same(actual:T.BufferGeometry,expected:T.BufferGeometry){
 expect(actual.index?.array).toEqual(expected.index?.array);
 for(const attr of ['position','uv','normal'])expect(actual.getAttribute(attr).array).toEqual(expected.getAttribute(attr).array);
}
describe('reviewed existing multisport pitch finish',()=>{
 it('targets only fourteen explicit asphalt or concrete native surfaces and no fitted court',()=>{
  const all=NEIGHBOURHOOD.polygonFeatures,targets=all.filter(f=>reviewedHardPitch(f));
  expect(targets.map(f=>f.id)).toEqual(ids);
  expect(targets.every(f=>outer(f)&&f.tags.sport.includes(';')&&!f.tags.access&&!f.tags.layer&&!f.tags.indoor)).toBe(true);
  expect(targets.filter(f=>reviewedHardPitch(f)==='asphalt')).toHaveLength(11);
  expect(targets.filter(f=>reviewedHardPitch(f)==='concrete')).toHaveLength(3);
  expect(targets.reduce((s,f)=>s+area(f.p),0)).toBeCloseTo(6070.3206,3);
  expect(targets.some(f=>COURTS.some(c=>'way/'+c.way===f.id))).toBe(false);
 });
 it('fails closed on remapped outline/tags, changed sports classification, holes or access',()=>{
  const f=NEIGHBOURHOOD.polygonFeatures.find(f=>f.id===ids[0])!;
  for(const altered of [
   {...f,id:'way/854194730'},
   {...f,p:f.p.map((p:number[],i:number)=>i===0?[p[0]+.01,p[1]]:p)},
   {...f,tags:{...f.tags,surface:'grass'}},
   {...f,tags:{...f.tags,access:'private'}},
   {...f,tags:{...f.tags,sport:'soccer'}},
   {...f,holes:[f.p]}
  ])expect(reviewedHardPitch(altered)).toBeNull();
 });
 it('real neighbourhood constructor splits only reviewed existing triangles into two finishes; all old geometry attributes remain exact',()=>{
  const requests:string[]=[];
  const load=vi.spyOn(T.TextureLoader.prototype,'load').mockImplementation(url=>{requests.push(url);return new T.Texture();});
  const layer=new MappedNeighbourhood(true,true,true,true,undefined,true);
  try{
   const all=NEIGHBOURHOOD.polygonFeatures.filter(outer);
   const mesh=(name:string)=>layer.group.children.find(x=>x.name===name) as T.Mesh<T.BufferGeometry,T.MeshStandardMaterial>|undefined;
   const legacy=(color:number)=>layer.group.children.find(x=>x instanceof T.Mesh&&x.material instanceof T.MeshStandardMaterial&&x.material.color.getHex()===color) as T.Mesh<T.BufferGeometry>;
   let count=0;
   for(const surface of ['asphalt','concrete'] as const){
    const rows=all.filter(f=>reviewedHardPitch(f)===surface),expected=geometry(rows);
    const actual=mesh('Tirana:reviewed-multisport-'+surface);
    expect(actual).toBeDefined();
    same(actual!.geometry,expected);count+=expected.index!.count/3;
    expect(actual!.material.name).toBe('Tirana PBR:'+(surface==='asphalt'?'asphalt_02':'rough_concrete'));
    expected.dispose();
   }
   for(const color of [0xb0b2a6,0x536f4d,0xb5aa8d,0x788360]){
    const rows=all.filter(f=>key(f)===color&&!reviewedHardPitch(f)),expected=geometry(rows);
    same(legacy(color).geometry,expected);count+=expected.index!.count/3;expected.dispose();
   }
   const baseline=geometry(all);expect(count).toBe(baseline.index!.count/3);baseline.dispose();
   expect(requests.filter(s=>/environment\/(asphalt_02|rough_concrete)-/.test(s)).sort()).toEqual(
    ['asphalt_02','rough_concrete'].flatMap(s=>['diff','nor_gl','rough'].map(k=>'/assets/tirana-streets/environment/'+s+'-'+k+'.jpg')).sort()
   );
  }finally{layer.dispose();load.mockRestore();}
 });
});
