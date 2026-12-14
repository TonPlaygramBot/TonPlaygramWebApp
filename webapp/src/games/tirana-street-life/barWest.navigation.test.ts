// @vitest-environment jsdom
import {expect,it,vi} from 'vitest';
import type {InstancedMesh} from 'three';
import {StreetLifeLayer} from './StreetLifeLayer';
import {BUSINESS_SIGNS} from '../tirana-city-source/businessSignRegistry.mjs';
import {BUSINESS_SITES} from '../tirana-city-source/businessSites.mjs';
import {DimensionalSigns} from './DimensionalSigns';
import {createWestTerrace} from './BarWestTerrace';
import {finishes} from './westFabric';
import {BAR_WEST_ID,boulevardStorefronts} from './boulevardBusinesses.mjs';
import {buildStreetModel,type StreetModel} from './streetModels.mjs';
import {clearStreetPoint} from '../tiranastreets/shared/streetSafety.mjs';
import {ribbonExclusion} from '../tirana-street-detail/roadDetailCore.mjs';
import {makeTrack,TRACKS} from '../kartroyale/simulation.mjs';

const [west]=boulevardStorefronts([]);
const fromLocal=(x:number,z:number)=>({
 x:west.x+Math.cos(west.yaw)*x+Math.sin(west.yaw)*z,
 z:west.z-Math.sin(west.yaw)*x+Math.cos(west.yaw)*z
});

it('fits the podium bay and protects the central door and the walking path in both LODs',()=>{
 const model=buildStreetModel(west,'storefront');
 expect(model.signs).toHaveLength(1);
 const [face]=model.signs;
 expect(face.westMark).toBe(true);
 expect(model.parts.length).toBeLessThan(45);
 const terrace=createWestTerrace();
 try{
  const g=terrace.geometry;
  expect(g.index!.count/3).toBeLessThan(10000);
  expect(g.groups).toHaveLength(0);
  expect(g.attributes.color.count).toBe(g.attributes.position.count);
  g.computeBoundingBox();
  const {min,max}=g.boundingBox!;
  expect(Math.max(-min.x,max.x)).toBeLessThan(2.4);
  expect(max.z).toBeLessThan(3.05);
  expect(max.y).toBeLessThan(face.p[1]-face.s[1]/2);
  const p=g.attributes.position;
  for(let i=0;i<p.count;i++){
   const x=p.getX(i),y=p.getY(i),z=p.getZ(i);
   if(y>1.9||z<.4)continue;
   if(Math.abs(x)<.65)throw new Error('Blocked entrance');
  }
  for(const part of model.parts.filter(p=>p.westFurniture)){
   const [x,y,z]=part.p,[w,h,d]=part.s;
   if(y-h/2<1.9)expect(Math.abs(x)-w/2).toBeGreaterThan(.65);
   const scale=part.shape==='box'?.5:1;
   expect(Math.abs(x)+w*scale).toBeLessThan(2.4);
   expect(z+d*scale).toBeLessThan(3.05);
  }
  for(const x of [-2.38,-1.21,0,1.21,2.38]){
   for(const z of [.64,1.865,3.03])expect(clearStreetPoint(fromLocal(x,z),.2)).toBe(true);
  }
 }finally{terrace.geometry.dispose();terrace.material.dispose();}
});

it('maps the new curved furniture and café service to a single local atlas with no extra draws',()=>{
 const words:string[]=[];
 vi.stubGlobal('CanvasRenderingContext2D',class {});
 const ctx=vi.spyOn(HTMLCanvasElement.prototype,'getContext').mockImplementation(
  (()=>new Proxy({fillText:(word:string)=>words.push(word)},
    {get:(o,key)=>Reflect.has(o,key)?Reflect.get(o,key):()=>{}})) as unknown as typeof HTMLCanvasElement.prototype.getContext);
 try{
  const mesh=createWestTerrace();
  const texture=mesh.material.map!;
  const release=vi.spyOn(texture,'dispose');
  try{
   expect(texture.image).toBeInstanceOf(HTMLCanvasElement);
   expect(texture.image).toMatchObject({width:512,height:512});
   expect(mesh.material.transparent).toBe(false);
   expect(mesh.children).toHaveLength(0);
   expect(words).toContain('Çaj mali');
   expect(words).toContain('Limonatë');
   const {position,uv,normal}=mesh.geometry.attributes;
   expect(uv.array).toBeInstanceOf(Uint16Array);
   expect(uv.normalized).toBe(true);
   expect(uv.count).toBe(position.count);
   // Every baked finish must actually be on the mesh. The original
   // furniture used 14,328 vertices with positions, normals and colours.
   expect(position.count*40).toBeLessThan(14328*36);
   const used=new Set<string>();
   const cells=Object.entries(finishes);
   let curved=0;
   for(let i=0;i<uv.count;i++){
    const x=uv.getX(i)*512,y=(1-uv.getY(i))*512;
    const found=cells.find(([, [l,t,w,h]])=>x>=l-.01 && x<=l+w+.01 && y>=t-.01 && y<=t+h+.01);
    if(!found)throw new Error('Texture outside West swatches');
    used.add(found[0]);
    if(found[0]==='cane' && Math.abs(normal.getX(i))>.22)curved++;
   }
   expect(used).toEqual(new Set(Object.keys(finishes)));
   expect(curved).toBeGreaterThan(16);
  }finally{mesh.geometry.dispose();mesh.material.dispose();}
  expect(release).toHaveBeenCalledTimes(1);
 }finally{ctx.mockRestore();vi.unstubAllGlobals();}
});

