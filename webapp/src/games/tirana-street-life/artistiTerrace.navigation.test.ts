// @vitest-environment jsdom
import {expect,it,vi} from 'vitest';
import {StreetLifeLayer} from './StreetLifeLayer';
import {artistiTerraceModel,isArtistiTerraceSite} from './artistiTerrace.mjs';
import {STREET_LIFE} from './registry.mjs';
import {WORLD} from '../tiranastreets/shared/world.mjs';
import {WORLD as STREET} from '../tiranastreets-november/shared/world.mjs';
import {clearStreetPoint} from '../tiranastreets/shared/streetSafety.mjs';
import {pointInUrbanBounds} from '../tiranastreets/shared/urbanBounds.mjs';
import {MAPPED_TREES} from '../tirana-city-source/registry.mjs';
import {makeTrack,TRACKS} from '../kartroyale/simulation.mjs';
import {ribbonExclusion} from '../tirana-street-detail/roadDetailCore.mjs';

const site=STREET_LIFE.storefronts.find(isArtistiTerraceSite)!;
const clear=(p:{x:number;z:number},r:number)=>pointInUrbanBounds(p,r)&&clearStreetPoint(p,r);
const avoid=(x:number,z:number,pad:number)=>STREET_LIFE.stops.some(s=>Math.hypot(x-s.x,z-s.z)<pad+1.3)
 || MAPPED_TREES.some(t=>Math.hypot(x-t.x,z-t.z)<pad+.45);
it('anchors original raised seating to the exact Artisti tenant and both map hosts',()=>{
 expect(site.name).toBe('Artisti');
 const model=artistiTerraceModel(WORLD,site,{clear,avoid})!;
 expect(model.id).toBe('artisti-terrace-review');
 expect(artistiTerraceModel(STREET,site,{clear,avoid})).toEqual(model);
 expect(model.parts.filter(p=>p.shape==='cone'&&p.s[0]>.5)).toHaveLength(2);
 expect(model.parts.filter(p=>p.shape==='box'&&p.s[0]===.4&&p.s[2]===.39)).toHaveLength(4);
 expect(model.parts.filter(p=>p.shape==='box'&&p.p[2]===1.05&&p.s[0]>1)).toHaveLength(4);
 expect(model.parts.length).toBeLessThanOrEqual(70);
 expect(artistiTerraceModel(WORLD,{...site,buildingId:'wrong'},{clear,avoid})).toBeNull();
});
it('does not retain a partially obstructed terrace, and keeps every Racing ribbon clear',()=>{
 const model=artistiTerraceModel(WORLD,site,{clear,avoid})!;
 expect(artistiTerraceModel(WORLD,site,{clear,avoid,blocked:(x,z)=>Math.hypot(x-model.x,z-model.z)<.7})).toBeNull();
 let retained=0;
 expect(TRACKS).toHaveLength(20);
 for(const spec of TRACKS) {
  const track=makeTrack(spec.id);
  if(!track)throw new Error('Missing '+spec.id);
  const blocked=ribbonExclusion(track);
  const result=artistiTerraceModel(WORLD,site,{clear,avoid,blocked});
  if(result){expect(result).toEqual(model);retained++;}
 }
 expect(retained).toBe(20);
});
it('the shared renderer indexes one interpretation and removes duplicate generic furniture',()=>{
 const ctx=vi.spyOn(HTMLCanvasElement.prototype,'getContext').mockImplementation(
  (()=>new Proxy({}, {get:(o,key)=>key==='measureText'?()=>({width:80}):Reflect.has(o,key)?Reflect.get(o,key):()=>{}})) as typeof HTMLCanvasElement.prototype.getContext);
 const full=new StreetLifeLayer();
 try{
  const layer=full as unknown as {near:(view:{x:number;z:number},r:number,n:number)=>{id:string}[];outdoorCafes:{sites:{id:string}[]}};
  const ids=layer.near(site,25,150).map(m=>m.id);
  expect(ids.filter(id=>id==='artisti-terrace-review')).toHaveLength(1);
  expect(layer.outdoorCafes.sites.some(s=>s.id===site.id)).toBe(false);
 }finally{full.dispose();ctx.mockRestore();}
});
