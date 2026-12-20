// @vitest-environment node
import {expect,it} from 'vitest';
import * as T from 'three';
import {WORLD} from '../tiranastreets-november/shared/world.mjs';
import {facadeEdges} from '../tirana-city-source/sourceCore.mjs';
import {MappedBuildingCells} from './MappedBuildingCells';
import {reviewedFrontage} from './reviewedFrontage.mjs';
import {streetTrimUv} from './streetTrimFinish';

const host=WORLD.buildings.find(b=>b.id==='725969177')!;
const edges=facadeEdges(host.p);
const rows=Array.from({length:5},(_,i)=>({y:(i+.52)*3.2}));

it('refinishes only the existing upper balcony front and strip on Bardhyl',()=>{
 const before=reviewedFrontage(host,edges[3],rows,false);
 const after=reviewedFrontage(host,edges[3],rows,true);
 expect(after).toHaveLength(before.length);
 const strip=after.filter(p=>p.surface===6),panel=after.filter(p=>p.surface===5);
 expect(strip).toHaveLength(32);expect(panel).toHaveLength(32);
 expect(panel.every(p=>p.y-p.h/2>3.2)).toBe(true);
 expect(strip.every(p=>p.y-p.h/2>3.2)).toBe(true);
 expect(after.map(({color,surface,...p})=>p)).toEqual(before.map(({color,surface,...p})=>p));
 expect(edges.filter((_,i)=>i!==3).flatMap(e=>reviewedFrontage(host,e,rows,true)).some(p=>p.surface)).toBe(false);
 for (const b of [{...host,id:'other'},{...host,visualHeightSource:'changed'},
   {...host,tags:{...host.tags,'building:material':'metal'}}])
  expect(reviewedFrontage(b,edges[3],rows,true).some(p=>p.surface)).toBe(false);
});

it('preserves the compiled mesh envelope, culling/ordering inputs, glazing and vertex count',()=>{
 const build=(optIn:boolean)=>{
  const wall=new T.MeshStandardMaterial({vertexColors:true}),glass=new T.MeshStandardMaterial();
  const layer=new MappedBuildingCells([host],wall,glass,false,false,true,optIn);
  const group=layer.build([host],true,true);
  try{
   return group.children.map(node=>{
    const m=node as T.Mesh,geo=m.geometry;
    return {name:m.name,idx:Array.from(geo.index?.array??[]),
     pos:Array.from(geo.getAttribute('position').array),n:Array.from(geo.getAttribute('normal').array),
     uv:Array.from(geo.getAttribute('uv').array),color:Array.from(geo.getAttribute('color')?.array??[])};
   });
  }finally{
   group.traverse(o=>{if(o instanceof T.Mesh)o.geometry.dispose();});
   layer.dispose();wall.dispose();glass.dispose();
  }
 };
 const a=build(false),b=build(true);
 expect(a.length).toBe(b.length);
 const trim=b.findIndex(m=>m.name==='Tirana street balconies and window bands');
 expect(trim).toBeGreaterThanOrEqual(0);
 for(let i=0;i<a.length;i++){
  const zero=a[i],one=b[i];
  if(i!==trim){expect(one).toEqual(zero);continue;}
  expect(one.pos).toEqual(zero.pos);expect(one.n).toEqual(zero.n);expect(one.idx).toEqual(zero.idx);
  expect(one.color).not.toEqual(zero.color);
  const marked=one.uv.filter((u,j)=>j%2===0&&u>=256);
  expect(marked.filter(u=>u<384)).toHaveLength(32*6);
  expect(marked.filter(u=>u>=384)).toHaveLength(32*6);
  expect(zero.uv.some((u,j)=>j%2===0&&u>=256)).toBe(false);
 }
 const stale={...host,p:host.p.map(([x,z],i)=>[x+(i===2?.11:0),z])};
 expect(reviewedFrontage(stale,facadeEdges(stale.p)[3],rows,true).some(p=>p.surface)).toBe(false);
 expect(streetTrimUv(5,2,.4)).toEqual([258,.4]);
 expect(streetTrimUv(6,.8,.4)).toEqual([384.8,.4]);
});
