import {expect,it,vi} from 'vitest';
import {signSlots} from './NineShopFinish';
import {elbasanBays} from './elbasanBays';
import {finishShop,paintShopFace,type ShopFace} from './ReviewedShopFinish';
import {buildStreetModel,type StreetPart} from './streetModels.mjs';
import {arterialFrontageModel} from './arterialFrontageModel.mjs';
import {LOCAL_SHOPS} from './districtShops.mjs';
import {STREET_LIFE} from './registry.mjs';
import {ADDITIONAL_COMMERCIAL_FRONTAGES} from './additionalCommercialFrontages.mjs';
import {reviewedRetailSites} from './reviewedRetailSites.mjs';

function draw(face:ShopFace){
  const fillRect=vi.fn(),fillText=vi.fn(),arc=vi.fn();
  const ctx=new Proxy({fillRect,fillText,arc,measureText:(s:string)=>({width:15*s.length})},{
    get:(target,key)=>Reflect.has(target,key)?Reflect.get(target,key):()=>{}
  });
  paintShopFace(ctx as unknown as CanvasRenderingContext2D,256,48,face);
  return {fillRect,fillText,arc};
}

it('keeps the two panels on host 788695898 distinct and confines cladding to one logical tile',()=>{
 const [food,cafe]=elbasanBays.filter(row=>row.host==='788695898').map(row=>{
   const site={...row,buildingId:row.host,kind:'cafe'};
   const model={...buildStreetModel(site,'storefront'),parts:[] as StreetPart[]};
   finishShop(site,model,true);
   expect(model.parts).toHaveLength(2);
   return draw(model.signs[0]);
 });
 expect(food.fillText.mock.calls.map(args=>args[0])).toEqual(['KFC']);
 expect(food.fillRect).toHaveBeenCalledTimes(5);
 for(const [x,y,w,h] of food.fillRect.mock.calls){
   expect(x).toBeGreaterThanOrEqual(256);
   expect(x+w).toBeLessThanOrEqual(512);
   expect([y,h]).toEqual([48,48]);
 }
 expect(cafe.fillRect).not.toHaveBeenCalled();
 expect(cafe.fillText.mock.calls.map(args=>args[0])).toEqual(['EUROPA CAFFE','SINCE 1920']);
});

it('preserves tenant names and door geometry while drawing dated branch wording',()=>{
 const sites=reviewedRetailSites([...STREET_LIFE.storefronts,...ADDITIONAL_COMMERCIAL_FRONTAGES]);
 for(const row of elbasanBays.filter(b=>b.host!=='788695898')){
   const shop=sites.find(site=>site.id===row.id);
   const district=LOCAL_SHOPS.find(site=>site.id===row.id);
   const model=shop?buildStreetModel(shop,'storefront'):arterialFrontageModel(district!);
   const glass=()=>model.parts.filter(p=>p.shape==='glass'||p.shopGlass).map(p=>[...p.p,...p.s]);
   const before=glass();
   const site=shop??district!;
   finishShop(site,model);
   expect(glass()).toEqual(before);
   expect(site.name).toBe(row.name);
   const ink=draw(model.signs[0]);
   const texts=ink.fillText.mock.calls.map(args=>args[0]);
   if(row.name==='Artisti'){
     expect(texts).toEqual(['24 H','Artisti']);
     expect(ink.arc).toHaveBeenCalledTimes(1);
   }else if(row.name==='Vjola')expect(texts).toEqual(['FARMACI','VIOLA']);
   else expect(texts).toEqual(['SOPHIE CAFFE']);
 }
});

it('reserves double-width lettering for the eight pedestrian bays without replacing the trade caption',()=>{
 const sites=[...STREET_LIFE.storefronts,...ADDITIONAL_COMMERCIAL_FRONTAGES]
   .filter(s=>s.street==='Kalaja e Tiranës'||s.street==='Shëtitorja Murat Toptani');
 expect(sites).toHaveLength(8);
 for(const site of sites){
   const model=buildStreetModel(site,'storefront');
   const caption=site.kind==='restaurant'?'RESTORANT':'KAFE';
   const face=Object.assign(model.signs[0],{caption,frontage:true});
   finishShop(site,model);
   const tiles=signSlots([face,{caption}],16);
   expect(tiles.cells.map(cell=>cell.span)).toEqual([2,1]);
   expect(draw(face).fillText.mock.calls.map(args=>args[0])).toEqual([site.name,caption]);
 }
});