it('keeps the entire West terrace away from every accepted racing ribbon',()=>{
 for(const {id} of TRACKS){
  const track=makeTrack(id);
  if(!track)throw new Error(id);
  const blocked=ribbonExclusion(track);
  if(blocked(west.x,west.z,west.width))continue;
  for(const x of [-2.4,0,2.4])for(const z of [0,3.05]){
   const p=fromLocal(x,z);
   expect(blocked(p.x,p.z,.12)).toBe(false);
  }
 }
},20000);

it('mounts once, exchanges distant parasols for one mesh and releases it on teardown',()=>{
 const ctx=vi.spyOn(HTMLCanvasElement.prototype,'getContext').mockImplementation(
  (()=>new Proxy({}, {get:(o,key)=>key==='measureText'?()=>({width:80}):Reflect.has(o,key)?Reflect.get(o,key):()=>{}})) as unknown as typeof HTMLCanvasElement.prototype.getContext);
 const layer=new StreetLifeLayer();
 const overlay=new StreetLifeLayer({storefronts:[west],stops:[],fuel:[],advertising:[]},{},true);
 try{
  const find=(owner:StreetLifeLayer)=>
   (owner as unknown as {near:(viewer:{x:number;z:number},radius:number,limit:number)=>
    (StreetModel&{display?:{panes:unknown[]}})[]}).near(west,10,48);
  const matches=[...find(layer),...find(overlay)].filter(m=>m.id===BAR_WEST_ID);
  expect(matches).toHaveLength(1);
  expect(matches[0].signs).toHaveLength(1);
  expect(matches[0].display?.panes).toHaveLength(2);
  const parasols=(layer as unknown as {meshes:Map<string,InstancedMesh>}).meshes.get('cone')!;
  const detailed=()=>layer.group.getObjectByName('Tirana:Bar West · terrace') as ReturnType<typeof createWestTerrace>|undefined;
  expect(detailed()).toBeUndefined();
  const middle=fromLocal(0,33);
  layer.update(0,middle,true,true);
  expect(parasols.count).toBe(2);
  expect(detailed()).toBeUndefined();
  layer.update(1,middle,false,true);
  const detail=detailed()!;
  expect(detail.visible).toBe(true);
  expect(parasols.count).toBe(0);
  layer.update(2,middle,true,true);
  expect(detail.visible).toBe(false);
  expect(parasols.count).toBe(2);
  layer.update(3,west,true,true);
  expect(detailed()).toBe(detail);
  expect(detail.visible).toBe(true);
  layer.update(4,fromLocal(0,250),false,true);
  expect(detail.visible).toBe(false);
  const geometry=vi.spyOn(detail.geometry,'dispose'),material=vi.spyOn(detail.material,'dispose');
  layer.dispose();layer.dispose();
  expect(geometry).toHaveBeenCalledTimes(1);
  expect(material).toHaveBeenCalledTimes(1);
 }finally{layer.dispose();overlay.dispose();ctx.mockRestore();}
});

it('aligns the existing OTP panel and raised logo with one Twin Towers north bay',()=>{
 const id='business/node/9124938863:1181044050';
 const matches=BUSINESS_SIGNS.filter(s=>s.id===id);
 expect(matches).toHaveLength(1);
 const [otp]=matches;
 const source=BUSINESS_SITES.sites.find(s=>s.id===id);
 expect(otp.name).toBe(source.name);
 expect(source.mountHeight).toBe(3.15);
 expect(otp).not.toBe(source);
 const dx=otp.x-84.82,dz=otp.z-562.73;
 const c=Math.cos(otp.yaw),s=Math.sin(otp.yaw);
 expect(dx*c-dz*s).toBeCloseTo(10.4);
 expect(dx*s+dz*c).toBeCloseTo(0);
 const [panel]=buildStreetModel(otp,'storefront').signs;
 expect(panel.p[1]+.12).toBeCloseTo(3.08);
 expect(panel.p[2]).toBeCloseTo(.54);
 expect(panel.s.slice(0,2)).toEqual([4.55,.79]);
 const relief=new DimensionalSigns();
 try{
  const raised=(relief as unknown as {sites:{id:string}[]}).sites.filter(s=>s.id===id);
  expect(raised).toHaveLength(1);
  expect(raised[0]).toMatchObject({x:otp.x,z:otp.z,brand:'otp',y:3.08,depth:.61,width:4.55,height:.79});
 }finally{relief.dispose();}
});
