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
it('keeps all ten ground-floor businesses clear of other walls and roads in both cities',()=>{
 expect(shops.map(s=>s.name)).toEqual(['Armir Farma','Harli','Pastrim kimik','Dua','Oriole','Manna','Intesa Sanpaolo','Europa Caffe','Tirana Bank','Rozafa Tuna','Alliverishi']);
 expect(nineFrontages(november,STREET_LIFE.storefronts)).toEqual(shops);
 expect(nineFrontages(WORLD,shops)).toEqual([]);
 expect(nineFrontages({buildings:[]},[])).toEqual([]);
 const bays=shops.filter(s=>s.kind!=='building-sign');
 expect(bays).toHaveLength(10);
 const mask=storefrontOpenings(bays),excluded=storefrontOpenings(bays,()=>true);
 const buildings=WORLD.buildings.filter(b=>Math.hypot(b.p[0][0]-300,b.p[0][1]+200)<240);
 const roads=WORLD.roads.filter(r=>!r.walk&&!r.bridge&&!r.tunnel&&Math.hypot(r.a[0]-300,r.a[1]+200)<350);
 for(const f of bays){
  const c=Math.cos(f.yaw),s=Math.sin(f.yaw);
  expect(mask(f.buildingId,f.x,f.z,s,c,1)).toBe(true);
  expect(excluded(f.buildingId,f.x,f.z,s,c,1)).toBe(false);
  expect(Math.hypot(f.x-f.point[0],f.z-f.point[1])).toBeLessThan(f.id==='node/4568853152'?19.2:6.3);
  for(const t of [-.5,-.25,0,.25,.5]){
   const x=f.x+c*t*f.width+s*.35,z=f.z-s*t*f.width+c*.35;
   expect(buildings.filter(b=>containsPoint(x,z,b.p)&&!b.holes?.some((h:number[][])=>containsPoint(x,z,h))).map(b=>b.id),f.name).toEqual([]);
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


it('fits the connected low shops under their own roof and faces the unbuilt side of each ring',()=>{
 const gallery=WORLD.buildings.find(b=>b.id==='relation/9472591')!;
 const row=shops.filter(s=>s.buildingId===gallery.id);
 expect(row.map(s=>s.name)).toEqual(['Harli','Pastrim kimik','Dua','Oriole','Manna']);
 for(const s of row){
   expect(containsPoint(s.point[0],s.point[1],gallery.p)).toBe(true);
   expect(gallery.holes?.some((r:number[][])=>containsPoint(s.point[0],s.point[1],r))).toBe(false);
   const x=s.x+Math.sin(s.yaw)*.4,z=s.z+Math.cos(s.yaw)*.4;
   expect(containsPoint(x,z,gallery.p)).toBe(s.name==='Pastrim kimik');
   expect(gallery.holes?.some((r:number[][])=>containsPoint(x,z,r))).toBe(s.name==='Pastrim kimik');
   const model=buildStreetModel(s,'storefront');
   const trim:StreetPart[]=[];
   finishNineShop(s,{...model,trim});
   for(const part of [...model.parts,...trim,...model.signs]){
     expect(part.p[1]+part.s[1]/2+.12,s.name).toBeLessThanOrEqual(gallery.h);
   }
 }
 expect(nineFrontages({buildings:[{...gallery,holes:[]}]},[])).toHaveLength(0);
});

it('scopes branch-specific board and window colours to their photographed bays',()=>{
 const stores=[...STREET_LIFE.storefronts,...ADDITIONAL_COMMERCIAL_FRONTAGES,...shops];
 for(const [id,bg] of [['node/7791466843','#2c2d34'],['node/10101347145','#191717'],
    ['node/10101347122','#a97b60'],['commercial-frontage/node/6841201390','#193690'],['node/5590861421','#f5f2ec']]){
  const s=stores.find(f=>f.id===id)!;
  const model=buildStreetModel(s,'storefront');
  finishNineShop(s,model);
  expect(model.signs[0]).toMatchObject({plain:true,bg});
 }
});

it('keeps the cloth below the Harli lettering at both distances and clear of other gallery signs',()=>{
 for(const site of shops.filter(s=>s.lowGallery)){
  const model=buildStreetModel(site,'storefront');
  const cover=awningPlan(model,site);
  if(site.name!=='Harli'){
   expect(cover,site.name).toBeUndefined();
   continue;
  }
  const span=cover!.spans[0],sign=model.signs[0];
  expect(cover!.replace.size).toBe(4);
  expect(span.top).toBeLessThan(sign.p[1]-sign.s[1]/2);
  expect(span.top-span.drop).toBeCloseTo(2.351);
  expect(span.color).toBe(0x672330);
 }
});

it('keeps the PizzArte stonework within its own jambs, with no lamp posts across the frontage',()=>{
 const site=ADDITIONAL_COMMERCIAL_FRONTAGES.find(s=>s.id==='commercial-frontage/node/4568877869')!;
 const model=buildStreetModel(site,'storefront'),trim:StreetPart[]=[];
 finishNineShop(site,{...model,trim});
 const piers=trim.filter(p=>p.color===0xe3dfd6);
 expect(piers).toHaveLength(2);
 expect(piers[0].p[0]).toBe(-piers[1].p[0]);
 for(const p of piers)expect(Math.abs(p.p[0])+p.s[0]/2).toBeCloseTo(site.width/2,4);
 expect(trim.filter(p=>p.color===0xffedcb)).toHaveLength(1);
});

it('gives ONLY Harli a three-leaf glazed display and slim tracks, without changing the existing door, cloth or furniture',()=>{
 const harli=shops.find(s=>s.id==='node/10101347122')!;
 const model=buildStreetModel(harli,'storefront'), trim:StreetPart[]=[];
 const originalParts=structuredClone(model.parts), glass=model.parts.filter(p=>p.shape==='glass')[0];
 const door=model.parts.filter(p=>p.shape==='glass')[1];
 const opening=windowPlan(harli,model.parts);
 const cover=awningPlan(model,harli)!;
 const cloth=structuredClone(cover.spans);
 finishNineShop(harli,{...model,trim,cover});
 expect(model.parts).toEqual(originalParts);
 expect(windowPlan(harli,model.parts)).toEqual(opening);
 expect(cover.spans).toEqual(cloth);
 expect(trim).toHaveLength(6);
 const rails=trim.slice(2);
 expect(rails.filter(p=>p.s[1]===glass.s[1])).toHaveLength(2);
 expect(rails.filter(p=>p.s[0]===glass.s[0])).toHaveLength(2);
 for(const rail of rails){
  expect(rail.shape).toBe('box');
  expect(Math.abs(rail.p[0]-glass.p[0])+rail.s[0]/2).toBeLessThanOrEqual(glass.s[0]/2+1e-6);
  expect(Math.abs(rail.p[1]-glass.p[1])+rail.s[1]/2).toBeLessThanOrEqual(glass.s[1]/2+1e-6);
  expect(rail.p[0]+rail.s[0]/2).toBeLessThan(door.p[0]-door.s[0]/2);
  expect(rail.p[2]+rail.s[2]/2).toBeLessThan(.206+.032/2);
 }
 for(const s of shops.filter(s=>s.lowGallery&&s.id!==harli.id)){
  const other=buildStreetModel(s,'storefront'), trim:StreetPart[]=[];
  const parts=structuredClone(other.parts), cover=awningPlan(other,s);
  finishNineShop(s,{...other,trim,cover});
  expect(other.parts,s.name).toEqual(parts);
  expect(trim,s.name).toHaveLength(2);
 }
 const replacement=buildStreetModel(harli,'storefront'), replacementTrim:StreetPart[]=[];
 replacement.signs[0].text='Replacement cafe';
 finishNineShop({...harli,name:'Replacement cafe'},{...replacement,trim:replacementTrim});
 expect(replacementTrim).toHaveLength(2);
});
