// @vitest-environment node
import {expect,it,vi} from 'vitest';
import * as T from 'three';
import {WORLD as tirana} from '../tiranastreets-november/shared/world.mjs';
import {WORLD as racing} from '../kartroyale/racingWorld.mjs';
import {ReferenceFacades} from './ReferenceFacades';
import {facadeEdges} from './sourceCore.mjs';
import {POLICE_BLUE,policeNameBay} from './PoliceLettering';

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
   for(let i=0;i<v.count;i++){
    const x=v.getX(i)-e.x,z=v.getZ(i)-e.z,y=v.getY(i);
    const u=x*e.nz-z*e.nx;
    expect(Math.abs(u)).toBeLessThan(e.length/2);
    expect(Math.abs(x*e.nx+z*e.nz)).toBeLessThan(.13);
    if(y>host.h)rows.add('roof');
    else{
     expect(u).toBeLessThan(0);
     expect(y).toBeGreaterThan(3.6);
     rows.add(y>host.h-1.68?'title':'city');
    }
   }
   expect(rows.size).toBe(3);
   const released=[vi.spyOn(geometry,'dispose'),vi.spyOn(material,'dispose')];
   layer.dispose();layer.dispose();
   for(const fn of released)expect(fn).toHaveBeenCalledTimes(1);
   expect(JSON.stringify(host)).toBe(saved);
  }finally{layer.dispose();}
 });
}
