// @vitest-environment jsdom
import {expect,it,vi} from 'vitest';
import {ImageLoader} from 'three';
import {NEIGHBOURHOOD} from '../tirana-neighbourhood/data.mjs';
import {MARKET_FRONTAGE_WIDTHS} from '../tirana-neighbourhood/marketFrontagesData.mjs';
import {withVerifiedNeighbourhoodStorefront} from '../tirana-neighbourhood/verifiedStorefrontAnchors.mjs';
import {pointInUrbanBounds} from '../tiranastreets/shared/urbanBounds.mjs';
import {DimensionalSigns} from './DimensionalSigns';
import {StreetLifeLayer} from './StreetLifeLayer';
import {ARTERIAL_FRONTAGES} from './arterialFrontageData.mjs';
import {LOCAL_SHOPS} from './districtShops.mjs';
import {arterialFrontageModel} from './arterialFrontageModel.mjs';
import {reviewedRetailSites} from './reviewedRetailSites.mjs';
import {eastSigns} from './eastSigns';
import {lanaBays} from './lanaBays';
import {elbasanBays} from './elbasanBays';
import {branchSigns} from './branchSigns';
import {observedShops} from './observedShops';
import {boardScale,finishShop,observedAt,type ShopFace} from './ReviewedShopFinish';
import {signSlots} from './NineShopFinish';

it('rejects stale evidence even if a shop or another branch has the same name',()=>{
 for(const row of observedShops){
  const site={...row,buildingId:row.host};
  expect(observedAt(site)).toBe(row);
  for(const patch of [{id:'other'},{buildingId:'other'},{name:'other'},{x:row.x+.05},
    {z:row.z+.02},{yaw:row.yaw+Math.PI},{width:row.width-.1}]){
   expect(observedAt({...site,...patch})).toBeUndefined();
  }
 }
});

it('fits the arterial boards without extending uprights beyond the existing frame or duplicating western trim',()=>{
 const sites=reviewedRetailSites(ARTERIAL_FRONTAGES.concat(LOCAL_SHOPS)).filter(s=>pointInUrbanBounds(s,4));
 let trimmed=0,fitted=0;
 const streets=new Set<string>();
 for(const site of sites){
  const model=arterialFrontageModel(site);
  const previous=model.trim?.length??0;
  const openings=model.parts.filter(p=>p.shopGlass).map(p=>[...p.p,...p.s]);
  finishShop(site,model);
  const sign:ShopFace|undefined=model.signs[0];
  if(site.name){
   expect(sign?.fitted,site.id).toBe(true);
   const [w,h]=sign!.s;
   expect(boardScale(sign!.s)*w/(256*.95)).toBeCloseTo(h/(48*.94),8);
   fitted++;
   if(site.street)streets.add(site.street);
  }
  const extra=model.trim?.slice(previous)??[];
  const western=site.street==='Rruga Myslym Shyri'||site.street==='Rruga e Kavajës';
  expect(extra.length,site.id).toBe(western?0:8);
  if(extra.length){
   trimmed++;
   for(const part of extra){
    const [x,y,z]=part.p,[w,,d]=part.s;
    if(Math.abs(x)+w/2>site.width/2||z+d/2>.15001)throw Error('Out of bay '+site.id);
    if(y<2.4&&Math.abs(Math.abs(x)-.117*site.width)>.001)throw Error('Off jamb '+site.id);
   }
  }
  expect(model.parts.filter(p=>p.shopGlass).map(p=>[...p.p,...p.s])).toEqual(openings);
 }
 expect([sites.length,trimmed,fitted,streets.size]).toEqual([693,633,423,144]);
});

it('gives both reviewed and Nine Storey faces independent cells in one atlas',()=>{
 const faces=[{},...observedShops.map(observed=>({observed})),{arcade:'nine'},{}];
 const columns=16,{cells,rows}=signSlots(faces,columns);
 const used=new Set<number>();
 for(const [index,{slot,span}] of cells.entries()){
  expect(span).toBe(index===0||index===faces.length-1?1:2);
  expect(slot%columns+span).toBeLessThanOrEqual(columns);
  for(let x=0;x<span;x++)for(let y=0;y<span;y++){
   const pos=slot+x+y*columns;
   expect(used.has(pos)).toBe(false);
   expect(pos).toBeLessThan(columns*rows);
   used.add(pos);
  }
 }
});

