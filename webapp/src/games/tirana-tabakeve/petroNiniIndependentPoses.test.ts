// @vitest-environment jsdom
import {afterEach, expect, it, vi} from 'vitest';
import {QUARTER} from './quarterData.mjs';
import {petroNiniFrontages} from './petroNiniFrontages.mjs';
import {TabakeveQuarterLayer} from './TabakeveQuarterLayer';

const known=QUARTER.shops.find(s=>s.id==='user-century21-west')!;
const authoredOffice={...known,buildingId:'620369881',x:968,y:6.2,z:235,yaw:-2.9,width:4.2};
const variant=(office=authoredOffice,marketHost='651919189')=>({
 ...QUARTER,
 shops:QUARTER.shops.map(s=>s.id===known.id?office:s),
 storefronts:QUARTER.storefronts.map(s=>s.id==='node/11643279517'?{...s,buildingId:marketHost}:s),
});
const coords=(s:{x:number;y:number;z:number;yaw:number;width:number})=>[s.x,s.y,s.z,s.yaw,s.width];
afterEach(()=>vi.restoreAllMocks());

it('keeps the released authored detail stack visually identical',()=>{
 const result=petroNiniFrontages()!;
 expect(coords(result.bakery)).toEqual([939.9832142893815,1.12,236.62742303218147,-3.058262908444818,3.6]);
 expect(coords(result.office)).toEqual([939.9832142893815,4.68,236.62742303218147,-3.058262908444818,3.85]);
 expect(result.market).toBe(QUARTER.storefronts.find(s=>s.id==='node/11643279517'));
});

it('preserves an independent valid pose on an independently mapped host or the original host',()=>{
 for(const buildingId of [authoredOffice.buildingId,known.buildingId]){
  const q=variant({...authoredOffice,buildingId});
  const result=petroNiniFrontages(q)!;
  expect(result.office.buildingId).toBe(buildingId);
  expect(coords(result.office)).toEqual(coords(authoredOffice));
  expect(result.bakery.x).toBe(939.9832142893815);
  expect(result.market).toBe(q.storefronts.find(s=>s.id==='node/11643279517'));
  expect(result.market.buildingId).toBe('651919189');
 }
});

it('accepts an independent KMY mapping without changing the existing stack',()=>{
 const result=petroNiniFrontages(variant(known))!;
 expect(coords(result.office)).toEqual(coords(petroNiniFrontages()!.office));
 expect(result.market.buildingId).toBe('651919189');
});

it('rejects invalid or opposite-side authored placements instead of opting into the detailed branch',()=>{
 for(const patch of [{buildingId:'unknown'},{x:NaN},{width:0},{buildingId:'443994901'}])
   expect(petroNiniFrontages(variant({...authoredOffice,...patch}))).toBeNull();
});

it('mounts both detailed meshes, not the simple sign fallback, for valid split records',()=>{
 const {shops,storefronts}=QUARTER;
 vi.spyOn(HTMLCanvasElement.prototype,'getContext').mockImplementation(
  (()=>new Proxy({}, {get:(o,key)=>Reflect.has(o,key)?Reflect.get(o,key):()=>{}})) as typeof HTMLCanvasElement.prototype.getContext);
 const q=variant();
 QUARTER.shops=q.shops;
 QUARTER.storefronts=q.storefronts;
 try {
  const layer=new TabakeveQuarterLayer({profile:'street'});
  try {
   const office=layer.group.getObjectByName('CENTURY 21 WEST');
   expect(office?.userData.visualOnly).toBe(true);
   expect(office?.userData.elevation).toBe('upper');
   expect(office?.position.toArray()).toEqual([authoredOffice.x,authoredOffice.y,authoredOffice.z]);
   expect(office?.rotation.y).toBe(authoredOffice.yaw);
   expect(layer.group.getObjectByName('BYREKTORE')?.userData.elevation).toBe('basement');
  }finally{layer.dispose();}
 }finally{Object.assign(QUARTER,{shops,storefronts});}
});

it('mounts six distinct reviewed bays on the street-facing building, only once each',()=>{
 vi.spyOn(HTMLCanvasElement.prototype,'getContext').mockImplementation(
  (()=>new Proxy({}, {get:(o,key)=>Reflect.has(o,key)?Reflect.get(o,key):()=>{}})) as typeof HTMLCanvasElement.prototype.getContext);
 for(const profile of ['street','fps'] as const){
  const layer=new TabakeveQuarterLayer({profile});
  try{
   for(const name of ['BYREKTORE','CENTURY 21 WEST','Celular.al','AKUAREL','WESTERN UNION','SWISS ECO CLEANING']){
    const found:Array<import('three').Object3D>=[];
    layer.group.traverse(o=>{if(o.name===name)found.push(o);});
    expect(found).toHaveLength(1);
    expect(found[0].userData).toMatchObject({buildingId:'651919189',visualOnly:true,approximate:true});
    expect(found[0].children).toHaveLength(2);
   }
  }finally{layer.dispose();}
 }
});
