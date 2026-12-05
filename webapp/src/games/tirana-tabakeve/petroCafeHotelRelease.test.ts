// @vitest-environment jsdom
import {StreetLifeLayer} from '../tirana-street-life/StreetLifeLayer';
import {expect,it,vi} from 'vitest';
import {TabakeveQuarterLayer} from './TabakeveQuarterLayer';
import {PIK_LOTI_ID,PIK_LOTI_UPPER_ID,pikLotiUpperParts} from './pikLotiVolume.mjs';
import {WORLD as STREET} from '../tiranastreets-november/shared/world.mjs';
import {WORLD as RACING} from '../tiranastreets/shared/world.mjs';
import {mottaGardenModels} from '../tirana-street-life/mottaGarden.mjs';
import {pointInUrbanBounds} from '../tiranastreets/shared/urbanBounds.mjs';
import {clearStreetPoint} from '../tiranastreets/shared/streetSafety.mjs';
import {ribbonExclusion} from '../tirana-street-detail/roadDetailCore.mjs';
import {makeTrack, TRACKS} from '../kartroyale/simulation.mjs';

const clear=(p:{x:number;z:number},r:number)=>pointInUrbanBounds(p,r)&&clearStreetPoint(p,r);
it('preserves each underlying hotel footprint and mounts one reviewed facade in each profile',()=>{
 for(const world of [STREET,RACING]){
  const base=world.buildings.filter(b=>String(b.id)===PIK_LOTI_ID);
  const parts=world.buildings.filter(b=>String(b.id)===PIK_LOTI_UPPER_ID);
  expect(base).toHaveLength(1);expect(parts).toHaveLength(1);
  expect(base[0].h).toBe(3.2);expect(parts[0].minHeight).toBe(base[0].h);
  expect(parts[0].h).toBe(12.38);
  expect(pikLotiUpperParts(world.buildings)).toEqual([]);
 }
 const context=vi.spyOn(HTMLCanvasElement.prototype,'getContext').mockImplementation(
  (()=>new Proxy({}, {get:(o,key)=>Reflect.has(o,key)?Reflect.get(o,key):()=>{}})) as typeof HTMLCanvasElement.prototype.getContext);
 const street=new TabakeveQuarterLayer({profile:'street'});
 const racing=new TabakeveQuarterLayer({profile:'fps'});
 try{
  for(const layer of [street,racing]){
   const name='Hotel Pik Loti — reviewed exterior',c=layer.group.getObjectByName(name)!;
   expect(c.children.length).toBe(2);
   expect(layer.group.children.filter(n=>n.name===name)).toHaveLength(1);
   layer.update(0,c.position,true);expect(c.visible).toBe(true);
   layer.update(1,{x:c.position.x+240,z:c.position.z},true);expect(c.visible).toBe(false);
  }
 } finally {street.dispose();racing.dispose();context.mockRestore();}
});

it('retains all four cafe bays and their shared awning under every active route exclusion',()=>{
 const models=mottaGardenModels(RACING,{clear});
 expect(models.filter(m=>m.id.startsWith('motta-garden-review/'))).toHaveLength(4);
 expect(models.filter(m=>m.id.startsWith('motta-garden-awning/'))).toHaveLength(1);
 expect(TRACKS).toHaveLength(20);
 for(const spec of TRACKS){
  const route=makeTrack(spec.id);
  if(!route)throw Error('No track '+spec.id);
  const blocked=ribbonExclusion(route);
  expect(mottaGardenModels(RACING,{clear,blocked})).toEqual(models);
  expect(blocked(759,227,5)).toBe(false);
 }
 const chosen=models[0];
 expect(mottaGardenModels(RACING,{clear,blocked:(x,z,r)=>Math.hypot(x-chosen.x,z-chosen.z)<r+.4})
  .some(m=>m.id===chosen.id)).toBe(false);
});

it('the full shared street renderer indexes the four terrace tables and one canopy exactly once',()=>{
 const context=vi.spyOn(HTMLCanvasElement.prototype,'getContext').mockImplementation(
  (()=>new Proxy({}, {get:(o,key)=>key==='measureText'?()=>({width:80}):Reflect.has(o,key)?Reflect.get(o,key):()=>{}})) as typeof HTMLCanvasElement.prototype.getContext);
 const models=mottaGardenModels(RACING,{clear});
 const layer=new StreetLifeLayer();
 try{
  const indexed=(layer as unknown as {near:(v:{x:number;z:number},r:number,n:number)=>{id:string}[]}).near(models[2],20,200);
  const added=indexed.filter(model=>model.id.startsWith('motta-garden-'));
  expect(added).toHaveLength(5);
  expect(new Set(added.map(model=>model.id)).size).toBe(5);
 }finally{layer.dispose();context.mockRestore();}
});
