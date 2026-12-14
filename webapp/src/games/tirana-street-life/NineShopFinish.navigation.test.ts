import {expect,it} from 'vitest';
import {WORLD} from '../tiranastreets/shared/world.mjs';
import {WORLD as november} from '../tiranastreets-november/shared/world.mjs';
import {STREET_LIFE} from './registry.mjs';
import {ADDITIONAL_COMMERCIAL_FRONTAGES} from './additionalCommercialFrontages.mjs';
import {nineShops} from './nineShops';
import {nineFrontages} from './nineFrontages.mjs';
import {finishNineShop,signSlots,type NineSign} from './NineShopFinish';
import {awningPlan} from './awningPlan';
import {buildStreetModel,type StreetPart} from './streetModels.mjs';
import {storefrontOpenings,windowPlan} from './shopWindows.mjs';
import {containsPoint} from '../tirana-landmarks/nativeLocations.mjs';
import {segmentDistance} from '../tirana-city-source/sourceCore.mjs';

const shops=nineShops();
it('keeps all seven new ground-floor businesses clear of other walls and roads in both cities',()=>{
 expect(shops.map(s=>s.name)).toEqual(['Armir Farma','Harli','Pastrim kimik','Dua','Europa Caffe','Tirana Bank','Rozafa Tuna','Alliverishi']);
 expect(nineFrontages(november,STREET_LIFE.storefronts)).toEqual(shops);
 expect(nineFrontages(WORLD,shops)).toEqual([]);
 expect(nineFrontages({buildings:[]},[])).toEqual([]);
 const bays=shops.filter(s=>s.kind!=='building-sign');
 expect(bays).toHaveLength(7);
 const mask=storefrontOpenings(bays),excluded=storefrontOpenings(bays,()=>true);
 const buildings=WORLD.buildings.filter(b=>Math.hypot(b.p[0][0]-300,b.p[0][1]+200)<240);
 const roads=WORLD.roads.filter(r=>!r.walk&&!r.bridge&&!r.tunnel&&Math.hypot(r.a[0]-300,r.a[1]+200)<350);
 for(const f of bays){
  const c=Math.cos(f.yaw),s=Math.sin(f.yaw);
  expect(mask(f.buildingId,f.x,f.z,s,c,1)).toBe(true);
  expect(excluded(f.buildingId,f.x,f.z,s,c,1)).toBe(false);
  expect(Math.hypot(f.x-f.point[0],f.z-f.point[1])).toBeLessThan(6.3);
  for(const t of [-.5,-.25,0,.25,.5]){
   const x=f.x+c*t*f.width+s*.35,z=f.z-s*t*f.width+c*.35;
   expect(buildings.filter(b=>containsPoint(x,z,b.p)).map(b=>b.id),f.name).toEqual([]);
   expect(roads.filter(r=>segmentDistance(x,z,r.a,r.b)<r.w/2).map(r=>r.name),f.name).toEqual([]);
  }
 }
});

it('reserves the entire display, never the adjacent door, and keeps the street budgets',()=>{
 const all=[...shops,...STREET_LIFE.storefronts,...ADDITIONAL_COMMERCIAL_FRONTAGES];
 const sites=all.filter(s=>s.x>150&&s.x<450&&s.z>-370&&s.z<0);
 const finished:string[]=[];
 for(const f of sites){
  const model=buildStreetModel(f,'storefront');
  const opening=windowPlan(f,model.parts);
  const cover=awningPlan(model,f);
  const trim:StreetPart[]=[];
  finishNineShop(f,{...model,trim,cover});
  if(!trim.length)continue;
  finished.push(f.name);
  expect(opening,f.name).toBeDefined();
  expect(windowPlan(f,model.parts)).toEqual(opening);
  expect((model.signs[0] as NineSign).arcade).toBe(f.shop||f.kind);
  expect(trim.length).toBeLessThanOrEqual(20);
  for(const piece of trim){
   expect(Math.abs(piece.p[0])+piece.s[0]/2).toBeLessThanOrEqual(f.width/2+.001);
   expect(piece.p[2]+piece.s[2]/2).toBeLessThan(.42);
  }
 }
 expect(finished).toEqual(expect.arrayContaining([...shops.filter(s=>s.kind!=='building-sign').map(s=>s.name),'Big ekspres','Mon Cheri','Sophie','Dorgen','PizzArte','Fonex']));
 expect(new Set(finished).size).toBeGreaterThan(32);
});

it('ignores replaced hosts and suppresses a new bay when the base map gains another shop there',()=>{
 const s=shops[0],trim:StreetPart[]=[];
 const model=buildStreetModel(s,'storefront');
 finishNineShop({...s,buildingId:'replacement'},{...model,trim});
 expect(trim).toEqual([]);
 expect(nineFrontages(WORLD,[{...s,id:'another-tenant'}])).toEqual(shops.slice(1));
 expect(nineFrontages(WORLD,[{...s,id:'commercial-frontage/'+s.id}])).toEqual(shops.slice(1));
});


it('retains a high sign only where the service lane overlaps Rozafa’s second location',()=>{
 const s=shops.find(s=>s.name==='Rozafa Tuna')!;
 expect(s.kind).toBe('building-sign');
 const model=buildStreetModel(s,'storefront');
 finishNineShop(s,model);
 expect(windowPlan(s,model.parts)).toBeUndefined();
 expect(awningPlan(model,s)).toBeUndefined();
 expect(model.signs).toHaveLength(1);
 expect(model.parts).toHaveLength(1);
 for(const part of [...model.parts,...model.signs])expect(part.p[1]-part.s[1]/2).toBeGreaterThan(3.5);
});

it('keeps double-resolution lettering disjoint in odd and even atlas widths',()=>{
 for(const columns of [8,9,15,16]){
  const faces=Array.from({length:1832},(_,i)=>i%48?{}:{arcade:'cafe'});
  const {cells,rows}=signSlots(faces,columns);
  const used=new Set<number>();
  cells.forEach(({slot,span},i)=>{
   expect(span).toBe(i%48?1:2);
   expect(slot%columns+span).toBeLessThanOrEqual(columns);
   for(let y=0;y<span;y++)for(let x=0;x<span;x++){
    const pixel=slot+y*columns+x;
    expect(pixel).toBeLessThan(rows*columns);
    expect(used.has(pixel)).toBe(false);
    used.add(pixel);
   }
  });
 }
});
