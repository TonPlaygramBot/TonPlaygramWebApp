import { Group } from 'three';
import { createDrone } from './cast';
import type { createPress } from './newsroom.mjs';

// Pooled with the nearest TV crew, in that district's coordinate system.
// The street owns the meshes (including the two rotor buffers) at teardown.
export function createPressFlight() {
  const group = new Group();
  group.name = 'Press · aerial cameras';
  const cameras = [createDrone(true),createDrone(true)];
  cameras.forEach((camera,i) => {
    camera.name = i ? 'Press · wide' : 'Press · close';
    camera.scale.setScalar(i ? .69 : .58);
    group.add(camera);
  });
  function update(press:ReturnType<typeof createPress>, anchor:Group, time:number, calm:boolean) {
    group.visible = true;
    group.position.copy(anchor.position);
    group.quaternion.copy(anchor.quaternion);
    const t = calm ? 0 : time;
    for (let i=0;i<cameras.length;i++) {
      const camera=cameras[i], side=i ? 1 : -1;
      const phase=t*(i ? .15 : .21)+i*2;
      // Independent tracks over the street. Only the lens changes angle
      // when the reporters cut between subjects, never the flight path.
      const x=side*(3.65+1.35*Math.sin(phase));
      const y=6.4+i*2.2+.24*Math.sin(.76*t+i);
      const z=-9-i*5+3*Math.cos(phase);
      camera.position.set(x,y,z);
      const dx=x-press.focus.x, dz=z-press.focus.z;
      camera.rotation.set(-Math.atan2(y-1.6,Math.hypot(dx,dz))*.34,
        Math.atan2(dx,dz),calm ? 0 : .055*Math.cos(phase),'YXZ');
      camera.spin(t*(33+i*5));
    }
  }
  return {group, update};
}
