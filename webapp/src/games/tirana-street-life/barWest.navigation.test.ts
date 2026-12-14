// @vitest-environment jsdom
import {expect,it,vi} from 'vitest';
import {InstancedMesh,Matrix4} from 'three';
import {StreetLifeLayer} from './StreetLifeLayer';
import {BUSINESS_SIGNS} from '../tirana-city-source/businessSignRegistry.mjs';
import {BUSINESS_SITES} from '../tirana-city-source/businessSites.mjs';
import {DimensionalSigns} from './DimensionalSigns';
import {createWestTerrace} from './BarWestTerrace';
import {finishes} from './westFabric';
import {BAR_WEST_ID,boulevardStorefronts,TOWER_SUSHI,WEST_TABLES} from './boulevardBusinesses.mjs';
import {buildStreetModel,type StreetModel} from './streetModels.mjs';
import {CANOPY_TREES} from './canopyRegistry.mjs';
import {WORLD} from '../tiranastreets/shared/world.mjs';
import {clearStreetPoint,segmentsDistance} from '../tiranastreets/shared/streetSafety.mjs';
import {ribbonExclusion} from '../tirana-street-detail/roadDetailCore.mjs';
import {makeTrack,TRACKS} from '../kartroyale/simulation.mjs';

const [west]=boulevardStorefronts([]);
const fromLocal=(x:number,z:number)=>({
 x:west.x+Math.cos(west.yaw)*x+Math.sin(west.yaw)*z,
 z:west.z-Math.sin(west.yaw)*x+Math.cos(west.yaw)*z
});

it('protects the pavilion entrance and terrace aisle in both LODs',()=>{
 const model=buildStreetModel(west,'storefront');
 expect(model.signs).toHaveLength(1);
 const [face]=model.signs;
 expect(face.westMark).toBe(true);
 expect(model.parts.length).toBeLessThan(135);
 const terrace=createWestTerrace();
 try{
  const g=terrace.geometry;
  expect(g.index!.count/3).toBeLessThan(10000);
  expect(g.groups).toHaveLength(0);
  expect(g.attributes.color.count).toBe(g.attributes.position.count);
  g.computeBoundingBox();
  const {min,max}=g.boundingBox!;
  expect(Math.max(-min.x,max.x)).toBeLessThan(west.width/2);
  expect(max.z).toBeLessThan(7.5);
  expect(max.y).toBeLessThan(face.p[1]-face.s[1]/2);
  const p=g.attributes.position;
  for(let i=0;i<p.count;i++){
   const x=p.getX(i),y=p.getY(i),z=p.getZ(i);
   if(y>1.9||y<.01||z<.4)continue;
   if(Math.abs(x)<.65)throw new Error('Blocked entrance');
  }
  for(const part of model.parts.filter(p=>p.westFurniture)){
   const [x,y,z]=part.p,[w,h,d]=part.s;
   if(y-h/2<1.9)expect(Math.abs(x)-w/2).toBeGreaterThan(.65);
   const scale=part.shape==='box'?.5:1;
   expect(Math.abs(x)+w*scale).toBeLessThan(west.width/2);
   expect(z+d*scale).toBeLessThan(7.5);
  }
  const seats=terrace.children[0] as InstancedMesh;
  expect(seats.count*2).toBe(WEST_TABLES.length);
  seats.geometry.computeBoundingBox();
  const matrix=new Matrix4();
  for(let i=0;i<seats.count;i++){
   seats.getMatrixAt(i,matrix);
   const box=seats.geometry.boundingBox!.clone().applyMatrix4(matrix);
   expect(box.min.x>.65||box.max.x<-.65).toBe(true);
   expect(box.max.z).toBeLessThan(7.5);
   const center=(box.max.z+box.min.z)/2;
   expect(center).toBeCloseTo(WEST_TABLES[i*2].z,1);
  }
 }finally{terrace.geometry.dispose();terrace.material.dispose();}
});

