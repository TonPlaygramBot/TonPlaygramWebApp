import { scorch } from './vehicleFire.mjs';
import * as THREE from 'three';
import { districts } from './cityWalk.mjs';
import { createKalajaPaving, createTruckLayBys, kuvendiDistrict, truckOnStreet } from './truckStreet.mjs';
import type { VanState } from './parkedVan.mjs';
import type { createWaterFleet } from './waterFleet';
import type { createSupportFleet } from './supportFleet';
import { type createTrucks } from './waterCycle.mjs';

type Street = {
  index?: number;
  x: number; y: number; z: number; yaw: number;
  van?: VanState;
  trucks: Readonly<ReturnType<typeof createTrucks>>;
};

type Vehicle = Pick<Street['trucks'][number], 'model'|'x'|'z'|'yaw'>;
type Frame = Pick<Street, 'x'|'y'|'z'|'yaw'>;

// Scenic only. The whole silhouette sits outside every walkable corridor,
// beyond the existing parked karts and service runs. These authored slots
// never enter the shared simulation, so cannot supply water or make contact.
export const districtParking: ReadonlyMap<number,readonly Vehicle[]> = new Map<number,readonly Vehicle[]>([
  [1, [{model:'white',x:-17.5,z:-37,yaw:Math.PI}, {model:'white',x:-17.5,z:-47,yaw:Math.PI}]],
  [5, [{model:'black',x:-13.3,z:-26,yaw:Math.PI}, {model:'black',x:-13.5,z:-62,yaw:0}]]
]);
const origin = {x:0,y:0,z:0,yaw:0};
const extraSlots = [...districtParking.values()].reduce((n,row)=>n+row.length,0);

