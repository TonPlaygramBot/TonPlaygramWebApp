import {afterEach,beforeEach,expect,it,vi} from 'vitest';
import * as T from 'three';
import {NEIGHBOURHOOD} from '../tirana-neighbourhood/data.mjs';
import {buildingDetails} from '../tirana-regional-detail/layout';
import {facadeModules} from '../tirana-city-completion/facadeCore.mjs';
import {storefrontOpenings} from '../tirana-street-life/shopWindows.mjs';
import {QUARTER} from './quarterData.mjs';
import {BIG_LONDON_TENANT,mountBigLondonFacade} from './bigLondonFacade';
import {petroMarketRow,petroMarketSteps,petroVjosaBay} from './petroMarketRow.mjs';
import {TabakeveQuarterLayer} from './TabakeveQuarterLayer';

beforeEach(()=>{
 const context=()=>new Proxy({createLinearGradient:()=>({addColorStop(){}})},{
  get:(target,key)=>Reflect.has(target,key)?Reflect.get(target,key):()=>{},
 });
 vi.spyOn(HTMLCanvasElement.prototype,'getContext').mockImplementation(
  context as unknown as typeof HTMLCanvasElement.prototype.getContext);
});
afterEach(()=>vi.restoreAllMocks());

// Sample the actual first visible triangle along a local normal, including
// the glazing, metalwork and the labels from their shared atlas.
function face(group:T.Object3D,x:number,y:number){
 group.updateWorldMatrix(true,true);
 const origin=group.localToWorld(new T.Vector3(x,y,2));
 const ray=new T.Raycaster(origin,new T.Vector3(0,0,-1).transformDirection(group.matrixWorld));
 return ray.intersectObjects(group.children);
}

it('keeps the market lettering and both pulls clear of stiles within the existing facade depth',()=>{
 const shop=QUARTER.storefronts.find(s=>s.id===BIG_LONDON_TENANT)!;
 const materials:T.Material[]=[],textures:T.Texture[]=[];
 const make=(blocked?:()=>boolean)=>mountBigLondonFacade(
  NEIGHBOURHOOD.buildings,[shop],blocked,materials,textures);
 expect(make(()=>true)).toBeNull();
 expect(textures).toHaveLength(0);
 const group=make()!;
 try{
  expect(group.position.x).toBeCloseTo(shop.x+.06*Math.sin(shop.yaw),6);
  expect(group.rotation.y).toBe(shop.yaw);
  const [trim,signs]=group.children as T.Mesh[];
  expect(group.children).toHaveLength(2);
  expect(textures).toHaveLength(1);
  expect(textures[0].image).toMatchObject({width:1024,height:128});
  for(const [x,y,w] of [[-1.72,5.68,6.80],[3.66,2.861,3.65]]){
   for(const t of [-.48,0,.48]){
    const [label,back]=face(group,x+w*t,y);
    expect(label.object).toBe(signs);
    expect(back.object).toBe(trim);
    expect(back.distance-label.distance).toBeCloseTo(.003,4);
   }
  }
  for(const x of [3.58,3.86]){
   const [handle,glass]=face(group,x,1.30);
   expect(handle.object).toBe(trim);
   expect(glass.object).toBe(signs);
  }
  const p=trim.geometry.getAttribute('position');
  for(let i=0;i<p.count;i++)if(p.getY(i)<3)expect(p.getZ(i)).toBeLessThan(.575);
 }finally{
  group.children.forEach(n=>(n as T.Mesh).geometry.dispose());
  [...materials,...textures].forEach(m=>m.dispose());
 }
});

it('seats seven opposite signs and clears the stair rails across the lower two',()=>{
 const layer=new TabakeveQuarterLayer({profile:'street'});
 try{
  const bays=[...petroMarketRow(NEIGHBOURHOOD),petroVjosaBay(NEIGHBOURHOOD)!];
  expect(bays).toHaveLength(7);
  for(const bay of bays){
   const shop=layer.group.getObjectByName(bay.name)!;
   const [trim,board]=shop.children as T.Mesh[];
   const {x,y}=board.position;
   expect(y+bay.y).toBeCloseTo(bay.base+bay.height-.19,5);
   // Sample off the shared triangle diagonal to avoid a duplicate board hit.
   const [label,back]=face(shop,x+.031,y+.017);
   expect(label.object).toBe(board);
   expect(back.object).toBe(trim);
   expect(back.distance-label.distance).toBeCloseTo(.0035,4);
   const upper=bays.find(other=>other.x===bay.x&&other.elevation==='upper'&&other!==bay);
   if(!upper)continue;
   const step=petroMarketSteps(upper)[0];
   board.geometry.computeBoundingBox();
   expect(board.geometry.boundingBox!.min.x+x).toBeGreaterThan(step.x+step.w/2+.044);
  }
 }finally{layer.dispose();}
});

it('reserves both market floors without suppressing the adjoining part of the same wall or an excluded race',()=>{
 const shop=QUARTER.storefronts.find(s=>s.id===BIG_LONDON_TENANT)!;
 const raw=NEIGHBOURHOOD.buildings.find(b=>b.id===shop.buildingId);
 const host={...raw,h:6.4};
 const street=new TabakeveQuarterLayer({profile:'street'});
 const race=new TabakeveQuarterLayer({profile:'fps',track:{width:9,points:[
  {x:shop.x-15,z:shop.z},{x:shop.x+15,z:shop.z}
 ]}});
 try{
  const original=storefrontOpenings([shop]);
  const clearance=street.shopClearance(original);
  const nx=Math.sin(shop.yaw),nz=Math.cos(shop.yaw);
  const overlaps=(p:{x:number;z:number;yaw:number})=>clearance.upper!(
   host.id,p.x,p.z,Math.sin(p.yaw),Math.cos(p.yaw),1.8);
  expect(clearance(host.id,shop.x+5*nz,shop.z-5*nx,nx,nz,.5)).toBe(true);
  expect(clearance(host.id,shop.x+9*nz,shop.z-9*nx,nx,nz,.5)).toBe(false);
  expect(clearance('nearby',shop.x,shop.z,nx,nz,1)).toBe(false);
  expect(clearance(host.id,shop.x,shop.z,-nx,-nz,1)).toBe(false);
  const parts=(reservation:typeof original)=>buildingDetails(host,reservation)
   .filter(p=>['ac','window','balcony'].includes(p.model));
  const before=parts(original),after=parts(clearance);
  expect(before.filter(overlaps).map(p=>p.model)).toEqual(expect.arrayContaining(['ac','window','balcony']));
  expect(after.filter(overlaps)).toEqual([]);
  expect(after).toEqual(before.filter(p=>!overlaps(p)));
  expect(after.some(p=>Math.abs(p.yaw-shop.yaw)<.001)).toBe(true);
  const kits=(reservation:typeof original)=>facadeModules(host,{allowEstimatedHeight:true,overlapsShop:reservation});
  expect(kits(original).some(overlaps)).toBe(true);
  expect(kits(clearance).some(overlaps)).toBe(false);
  expect(race.ownsBigLondon).toBe(false);
  expect(race.shopClearance(original)).toBe(original);
 }finally{race.dispose();street.dispose();}
});
