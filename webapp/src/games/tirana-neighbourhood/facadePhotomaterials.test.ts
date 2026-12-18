import {describe,expect,it,vi} from 'vitest';
import * as T from 'three';
import {CITY_FACADE_TODI_STUCCO,SOURCE_REVIEWED_PAINT,SOURCE_GLASS,sourceSurfaceClass,cityBuildingFacadeClass,cityFacadeClass,installFacadePhotomaterials} from './facadePhotomaterials';
import {appendBuildingShell,shellGeometry} from './buildingShell';
import {NEIGHBOURHOOD} from './data.mjs';
import {HERO_IDS} from './assets.mjs';
import {COMPLETED_BUILDING_IDS} from '../tirana-city-completion/buildingRegistry.mjs';
import {NEIGHBOURHOOD_REFERENCE_PROFILES} from '../tirana-city-source/neighbourhoodProfiles.mjs';

describe('shared civilian photomaterials',()=>{
 it('classifies generic shells without overriding protected or incompatible records',()=>{
  expect(cityFacadeClass({building:'yes'})).toBe(6);
  expect(cityFacadeClass({building:'apartments','building:material':'steel'})).toBe(0);
  expect(cityFacadeClass({building:'apartments','building:material':'brick',military:'barracks'})).toBe(0);
  expect(cityFacadeClass({building:'construction','building:material':'brick'})).toBe(0);
  expect(cityFacadeClass({building:'house','building:material':'brick'})).toBe(1);
  expect(cityFacadeClass({building:'commercial'})).toBe(5);
 });
 it('does not change topology/colour/roof/existing UV and uses compact typed attributes',()=>{
  const home={id:'example',p:[[0,0],[10,0],[10,10],[0,10]],h:8,holes:[[[2,2],[8,2],[8,8],[2,8]]],tags:{building:'residential'}};
  const a:number[]=[],b:number[]=[],p:number[]=[],c:number[]=[],f:number[]=[],w:number[]=[];
  appendBuildingShell(home,a,b);
  appendBuildingShell(home,p,c,f,w);
  expect(p).toEqual(a);expect(c).toEqual(b);expect(f.filter(x=>x===0)).not.toHaveLength(0);
  const g=shellGeometry(p,c,f,w);
  expect(g.getAttribute('cityWindow').array).toBeInstanceOf(Uint16Array);
  expect(g.getAttribute('cityWindow').count).toBe(g.getAttribute('position').count);
  expect(g.getAttribute('cityFacadeClass').array).toBeInstanceOf(Uint8Array);
  expect(g.getAttribute('cityFacadeClass').count).toBe(g.getAttribute('position').count);
  expect([...new Set(f)]).toEqual([0,4]);
 });
 it('uses the existing pale stucco atlas only on reviewed Todi shells',()=>{
  const mapped=NEIGHBOURHOOD.buildings.filter(b=>cityBuildingFacadeClass(b)===CITY_FACADE_TODI_STUCCO);
  expect(mapped.map(b=>b.id).sort()).toEqual(['548010392','548611500']);
  for(const b of mapped){
   const a:number[]=[],p:number[]=[],c:number[]=[],v:number[]=[],f:number[]=[];
   appendBuildingShell(b,a,c);
   appendBuildingShell(b,p,v,f);
   expect(p).toEqual(a);expect(v).toEqual(c);
   expect([...new Set(f)].sort()).toEqual([0,CITY_FACADE_TODI_STUCCO]);
   expect(cityBuildingFacadeClass({...b,tags:{...b.tags,'building:material':'brick'}})).toBe(1);
   expect(cityBuildingFacadeClass({...b,tags:{...b.tags,'addr:street':'Different street'}})).toBe(6);
  }
 });
 it('keeps reviewed paint lit and textured without reclassifying roofs, glass or unknown coatings',()=>{
  const observed={neighbourhood:true,reviewedWall:0xd9ccb3,tags:{building:'apartments'}};
  expect(sourceSurfaceClass(observed)).toBe(SOURCE_REVIEWED_PAINT);
  expect(sourceSurfaceClass(observed,true)).toBe(0);
  expect(sourceSurfaceClass({...observed,tags:{...observed.tags,'building:material':'glass'}})).toBe(SOURCE_GLASS);
  expect(sourceSurfaceClass({...observed,reviewedWall:undefined})).toBe(0);
 });
 it('fails closed and releases a late texture exactly once',async()=>{
  const material=new T.MeshStandardMaterial(),initial=material.onBeforeCompile;
  const broken=installFacadePhotomaterials(material,async()=>{throw Error('fixture 404');});
  expect(await broken.ready).toBe(false);expect(material.onBeforeCompile).not.toBe(initial);
  broken.dispose();expect(material.onBeforeCompile).toBe(initial);
  let give:(t:T.Texture)=>void;
  const waiting=installFacadePhotomaterials(material,()=>new Promise(r=>{give=r;}));
  const t=new T.Texture();const close=vi.spyOn(t,'dispose');
  waiting.dispose();give!(t);expect(await waiting.ready).toBe(false);
  waiting.dispose();expect(close).toHaveBeenCalledTimes(1);expect(material.onBeforeCompile).toBe(initial);
 });
 it('loads the packed facade response as linear data and disposes it once',async()=>{
  const material=new T.MeshStandardMaterial(), response=new T.Texture();
  response.colorSpace=T.SRGBColorSpace;
  const disposed=vi.spyOn(response,'dispose');
  const photo=new T.Texture();
  const l=installFacadePhotomaterials(material,async()=>photo,true,async()=>response);
  expect(await l.ready).toBe(true);
  expect(await l.readyResponse).toBe(true);
  expect(response.colorSpace).toBe(T.NoColorSpace);
  expect(photo.colorSpace).toBe(T.SRGBColorSpace);
  l.dispose();l.dispose();expect(disposed).toHaveBeenCalledTimes(1);
 });
 it('does not discard the licensed color layer when the optional response fails',async()=>{
  const material=new T.MeshStandardMaterial();
  const l=installFacadePhotomaterials(material,async()=>new T.Texture(),true,
    async()=>{throw Error('optional response unavailable');});
  expect(await l.ready).toBe(true);
  expect(await l.readyResponse).toBe(false);
  l.dispose();
 });
 it('covers thousands of mapped buildings across districts without fabricating exact matches',()=>{
  const eligible=NEIGHBOURHOOD.buildings.filter(b=>!HERO_IDS.has(b.id)&&!COMPLETED_BUILDING_IDS.has(b.id)&& !NEIGHBOURHOOD_REFERENCE_PROFILES[b.id]);
  const classes=new Array(7).fill(0), cells=new Set<string>();
  for(const b of eligible){const f=cityFacadeClass(b.tags);classes[f]++;
   if(f){const [x,z]=b.p[0];cells.add(Math.floor(x/960)+':'+Math.floor(z/960));}
  }
  console.log(JSON.stringify({mapped:eligible.length,classes,covered960mCells:cells.size}));
  expect(classes[0]).toBeGreaterThan(500);expect(classes[6]).toBeGreaterThan(25000);expect(classes[1]+classes[2]+classes[3]).toBeGreaterThan(10);
  expect(classes.slice(1).reduce((s,n)=>s+n,0)).toBeGreaterThan(3000);
  expect(cells.size).toBeGreaterThan(15);
 });
});