type LayerIndex={
 near:(p:{x:number;z:number},r:number,n:number)=>{id:string;signs:ShopFace[]}[];
 nearArterial?:LayerIndex['near'];
 cells:{span:number}[];
 atlas:{image:HTMLCanvasElement};
};
it('emits each observed sign once across street, kit, district and regional market render paths',()=>{
 const canvas=vi.spyOn(HTMLCanvasElement.prototype,'getContext').mockImplementation(
  (()=>new Proxy({}, {get:(obj,key)=>key==='measureText'?()=>({width:88}):Reflect.has(obj,key)?Reflect.get(obj,key):()=>{}})) as unknown as typeof HTMLCanvasElement.prototype.getContext);
 vi.stubGlobal('Path2D',class {});
 const images=vi.spyOn(ImageLoader.prototype,'load').mockImplementation(()=>new Image());
 const layers:StreetLifeLayer[]=[];
 try{
  const storefronts=reviewedRetailSites(NEIGHBOURHOOD.storefronts).map(withVerifiedNeighbourhoodStorefront);
  layers.push(new StreetLifeLayer());
  layers.push(new StreetLifeLayer({storefronts,stops:[],fuel:[],advertising:[]},{},true,false,MARKET_FRONTAGE_WIDTHS));
  const indices=layers as unknown as LayerIndex[];
  const found=new Set<string>();
  for(const layer of indices){
   expect(Math.max(layer.atlas.image.width,layer.atlas.image.height)).toBeLessThanOrEqual(4096);
   for(const row of observedShops){
    const models=[...layer.near(row,2,20),...(layer.nearArterial?.(row,2,20)??[])];
    for(const model of models.filter(m=>m.id===row.id)){
     const faces=model.signs.filter(f=>f.observed===row);
     expect(faces,row.id).toHaveLength(1);
     const [face]=faces;
     expect(face).toMatchObject({text:row.label??row.name,bg:row.bg,fg:row.fg,plain:true});
     expect(layer.cells[face.atlas!].span).toBe(2);
     expect(found.has(row.id)).toBe(false);
     found.add(row.id);
    }
   }
  }
  expect(observedShops.filter(r=>!found.has(r.id)).map(r=>r.name)).toEqual([]);
  expect(observedShops.slice(0,43).every(s=>found.has(s.id))).toBe(true);
  expect(observedShops.slice(43,61).every(s=>found.has(s.id))).toBe(true);
  expect(observedShops.slice(61,78)).toHaveLength(17);
  expect(observedShops.slice(78,91)).toHaveLength(13);
  expect(observedShops.slice(91,106)).toHaveLength(15);
  expect(observedShops.slice(106,116)).toHaveLength(10);
  expect(observedShops.slice(116,126)).toHaveLength(10);
  expect(observedShops.slice(126,138)).toHaveLength(12);
  expect(observedShops.slice(138)).toEqual([...lanaBays,...eastSigns,...elbasanBays,...branchSigns]);
  expect(found.size).toBe(138+lanaBays.length+eastSigns.length+elbasanBays.length+branchSigns.length);
 }finally{
  for(const layer of layers)layer.dispose();
  images.mockRestore();canvas.mockRestore();vi.unstubAllGlobals();
 }
},90000);

it('gives each recovered market one facade while retaining standalone produce and supermarket stalls',async()=>{
 const {marketStallSites}=await import('../tirana-east/EasternDistricts');
 const {EAST}=await import('../tirana-east/data.mjs');
 const markets=reviewedRetailSites([...NEIGHBOURHOOD.storefronts,...EAST.storefronts])
  .filter(s=>['supermarket','convenience','greengrocer','marketplace'].includes(s.shop||s.kind));
 const stalls=marketStallSites();
 const ids=new Set(stalls.map(s=>s.id));
 expect(ids.has('node/10860326973')).toBe(false);
 expect(stalls.length).toBeGreaterThan(0);
 expect(markets.filter(s=>MARKET_FRONTAGE_WIDTHS.has(s.id)).length).toBeGreaterThan(280);
 for(const site of markets)expect(ids.has(site.id),site.id).toBe(!MARKET_FRONTAGE_WIDTHS.has(site.id));
},60000);


it('leaves the verified branch lettering unobscured and keeps raised signs on other branches',()=>{
 const relief=new DimensionalSigns();
 try{
  const sites=(relief as unknown as {sites:{id:string;brand:string}[]}).sites;
  const ids=new Set(sites.map(site=>site.id));
  expect(ids.has('node/11541727690')).toBe(false);
  expect(ids.has('node/4477201915')).toBe(false);
  expect(sites.some(site=>site.brand==='big-market')).toBe(true);
  expect(sites.some(site=>site.brand==='sophie')).toBe(true);
 }finally{relief.dispose();}
});