// Keep the same bodies, wheel centres, decals and contact shadows on the
// approach to a gathering. Per-district copies of the full fleet would also
// create wet surfaces, particles and another set of textures for each street.
export function createDistrictFleet(
  fleet: ReturnType<typeof createWaterFleet>, support: ReturnType<typeof createSupportFleet>, shade: THREE.Mesh,
  { streetExtras = true } = {}
) {
  const group = new THREE.Group();
  group.name = 'Free Protest · neighbouring fleets';
  group.visible = false;
  const batches: THREE.InstancedMesh[] = [];
  const capacity = districts.length * 2 + extraSlots;
  const lampFinish = new THREE.MeshBasicMaterial({ toneMapped:false });
  const colour = new THREE.Color();
  const localEye = new THREE.Vector3();
  const travel = {session:{mode:'free'}, elapsed:0};
  const pose = new THREE.Matrix4(), part = new THREE.Matrix4();
  let disposed = false;

  function batch(label: string, source: THREE.Mesh, count: number, material = source.material) {
    const mesh = new THREE.InstancedMesh(source.geometry, material, count);
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.count = 0;
    mesh.name = label;
    mesh.receiveShadow = source.receiveShadow;
    batches.push(mesh);
    group.add(mesh);
    return mesh;
  }

  function template(model: 'white' | 'black') {
    const source = fleet.roadParts[model];
    return {
      source,
      body: batch(model + ' · body', source.body, capacity),
      decals: batch(model + ' · decals', source.decals, capacity),
      wheels: batch(model + ' · axles', source.wheels[0], capacity * source.wheels.length)
    };
  }
  const types = {white:template('white'), black:template('black')};
  const lamps = batch('Roof lights', types.white.source.lamps[0], capacity * 4, lampFinish);
  const shadows = batch('Contact shadows', shade, capacity * 2);

  function place(t: Vehicle, street: Frame, c: number, s: number, offline: boolean, pulse: number|null, lift = 0, burn = 0) {
    const x = street.x + c*t.x + s*t.z, z = street.z - s*t.x + c*t.z;
    const {body, decals, wheels, source} = types[t.model];
    pose.makeRotationY(street.yaw + t.yaw).setPosition(x,street.y+lift,z);
    const sink = offline ? .145 : 0;
    part.makeTranslation(0,-sink,source.body.position.z).premultiply(pose);
    body.setColorAt(body.count,colour.setScalar(1-.97*burn));
    body.setMatrixAt(body.count++,part);
    if (burn<1) decals.setMatrixAt(decals.count++,part);
    for (const wheel of source.wheels) {
      // Only the Z locations are immutable on the live suspension.
      part.makeScale(1,1-sink/.465,1).setPosition(0,.465-sink,wheel.position.z).premultiply(pose);
      wheels.setMatrixAt(wheels.count++,part);
    }
    for (const lamp of source.lamps) {
      const p = lamp.position;
      part.makeTranslation(p.x,p.y-sink,p.z).premultiply(pose);
      if (offline) colour.setHex(0x493c33);
      else if (pulse === null) colour.setHex(0x254569);
      else colour.setRGB(.026,.35-Math.sign(p.x)*pulse,1);
      lamps.setColorAt(lamps.count,colour);
      lamps.setMatrixAt(lamps.count++,part);
    }
    part.makeScale(1.77,1,t.model === 'white' ? 4.05 : 3.85).setPosition(0,.035,0).premultiply(pose);
    shadows.setMatrixAt(shadows.count++,part);
  }

  function park(index:number, street:Frame, c:number, s:number) {
    const row = districtParking.get(index);
    if (!row) return;
    // The side aprons sit below the road. Apply this difference in either
    // frame to keep tyre contacts still during a walk into the district.
    const lift = .08 - districts[index].y;
    for (const t of row) place(t,street,c,s,false,null,lift);
  }

  let staticDistrict: number | undefined;
  let paving: ReturnType<typeof createTruckLayBys> | undefined;
  let promenade: ReturnType<typeof createKalajaPaving> | undefined;
  function update(streets: readonly Street[], eye: THREE.Vector3, elapsed: number, calm: boolean, travelling = false, activeDistrict = -1) {
    if (disposed) return;
    // The host hides this group at the start of each frame. A district with
    // no visible neighbours needs neither new matrices nor another bounds pass.
    const stationary = !travelling && !streets.length;
    if (stationary && activeDistrict === staticDistrict) {
      group.visible = shadows.count > 0 || !!paving?.mesh.visible;
      return;
    }
    staticDistrict = stationary ? activeDistrict : undefined;
    // Only Free Protest draws this group. The same surface stays put in
    // city space when a neighbouring gathering becomes the active street.
    // Career already supplies street paving and traffic. Only the actual
    // simulated trucks may be repeated there, never the scenic parking.
    const bays = !streetExtras ? undefined : !travelling && activeDistrict===kuvendiDistrict
      ? origin : streets.find(s=>s.index===kuvendiDistrict);
    if (bays) {
      if (!paving) {
        paving = createTruckLayBys();
        promenade = createKalajaPaving();
        paving.mesh.add(promenade.mesh);
        group.add(paving.mesh);
      }
      paving.mesh.visible = true;
      paving.mesh.position.set(bays.x,bays.y,bays.z);
      paving.mesh.rotation.y = bays.yaw;
    } else if (paving) paving.mesh.visible = false;
    for (const mesh of batches) mesh.count = 0;
    let nearest: Street | undefined;
    let best = Infinity;
    for (const street of streets) {
      const c = Math.cos(street.yaw), s = Math.sin(street.yaw);
      const range = (street.x - eye.x)**2 + (street.z - eye.z)**2;
      if (range < best) {
        best = range;
        nearest = street;
      }
      for (const t of street.trucks) {
        if (!truckOnStreet(t)) continue;
        const pulse = calm ? 0 : .25 * Math.sin(elapsed * 5 + (t.model === 'black' ? 1.3 : 0));
        place(t,street,c,s,t.state === 'offline',pulse,0,scorch(t));
      }
      if (streetExtras && street.index !== undefined && (travelling || street.index !== activeDistrict)) {
        park(street.index,street,c,s);
      }
    }
    if (streetExtras && !travelling) park(activeDistrict,origin,1,0);
    group.visible = shadows.count > 0 || !!bays;
    for (const mesh of batches) {
      mesh.visible = mesh.count > 0;
      if (!mesh.visible) continue;
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      // Rebinding a slot in another district also moves the culling sphere.
      mesh.computeBoundingSphere();
    }

    // The two detailed GLBs have a 34 m range around their respective
    // spaces. Only one district can be this close, so reuse the same pair.
    if (travelling) {
      support.group.visible = false;
      if (!nearest) return;
      const c = Math.cos(nearest.yaw), s = Math.sin(nearest.yaw);
      const x = eye.x-nearest.x, z = eye.z-nearest.z;
      localEye.set(c*x-s*z,eye.y-nearest.y,s*x+c*z);
      travel.elapsed = elapsed;
      support.update(travel,calm,localEye,nearest);
    }
  }

  return {
    group, update,
    dispose() {
      if (disposed) return;
      disposed = true;
      group.removeFromParent();
      group.clear();
      paving?.dispose();
      promenade?.dispose();
      for (const mesh of batches) mesh.dispose();
      lampFinish.dispose();
    }
  };
}
