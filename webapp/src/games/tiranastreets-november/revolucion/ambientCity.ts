import * as THREE from 'three';
import { CollectionVehicleVisuals } from '../CollectionVehicleVisuals';
import { BusVisuals } from '../population/BusVisuals';
import type { State } from '../shared/engine.mjs';
import type { loadCrowd } from './cast';
import type { startTour } from './cityTour.mjs';
import { createAmbientLife, limits, updateLife } from './ambientLife.mjs';

type Factory = Awaited<ReturnType<typeof loadCrowd>>['createPerson'];
type Tour = NonNullable<ReturnType<typeof startTour>>;
type Walker = { person: ReturnType<Factory>, id: number, last: number };

// Kept in world space so walking through a district boundary never repositions
// a bus, changes an outfit or restarts a traffic light.
export function createAmbientCity(createPerson: Factory, shade: THREE.Mesh) {
  const group = new THREE.Group();
  group.name = 'Tirana · civilian traffic and footpaths';
  const shadows = new THREE.InstancedMesh(shade.geometry,shade.material,limits.walkers + limits.cars + 1);
  shadows.frustumCulled = false;
  const stamp = new THREE.Object3D();
  const cars = new CollectionVehicleVisuals({ range: limits.range, maxVisible: limits.cars });
  group.add(shadows,cars.group);
  let buses: BusVisuals | undefined;
  let current: Tour | undefined;
  let life: ReturnType<typeof createAmbientLife> | undefined;
  const walkers: Walker[] = [];
  // These wardrobe variants carry neither placards nor flags.
  const outfits = [5,7,9,10,11,13,15,16];
  let disposed = false;

  function shadow(actor: THREE.Object3D, yaw: number, width: number, length: number) {
    stamp.position.copy(actor.position);
    stamp.position.y += .014;
    stamp.rotation.y = yaw;
    stamp.scale.set(width,1,length);
    stamp.updateMatrix();
    shadows.setMatrixAt(shadows.count++,stamp.matrix);
  }

  function update(tour: Tour, viewer: THREE.Vector3, dt: number, time: number) {
    if (disposed) return;
    if (!life || tour !== current) {
      current = tour;
      life = createAmbientLife(tour.seed);
      for (const slot of walkers) slot.id = -1;
    }
    updateLife(life,tour,viewer,dt,time);
    group.visible = true;
    shadows.count = 0;
    const nearby = life.cars.filter(c => c.visible);
    cars.update(nearby,viewer,dt);
    for (const car of nearby) {
      const root = cars.getRoot(car.id);
      if (!root?.visible) continue;
      root.position.y = car.y;
      shadow(root,root.rotation.y - Math.PI / 2,1.31,2.63);
    }

    const bus = life.bus;
    if (bus && !buses) {
      buses = new BusVisuals();
      group.add(buses.group);
    }
    if (buses) {
      // Career's visual adapter reads only these two vehicle lists.
      buses.update({ cars: [], traffic: bus ? [bus] : [] } as unknown as State,viewer,dt,true);
      const root = buses.group.children[0];
      if (root && bus) {
        root.position.set(bus.x + bus.vx * life.remainder,bus.y,bus.z + bus.vz * life.remainder);
        shadow(root,bus.heading,1.74,10.2);
      }
    }

    // Bind by path rather than proximity rank, preventing clothing swaps as
    // two pedestrians pass each other. Spread initial skinning over frames.
    const active = life.visibleWalkers;
    for (const slot of walkers) {
      if (!active.some(w => w.i === slot.id)) {
        slot.person.group.visible = false;
        slot.id = -1;
      }
    }
    let created = 0;
    for (const w of active) {
      let slot = walkers.find(item => item.id === w.i) ?? walkers.find(item => item.id < 0);
      if (!slot) {
        if (created++ >= 2 || walkers.length >= limits.walkers) continue;
        const person = createPerson('marcher',outfits[walkers.length]);
        group.add(person.group);
        slot = { person, id: -1, last: -1 };
        walkers.push(slot);
      }
      const actor = slot.person.group;
      actor.visible = true;
      actor.position.set(w.x,w.y,w.z);
      actor.rotation.y = w.heading;
      if (slot.id !== w.i || time - slot.last >= .1 || actor.position.distanceToSquared(viewer) < 30 ** 2) {
        slot.person.animate(time,w.speed / 1.6,0,-1,0,true);
        slot.last = time;
      }
      slot.id = w.i;
      shadow(actor,w.heading,.55,.48);
    }
    shadows.instanceMatrix.needsUpdate = true;
  }

  function dispose() {
    if (disposed) return;
    disposed = true;
    group.removeFromParent();
    cars.dispose();
    buses?.dispose();
    // The scene owns the shared shadow template and crowd owns its mixers.
    shadows.dispose();
    group.clear();
    walkers.length = 0;
    life = current = undefined;
  }
  return { group, update, dispose };
}
