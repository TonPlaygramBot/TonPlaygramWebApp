// @vitest-environment node
import {expect,it,vi} from 'vitest';
import * as T from 'three';
import {WORLD as streets} from '../tiranastreets-november/shared/world.mjs';
import {WORLD as racing} from '../kartroyale/racingWorld.mjs';
import {facadeEdges} from './sourceCore.mjs';
import {INSTITUTION_BUILDING_IDS} from './registry.mjs';
import {ReferenceFacades} from './ReferenceFacades';
import {MILLENNIUM_RED,millenniumCinema} from './MillenniumCinema';

const way='623091688';
it('reserves the garden front against procedural shop signs',()=>{
  expect(INSTITUTION_BUILDING_IDS.has(way)).toBe(true);
});
type Surface=T.Mesh<T.BufferGeometry,T.MeshStandardMaterial>;
for(const [name,world] of [['Tirana 27',streets],['Racing',racing]] as const){
  it(name+' keeps the two-storey cinema at its mapped courtyard path, with only letters lighting up',()=>{
    const site=world.buildings.find(b=>b.id===way)!;
    const before=JSON.stringify(site);
    const scene=new ReferenceFacades(world,new Set([way]));
    try{
      expect(scene.group.children).toHaveLength(1);
      const surfaces=scene.group.children[0].children as Surface[];
      const sign=surfaces.find(m=>m.material.color.getHex()===MILLENNIUM_RED)!;
      const bench=surfaces.find(m=>m.material.color.getHex()===0x9b2029)!;
      const entry=facadeEdges(site.p).find(e=>e.length>5&&e.nx<-.94)!;
      expect(world.roads.some(r=>r.walk&&[r.a,r.b].some(([x,z])=>Math.hypot(x-210.98,z-168.1)<.02))).toBe(true);
      const p=bench.geometry.getAttribute('position');
      for(let i=0;i<p.count;i++){
        // The centreline of the passage to the garden stays clear of seating.
        const side=(p.getX(i)-210.98)*entry.nz-(p.getZ(i)-168.1)*entry.nx;
        if(side<3||p.getY(i)<0||p.getY(i)>2.5)throw Error('Bench crosses the path or ground');
      }
      expect(new T.Box3().setFromObject(sign).min.y).toBeGreaterThan(2.5);
      scene.update(entry,false,0);
      const day=sign.material.emissiveIntensity;
      scene.update(entry,false,1);
      expect(sign.material.emissiveIntensity).toBeGreaterThan(day);
      expect(bench.material.emissive.getHex()).toBe(0);
      expect(surfaces.length).toBeLessThanOrEqual(9);
      expect(JSON.stringify(site)).toBe(before);
      const release=vi.spyOn(sign.geometry,'dispose');
      scene.dispose();
      expect(release).toHaveBeenCalledOnce();
    }finally{scene.dispose();}
  });
}
it('does not keep a floating sign after the mapped garden face changes',()=>{
  const b=streets.buildings.find(b=>b.id===way)!;
  const put=vi.fn();
  expect(millenniumCinema(facadeEdges(b.p.map(([x,z])=>[x+1,z])),6.4,put)).toBe(false);
  expect(millenniumCinema(facadeEdges(b.p),3.2,put)).toBe(false);
  expect(put).not.toHaveBeenCalled();
});
