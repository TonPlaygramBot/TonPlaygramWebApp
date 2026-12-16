// @vitest-environment node
import {expect,it,vi} from 'vitest';
import type {BufferGeometry,Mesh,MeshStandardMaterial} from 'three';
import {WORLD as tirana} from '../tiranastreets-november/shared/world.mjs';
import {WORLD as racing} from '../kartroyale/racingWorld.mjs';
import {ReferenceFacades} from './ReferenceFacades';
import {facadeEdges} from './sourceCore.mjs';
import {REFERENCE_BUILDINGS} from './profiles.mjs';
import {partyOfficeDetails} from './PartyOffices';
import {CITY_PLACES} from './registry.mjs';

const offices=['236566885','459085860'];

for(const [name,world] of [['Tirana 27',tirana],['Racing',racing]] as const){
  it(name+' keeps each private office on its mapped outline and positions the relief on the street side',()=>{
    const hosts=world.buildings.filter(b=>offices.includes(b.id));
    const before=JSON.stringify(hosts);
    const layer=new ReferenceFacades(world,new Set(offices));
    try{
      expect(layer.group.children.map(g=>g.userData.osmWay).sort()).toEqual(offices);
      expect(CITY_PLACES.sites.some(s=>offices.includes(s.buildingId))).toBe(false);
      const cleanup=[];
      for(const group of layer.group.children){
        const id=group.userData.osmWay;
        const host=hosts.find(b=>b.id===id)!;
        expect(group.children.length).toBeLessThanOrEqual(8);
        const austria=id===offices[0];
        const outward=austria?-.977:.93;
        const lateral=austria?-.214:.368;
        const x=austria?-160.155:380.64,z=austria?33.21:236.105;
        let extent=-Infinity,y=0,triangles=0;
        for(const m of group.children as Mesh<BufferGeometry,MeshStandardMaterial>[]){
          const pos=m.geometry.getAttribute('position');
          cleanup.push(vi.spyOn(m.geometry,'dispose'));
          triangles+=pos.count/3;
          expect(pos.array.every(Number.isFinite)).toBe(true);
          for(let i=0;i<pos.count;i++){
            const offset=(pos.getX(i)-x)*lateral+(pos.getZ(i)-z)*outward;
            if(offset>extent){extent=offset;y=pos.getY(i);}
          }
          m.geometry.computeBoundingBox();
          expect(m.geometry.boundingBox!.max.y).toBeLessThanOrEqual(host.h+.001);
        }
        expect(triangles).toBeGreaterThan(500);
        expect(triangles).toBeLessThan(3000);
        expect(extent).toBeCloseTo(austria?2.27:2.14,1);
        // The canopy remains above the pedestrian. PD's steps stay at ground level.
        if(austria)expect(y).toBeGreaterThan(2.7);
        else expect(y).toBeLessThan(.2);
      }
      layer.dispose();layer.dispose();
      for(const spy of cleanup)expect(spy).toHaveBeenCalledTimes(1);
      expect(JSON.stringify(hosts)).toBe(before);
    }finally{layer.dispose();}
  });
}
it('does not transfer either street elevation to unrelated footprint shapes',()=>{
  const edges=facadeEdges([[0,0],[0,23],[31,23],[31,0]]);
  for(const id of offices)expect(partyOfficeDetails(REFERENCE_BUILDINGS[id],edges,16,()=>{throw Error('unexpected detail')})).toBe(false);
});
