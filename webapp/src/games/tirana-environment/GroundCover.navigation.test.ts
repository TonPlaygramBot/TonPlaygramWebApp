import {expect,it} from 'vitest';
import {roadSurfaceIndex} from './roadSurfaceCore.mjs';
import {polygonHas} from './surfaceCore.mjs';
import {groundCoverGeometry} from './groundCoverGeometry';
import {groundHeight} from '../tirana-east/terrainCore.mjs';
import {WORLD} from '../tiranastreets/shared/world.mjs';

const rect=(a:number,b:number,c:number,d:number)=>[[a,b],[c,b],[c,d],[a,d]];
const has=(parts:number[][][][],x:number,z:number)=>parts.some(rings=>polygonHas([x,z],rings));

it('distinguishes carriageway, paving, and elevated bridges without moving a road',()=>{
 const roads=[{a:[-10,0],b:[10,0],w:4},{a:[-10,9],b:[10,9],w:4,bridge:true}];
 const before=JSON.stringify(roads),outline=[rect(-12,-7,12,12)];
 const grass=roadSurfaceIndex(roads,64,{groundOnly:true,includePaving:true})(outline);
 const plaza=roadSurfaceIndex(roads,64,{groundOnly:true})(outline);
 expect(has(grass,0,0)).toBe(false);
 expect(has(grass,0,3)).toBe(false);
 expect(has(plaza,0,3)).toBe(true);
 expect(has(grass,0,9)).toBe(true);
 expect(has(plaza,0,9)).toBe(true);
 expect(JSON.stringify(roads)).toBe(before);
});

it('clears both Brryli carriageway halves with a one-sided sidewalk',()=>{
 const road={a:[0,-10],b:[0,10],w:8,id:'23822028:0',way:'23822028',
  tags:{'sidewalk:left':'no','sidewalk:right':'separate'}};
 const mask=roadSurfaceIndex([road],64,{groundOnly:true,includePaving:true});
 const outer=rect(-9,-8,9,8);
 for(const outline of [[outer],[outer,rect(7,2,8,3).reverse()]]){
  const grass=mask(outline);
  for(const x of [-5,-2,2,3.9])expect(has(grass,x,0)).toBe(false);
  for(const x of [-7,5])expect(has(grass,x,0)).toBe(true);
 }
});

it('grounds the rendered surface on actual eastern relief and keeps the X/Z outline',()=>{
 const outline=rect(6500,-4100,6520,-4080);
 const geometry=groundCoverGeometry(outline,'grass')!;
 const pos=geometry.getAttribute('position');
 expect(pos.count).toBeGreaterThan(0);
 expect(pos.getY(0)).toBeGreaterThan(300);
 for(let i=0;i<pos.count;i++) {
  const x=pos.getX(i),z=pos.getZ(i);
  expect(x).toBeGreaterThanOrEqual(6500);expect(x).toBeLessThanOrEqual(6520);
  expect(z).toBeGreaterThanOrEqual(-4100);expect(z).toBeLessThanOrEqual(-4080);
  expect(Math.abs(pos.getY(i)-groundHeight(x,z)-.034)).toBeLessThan(.015);
 }
 geometry.dispose();
});

it('clips all active city parks and plazas without secondary draw calls or invalid vertices',()=>{
 let count=0, vertices=0;
 for(const [polygons,kind] of [[WORLD.areas,'plaza'],[WORLD.parks,'grass']] as const) {
  for(const outline of polygons) {
   const geometry=groundCoverGeometry(outline,kind);
   if(!geometry)continue;
   const pos=geometry.getAttribute('position');
   expect(pos.count).toBeGreaterThan(0);
   if(!pos.array.every(Number.isFinite))throw new Error('non-finite ground cover vertex');
   vertices+=pos.count;count++;geometry.dispose();
  }
 }
 expect(count).toBeGreaterThan(100);
 expect(count).toBeLessThanOrEqual(WORLD.areas.length+WORLD.parks.length);
 expect(vertices).toBeLessThan(1_200_000);
 console.info('ground-cover meshes and vertices',count,vertices);
},25_000);
