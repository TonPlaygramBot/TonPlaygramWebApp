import {expect,it,vi} from 'vitest';
import * as T from 'three';
import {WORLD as tirana} from '../tiranastreets-november/shared/world.mjs';
import {WORLD as racing} from '../kartroyale/racingWorld.mjs';
import {ReferenceFacades} from '../tirana-city-source/ReferenceFacades';
import {EtcCorridorDetails} from './EtcCorridorDetails';

for(const [name,world] of [['Tirana 27',tirana],['Racing',racing]] as const){
  it(name+' shares one garden, tower and pavilion, culls their details and releases the instanced beds',()=>{
    const ids=['1255594721','1092201694'];
    const buildings=new ReferenceFacades(world,new Set(ids));
    const park=new EtcCorridorDetails(world,{});
    try {
      expect(buildings.group.children.map(c=>c.userData.osmWay).sort()).toEqual([...ids].sort());
      const pavilion=buildings.group.children.find(c=>c.userData.osmWay==='1092201694')!;
      expect(new T.Box3().setFromObject(pavilion).max.y).toBeCloseTo(3.86);
      expect(park.group.children).toHaveLength(0);
      park.update({x:475,z:368},false);
      const beds=park.group.getObjectByName('7 Xhuxhat · lulishte')!;
      const plant=beds.children[0] as T.InstancedMesh;
      expect(plant.isInstancedMesh).toBe(true);
      expect(plant.count).toEqual(6);
      expect(park.group.getObjectByName('Downtown One · Kënd lojërash')!.children).toHaveLength(1);
      park.update({x:0,z:0},true);
      expect(beds.visible).toBe(false);
      park.update({x:475,z:368},true);
      expect(beds.visible).toBe(true);
      const release=vi.spyOn(plant,'dispose');
      park.dispose();
      park.dispose();
      expect(release).toHaveBeenCalledTimes(1);
    } finally {park.dispose(); buildings.dispose();}
  });
}
