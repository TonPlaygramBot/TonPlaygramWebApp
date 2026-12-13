import {expect,it,vi} from 'vitest';
import * as T from 'three';
import {StreetKiosks} from './StreetKioskPilotLayer';
import {BOOTH_PINS} from './streetKioskPilotPlacement.mjs';

it('uses at most three draws, culls by quality and releases the kiosk pool once',()=>{
 const site=BOOTH_PINS.find((s:{id:string})=>s.id==='node/11196859474')!;
 const places=[{id:site.id,point:[site.x,site.z],tags:{shop:'kiosk'}}];
 const kiosks=new StreetKiosks(places);
 const far={x:site.x+85,z:site.z};
 kiosks.update(far,true);
 expect(kiosks.group.children).toHaveLength(0);
 kiosks.update(far,false);
 expect(kiosks.group.visible).toBe(true);
 expect(kiosks.group.children).toHaveLength(3);
 const mesh=kiosks.group.children[0] as T.InstancedMesh;
 expect(mesh.count).toBeGreaterThan(70);
 const release=vi.spyOn(mesh.geometry,'dispose');
 kiosks.update(far,true);
 expect(kiosks.group.visible).toBe(false);
 kiosks.update(site,true);
 expect(kiosks.group.children[0]).toBe(mesh);
 kiosks.dispose();kiosks.dispose();kiosks.update(site,true);
 expect(kiosks.group.children).toHaveLength(0);
 expect(release).toHaveBeenCalledTimes(1);
});
