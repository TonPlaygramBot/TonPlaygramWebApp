import * as T from 'three';
import {describe,expect,it} from 'vitest';
import {WORLD as race} from '../tiranastreets/shared/world.mjs';
import {WORLD as streets} from '../tiranastreets-november/shared/world.mjs';
import {facadeEdges} from './sourceCore.mjs';
import {WESTERN_FACADE_PROFILES as profiles} from './westernFacadeProfiles.mjs';
import {NEIGHBOURHOOD_REFERENCE_PROFILES,OBSERVED_HEIGHTS} from './neighbourhoodProfiles.mjs';
import {westernFacadeDetails} from './WesternFacadeDetails';
describe('western mapped streetscape',()=>{
 for(const id of ['712391761','1162828946','256326439','659804576','1127816735'])it('fits mapped exterior '+id,()=>{
  const b=race.buildings.find(x=>x.id===id),s=streets.buildings.find(x=>x.id===id),p=profiles[id];
  expect(b).toBeTruthy();
  expect(s?.p).toEqual(b?.p);
  expect(s?.h).toEqual(b?.h);
  expect(OBSERVED_HEIGHTS[id]).toBeUndefined();
  expect(NEIGHBOURHOOD_REFERENCE_PROFILES[id]).toBe(p);
  expect(p.photo).toBeNull();
  const height=p.height??b!.h, edges=facadeEdges(b!.p);
  const layers=new Set<number>();let triangles=0,arrows=0,highest=0;
  const add=(color:number,g:T.BufferGeometry)=>{
   const attr=g.getAttribute('position');
   for(let i=0;i<attr.count;i++)expect(Number.isFinite(attr.getX(i)+attr.getY(i)+attr.getZ(i))).toBe(true);
   triangles+=(g.index?.count??attr.count)/3;
   if(color===0xd3ce92)arrows++;
   layers.add(color);g.dispose();
  };
  expect(westernFacadeDetails(p,edges,height,add,(e,color,u,y,w,h,d,off)=>{
   expect(u-w/2).toBeGreaterThanOrEqual(-.01);
   expect(u+w/2).toBeLessThanOrEqual(e.length+.01);
   expect(y-h/2).toBeGreaterThanOrEqual(0);
   highest=Math.max(highest,y+h/2);
   triangles+=d>.2?12:2;layers.add(color);
  })).toBe(true);
  expect(highest).toBeLessThanOrEqual(height+.03);
  expect(triangles).toBeGreaterThan(200);
  expect(triangles).toBeLessThan(10000);
  expect(layers.size).toBeLessThan(12);
  if(id==='712391761')expect(arrows).toBeGreaterThan(10);
  else expect(arrows).toBe(0);
 });
});

it('mounts original raised Marinaj lettering on the single photographed road-facing roofline',()=>{
 const b=race.buildings.find(x=>x.id==='1162828946')!,p=profiles[b.id],edges=facadeEdges(b.p);
 const front=edges.find(e=>e.length>=20&&e.nx>.5&&e.nz<-.5)!;
 const details:T.Vector3[]=[];
 westernFacadeDetails(p,edges,p.height!, (color,geo)=>{
  if(color===0xf4f2e7){
   const xyz=geo.getAttribute('position');
   for(let i=0;i<xyz.count;i++)details.push(new T.Vector3(xyz.getX(i),xyz.getY(i),xyz.getZ(i)));
  }
  geo.dispose();
 },()=>{});
 expect(details.length).toBeGreaterThan(500);
 expect(details.every(v=>v.y>p.height!-2&&v.y<p.height!)).toBe(true);
 const depth=details.map(v=>(v.x-front.x)*front.nx+(v.z-front.z)*front.nz);
 expect(Math.max(...depth)-Math.min(...depth)).toBeGreaterThan(.11);
 expect(depth.every(x=>x>.22&&x<.44)).toBe(true);
});

it('seats the Kristal Center railing and each support inside the associated balcony slab',()=>{
 const b=streets.buildings.find(x=>x.id==='256326439')!,p=profiles[b.id],edges=facadeEdges(b.p);
 const pieces:{edge:(typeof edges)[number];u:number;y:number;w:number;h:number;d:number;offset:number}[]=[];
 westernFacadeDetails(p,edges,b.h,(_color,geo)=>geo.dispose(),(edge,color,u,y,w,h,d,offset=.04)=>{
   if(color===p.trim)pieces.push({edge,u,y,w,h,d,offset});
 });
 const rails=pieces.filter(x=>x.h===.065&&x.d===.09);
 expect(rails.length).toBeGreaterThan(20);
 const bars=pieces.filter(x=>x.w===.046&&x.d===.045);
 expect(bars).toHaveLength(rails.length*4);
 for(const rail of rails){
   const slab=pieces.filter(x=>x.edge===rail.edge&&x.u===rail.u&&x.d===.55&&x.y<rail.y).at(-1)!;
   const railD=rail.offset+rail.d/2;
   expect(railD).toBeLessThan(slab.offset+slab.d/2);
   const bayBars=bars.filter(x=>x.edge===rail.edge&&Math.abs(x.u-rail.u)<rail.w/2&&Math.abs((x.y+x.h/2)-(rail.y-rail.h/2))<1e-6);
   expect(bayBars).toHaveLength(4);
   for(const bar of bayBars){
     expect(Math.abs(bar.u-rail.u)+bar.w/2).toBeLessThan(rail.w/2);
     expect(bar.y-bar.h/2).toBeLessThan(slab.y+slab.h/2);
     expect(bar.y+bar.h/2).toBeCloseTo(rail.y-rail.h/2,8);
     expect(bar.offset+bar.d/2).toBeCloseTo(railD,8);
   }
 }
});

it('seats every Pallati me Shigjeta balcony cap on a solid apron without enlarging its footprint',()=>{
 const b=streets.buildings.find(x=>x.id==='712391761')!,p=profiles[b.id],edges=facadeEdges(b.p);
 const pieces:{edge:(typeof edges)[number];color:number;u:number;y:number;w:number;h:number;d:number;offset:number}[]=[];
 westernFacadeDetails(p,edges,b.h,(_color,geo)=>geo.dispose(),(edge,color,u,y,w,h,d,offset=.04)=>{
  pieces.push({edge,color,u,y,w,h,d,offset});
 });
 const caps=pieces.filter(x=>x.color===0x525955&&x.h===.09&&x.d===.22);
 const aprons=pieces.filter(x=>x.color===0xb4b3aa&&x.d===.22);
 expect(caps.length).toBeGreaterThan(20);
 expect(aprons).toHaveLength(caps.length);
 for(const cap of caps){
  const slab=pieces.filter(x=>x.edge===cap.edge&&x.u===cap.u&&x.d===.56&&x.y<cap.y).at(-1)!;
  const apron=aprons.find(x=>x.edge===cap.edge&&x.u===cap.u&&x.y<cap.y&&x.y>slab.y)!;
  expect(apron).toBeDefined();
  expect(apron.y-apron.h/2).toBeLessThan(slab.y+slab.h/2);
  expect(apron.y+apron.h/2).toBeGreaterThan(cap.y-cap.h/2);
  expect(apron.offset+apron.d/2).toBeLessThanOrEqual(slab.offset+slab.d/2+1e-8);
  expect(apron.offset+apron.d/2).toBeGreaterThan(cap.offset-cap.d/2);
  expect(cap.offset+cap.d/2).toBeCloseTo(.70,8);
  expect(apron.w).toBe(cap.w);
  expect(apron.w).toBeLessThan(slab.w);
 }
});
