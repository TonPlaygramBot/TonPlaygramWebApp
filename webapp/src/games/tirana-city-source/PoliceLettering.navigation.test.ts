// @vitest-environment node
import {expect,it,vi} from 'vitest';
import * as T from 'three';
import {WORLD as tirana} from '../tiranastreets-november/shared/world.mjs';
import {WORLD as racing} from '../kartroyale/racingWorld.mjs';
import {ReferenceFacades} from './ReferenceFacades';
import {facadeEdges} from './sourceCore.mjs';
import {POLICE_BLUE,policeNameBay} from './PoliceLettering';

it('recesses just the three Career panes behind the trim without duplicating the lettering or materials',()=>{
 const id='361451879';
 const host=tirana.buildings.find(b=>b.id===id)!;
 const edge=policeNameBay(facadeEdges(host.p))!;
 const standard=new ReferenceFacades(tirana,new Set([id]));
 const career=new ReferenceFacades(tirana,new Set([id]),{careerDetail:true});
 const parts=(layer:ReferenceFacades)=>layer.group.children[0].children as T.Mesh<T.BufferGeometry,T.MeshStandardMaterial>[];
 const positions=(layer:ReferenceFacades,color:number)=>parts(layer).find(m=>m.material.color.getHex()===color)!.geometry.getAttribute('position');
 try{
  const palette=(layer:ReferenceFacades)=>parts(layer).map(m=>m.material.color.getHex()).sort();
  expect(palette(career)).toEqual(palette(standard));
  const original=positions(standard,POLICE_BLUE).array,updated=positions(career,POLICE_BLUE).array;
  expect(updated.length).toBe(original.length);
  expect(updated.every((value,i)=>value===original[i])).toBe(true);
  const pane=positions(career,0x28434a);
  const counts=[0,0,0,0];
  for(let i=0;i<pane.count;i++){
   const x=pane.getX(i)-edge.x,z=pane.getZ(i)-edge.z;
   const u=x*edge.nz-z*edge.nx,d=x*edge.nx+z*edge.nz;
   if(Math.abs(u)>edge.length/2||Math.abs(d)>.4)continue;
   expect(d).toBeCloseTo(.04,3);
   counts[(pane.getY(i)>3.3?2:0)+(u>0?1:0)]++;
  }
  // A single pair of triangles per pane. The upper-left field is for the sign.
  expect(counts).toEqual([6,6,0,6]);
 }finally{career.dispose();standard.dispose();}
});

for(const [name,world] of [['Tirana 27',tirana],['Racing',racing]] as const){
 it(name+' keeps the two signs above the right wall and preserves the source footprint',()=>{
  const id='361451879';
  const host=world.buildings.find(b=>b.id===id)!;
  const saved=JSON.stringify(host);
  const e=policeNameBay(facadeEdges(host.p))!;
  const flipped=policeNameBay(facadeEdges([...host.p].reverse()))!;
  expect([e.x,e.z,e.nx,e.nz]).toEqual([flipped.x,flipped.z,flipped.nx,flipped.nz]);
  expect(policeNameBay(facadeEdges([[0,0],[0,10],[10,10],[10,0]]))).toBeUndefined();
  const layer=new ReferenceFacades(world,new Set([id]));
  try{
   const parts=layer.group.children[0].children as T.Mesh<T.BufferGeometry,T.MeshStandardMaterial>[];
   const signs=parts.filter(p=>p.material.color.getHex()===POLICE_BLUE);
   expect(signs).toHaveLength(1);
   const {material,geometry}=signs[0];
   expect(material.emissive.b).toBeGreaterThan(.9);
   layer.update(e,false,0);
   expect(material.emissiveIntensity).toBeLessThan(.1);
   layer.update(e,true,1);
   expect(material.emissiveIntensity).toBeGreaterThan(.9);
   const v=geometry.getAttribute('position');
   const rows=new Set();
   // Check every letter vertex without constructing thousands of matchers.
   let maxSpan=0,maxDepth=0,rightmost=-Infinity,lowest=Infinity;
   for(let i=0;i<v.count;i++){
    const x=v.getX(i)-e.x,z=v.getZ(i)-e.z,y=v.getY(i);
    const u=x*e.nz-z*e.nx;
    maxSpan=Math.max(maxSpan,Math.abs(u));
    maxDepth=Math.max(maxDepth,Math.abs(x*e.nx+z*e.nz));
    if(y>host.h)rows.add('roof');
    else{
     rightmost=Math.max(rightmost,u);
     lowest=Math.min(lowest,y);
     rows.add(y>host.h-1.68?'title':'city');
    }
   }
   expect(maxSpan).toBeLessThan(e.length/2);
   expect(maxDepth).toBeLessThan(.13);
   expect(rightmost).toBeLessThan(0);
   expect(lowest).toBeGreaterThan(3.6);
   expect(rows.size).toBe(3);
   const released=[vi.spyOn(geometry,'dispose'),vi.spyOn(material,'dispose')];
   layer.dispose();layer.dispose();
   for(const fn of released)expect(fn).toHaveBeenCalledTimes(1);
   expect(JSON.stringify(host)).toBe(saved);
  }finally{layer.dispose();}
 });
}
