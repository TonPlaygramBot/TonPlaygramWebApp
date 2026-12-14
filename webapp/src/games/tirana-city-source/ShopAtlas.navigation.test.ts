// @vitest-environment node
import {expect,it} from 'vitest';
import {WORLD} from '../tiranastreets-november/shared/world.mjs';
import {WORLD as racing} from '../tiranastreets/shared/world.mjs';
import {observedShops} from '../tirana-street-life/observedShops';
import {retiredShopPlace} from '../tirana-street-life/reviewedRetailSites.mjs';
import {atlasResults,placeIndex} from './streetAtlas.mjs';
import {cityShops,groups,shopDirectory,shopsInView,withShopSearch,savedShopDetails} from './shopDirectory';

for(const [name,world] of [['Tirana 27',WORLD],['Racing',racing]] as const){
 it('finds the actual branch and street in '+name,()=>{
  const data=cityShops(world);
  expect(cityShops(world)).toBe(data);
  const rows=placeIndex(data.shops);
  const search=(q:string)=>atlasResults(null,rows,q,{x:0,z:0});
  expect(search('one dibres')[0]).toMatchObject({name:'One',street:'Rruga e Dibrës',group:'Shopping'});
  expect(search('one dibrës').every(p=>p.name.toLowerCase().startsWith('one'))).toBe(true);
  expect(search('farmaci elbasanit').some(p=>p.name==='Daja')).toBe(true);
  expect(search('kafe don bosko').some(p=>p.name==='Golden Day')).toBe(true);
  expect(search('Otium')[0].name).toBe('Otium');
  const visible=new Set(data.shops.map(p=>p.retail));
  expect(observedShops.filter(p=>!visible.has(p.id))).toEqual([]);
  expect(data.shops.length).toBeGreaterThanOrEqual(3000);
  expect(new Set(data.shops.map(p=>p.street).filter(Boolean)).size).toBeGreaterThanOrEqual(398);
  expect(new Set(data.shops.map(p=>p.group))).toEqual(new Set(groups));
  expect(data.tenants.size).toBe(data.shops.length);
  const point=data.byId.get('retail:node/9544032260')!;
  const stored={id:point.id,name:'My favourite',x:point.x+.001,z:point.z};
  const [restored]=savedShopDetails([stored],data.byId);
  expect(restored).toMatchObject({...stored,street:point.street,group:point.group});
  expect(stored).not.toHaveProperty('group');
 });
}

it('skips missing names, repeated IDs, closed tenants and stale POI positions without merging branches',()=>{
 const shop={id:'node/1',name:'A',kind:'cafe',x:120,z:225,buildingId:'3',yaw:0,width:4};
 const data=shopDirectory([shop,{...shop,id:'arterial/node/1'},{...shop,id:'node/2',name:null},
  {...shop,id:'way/4',x:90},{...shop,id:'node/5',wallPlaque:true}]);
 expect(data.shops).toHaveLength(2);
 expect(data.shops[0].street).toBeUndefined();
 const other={...shop,id:'building:4',name:'B'};
 expect(withShopSearch([shop,{...shop,id:'building:4'},other],data)).toEqual([other,...data.shops]);
 expect(retiredShopPlace({id:'node/6864376011',name:'Vodafone'})).toBe(true);
 expect(retiredShopPlace({id:'node/6864376011',name:'New tenant'})).toBe(false);
 expect(retiredShopPlace({id:'node/9544032260',name:'One'})).toBe(false);
 const sorted=atlasResults(null,placeIndex(data.shops),'A',{x:92,z:225});
 expect(sorted.map(s=>s.x)).toEqual([90,120]);
});

it('preserves nearby results in the list while keeping pins apart and off controls',()=>{
 const data=cityShops(WORLD);
 const shops=Array.from({length:42},(_,i)=>({...data.shops[0],id:String(i),x:40+50*(i%6),z:70+45*Math.floor(i/6)}));
 const view={x:0,z:0,w:360,h:420};
 const {pins,visible}=shopsInView([...shops,{...shops[0],id:'overlap',x:41}],view,360,[shops[1]]);
 expect(visible).toHaveLength(43);
 expect(pins).toHaveLength(18);
 expect(pins).not.toContain(shops[1]);
 for(const p of pins)for(const q of pins)if(p!==q)expect(Math.hypot(p.x-q.x,p.z-q.z)).toBeGreaterThanOrEqual(34);
});