it('leaves the path to the tower, cycleway, mapped trees and park crosswalk open',()=>{
 const corners=[[-4.6,-2.3],[4.6,-2.3],[4.6,7.5],[-4.6,7.5]].map(([x,z])=>{
   const p=fromLocal(x,z);
   expect(clearStreetPoint(p,.2)).toBe(true);
   return [p.x,p.z];
 });
 for(const road of WORLD.roads){
  if(Math.min(road.a[0],road.b[0])>85||Math.max(road.a[0],road.b[0])<40||
     Math.min(road.a[1],road.b[1])>540||Math.max(road.a[1],road.b[1])<495)continue;
  for(const [i,a] of corners.entries())
   expect(segmentsDistance(a,corners[(i+1)%4],road.a,road.b)).toBeGreaterThan(road.w/2+.2);
 }
 for(const tree of CANOPY_TREES)if(Math.hypot(tree.x-west.x,tree.z-west.z)<11){
   const dx=tree.x-west.x,dz=tree.z-west.z;
   const x=dx*Math.cos(west.yaw)-dz*Math.sin(west.yaw),z=dx*Math.sin(west.yaw)+dz*Math.cos(west.yaw);
   expect(Math.abs(x)>5.2||z<-2.9||z>8.1).toBe(true);
 }
});

it('uses one local atlas and one instanced seating draw for all twelve tables',()=>{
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
   expect(mesh.children).toHaveLength(1);
   const seats=mesh.children[0] as InstancedMesh;
   expect(seats.isInstancedMesh).toBe(true);
   expect(seats.material).toBe(mesh.material);
   expect(words).toContain('Çaj mali');
   expect(words).toContain('Limonatë');
   const used=new Set<string>();
   const cells=Object.entries(finishes);
   let curved=0,vertices=0;
   for(const {attributes} of [mesh.geometry,seats.geometry]){
    const {position,uv,normal}=attributes;
    expect(uv.array).toBeInstanceOf(Uint16Array);
    expect(uv.normalized).toBe(true);
    expect(uv.count).toBe(position.count);
    vertices+=position.count;
    for(let i=0;i<uv.count;i++){
     const x=uv.getX(i)*512,y=(1-uv.getY(i))*512;
     const found=cells.find(([, [l,t,w,h]])=>x>=l-.01 && x<=l+w+.01 && y>=t-.01 && y<=t+h+.01);
     if(!found)throw new Error('Texture outside West swatches');
     used.add(found[0]);
     if(found[0]==='cane' && Math.abs(normal.getX(i))>.22)curved++;
    }
   }
   expect(vertices).toBeLessThan(21000);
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
  for(const x of [-4.6,0,4.6])for(const z of [-2.3,0,7.5]){
   const p=fromLocal(x,z);
   expect(blocked(p.x,p.z,.12)).toBe(false);
  }
 }
},20000);

it('mounts once, exchanges distant parasols for a single terrace and releases it on teardown',()=>{
 const ctx=vi.spyOn(HTMLCanvasElement.prototype,'getContext').mockImplementation(
  (()=>new Proxy({}, {get:(o,key)=>key==='measureText'?()=>({width:80}):Reflect.has(o,key)?Reflect.get(o,key):()=>{}})) as unknown as typeof HTMLCanvasElement.prototype.getContext);
 const layer=new StreetLifeLayer();
 const overlay=new StreetLifeLayer({storefronts:[west],stops:[],fuel:[],advertising:[]},{},true);
 try{
  const find=(owner:StreetLifeLayer)=>
   (owner as unknown as {near:(viewer:{x:number;z:number},radius:number,limit:number)=>
    (StreetModel&{display?:{panes:unknown[]}})[]}).near(west,16,48);
  const matches=[...find(layer),...find(overlay)].filter(m=>m.id===BAR_WEST_ID);
  expect(matches).toHaveLength(1);
  expect(matches[0].signs).toHaveLength(1);
  expect(matches[0].display?.panes).toHaveLength(2);
  const sushi=find(layer).filter(m=>m.id===TOWER_SUSHI.id);
  expect(sushi).toHaveLength(1);
  expect(sushi[0].display?.panes).toHaveLength(2);
  expect(sushi[0].signs.map(s=>s.text)).toEqual(['AMO SUSHI']);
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
  const seats=detail.children[0] as InstancedMesh;
  const release=vi.spyOn(seats,'dispose'),pair=vi.spyOn(seats.geometry,'dispose');
  layer.dispose();layer.dispose();
  expect(release).toHaveBeenCalledTimes(1);
  expect(pair).toHaveBeenCalledTimes(1);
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
