import { departureFrame } from './cityTraffic.mjs';
import * as THREE from 'three';
import type { begin } from './campaign.mjs';
import { createCivilianCar } from './civilianCars';
import { createStreetVehicle } from './streetVehicles';
import { createPatrolCast } from './patrolCast';

type March = ReturnType<typeof begin>;
type Traffic = NonNullable<March['tour']>['traffic'];
type Model = NonNullable<Traffic['car']>['kind'];
type Car = ReturnType<typeof createCivilianCar> | ReturnType<typeof createStreetVehicle>;

// One reusable draw for all three stamp celebrations. Fixed per-particle
// phases make every frame a function of the simulation clock, even paused.
function colourBurst() {
  const count = 30;
  const points = new THREE.BufferAttribute(new Float32Array(count*3),3);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position',points);
  const material = new THREE.PointsMaterial({
    size:.115, transparent:true, depthWrite:false, toneMapped:false
  });
  const cloud = new THREE.Points(geometry,material);
  cloud.frustumCulled = false;
  cloud.visible = false;
  const inks = [0xa76bff,0x35eed9,0xff4f93];
  function show(hit:number, colour:number, calm:boolean) {
    cloud.visible = hit>0 && colour>0 && !calm;
    if (!cloud.visible) return;
    const t = 1-hit/.52;
    material.color.setHex(inks[colour-1]);
    material.opacity = Math.min(1,2*(1-t));
    for (let i=0;i<count;i++) {
      const a = i*2.4;
      const r = 1.18+t*(.7+.14*(i%6));
      points.setXYZ(i,r*Math.cos(a),1+t*(3.1+(i%5)*.52-4.2*t),1.42*r*Math.sin(a));
    }
    points.needsUpdate = true;
  }
  return { cloud, show, dispose() { geometry.dispose(); material.dispose(); } };
}

// Keep the pool lazy. Only one moving vehicle and at most two officers
// are drawn between gatherings, regardless of the selected crowd budget.
export function createStreetTraffic(police:Parameters<typeof createPatrolCast>[0], shadeTemplate:THREE.Mesh) {
  const group = new THREE.Group();
  group.name = 'Revolucion · street encounters';
  const cars = new Map<Model,Car>();
  const body = new THREE.Group(), shade = shadeTemplate.clone();
  const crew = createPatrolCast(police), burst = colourBurst();
  shade.position.y = .034;
  const anchor = new THREE.Group();
  anchor.add(body,shade,burst.cloud);
  group.add(anchor,crew.group);
  let active:Car | undefined;
  let disposed = false;

  function update(s:March, dt:number, calm:boolean) {
    if (disposed) return;
    const traffic = s.tour?.traffic, v = traffic?.car ?? traffic?.leaving;
    group.visible = !!v && (!!s.tour?.walking || !!traffic?.leaving);
    crew.update(s,dt,calm);
    if (!v || !traffic || !group.visible) return;
    if (traffic.leaving && s.tour) {
      const local = departureFrame(s.tour);
      group.position.set(local.x,local.y,local.z);
      group.rotation.y = local.yaw;
    } else {
      group.position.set(0,0,0);
      group.rotation.y = 0;
    }
    let item = cars.get(v.kind);
    if (!item) {
      item = v.kind==='van' || v.kind==='lancia' ? createStreetVehicle(v.kind) : createCivilianCar(v.kind);
      cars.set(v.kind,item);
      body.add(item.group);
    }
    if (active !== item) {
      if (active) active.group.visible = false;
      active = item;
      active.group.visible = true;
    }
    anchor.position.set(v.x,v.y,v.z);
    anchor.rotation.y = v.yaw;
    shade.scale.set(1.33,1,v.length*.59);
    body.rotation.x = !calm && v.phase==='brake' ? -.027*Math.sin(Math.PI*v.age/.58) : 0;
    item.update(v.distance,v.brake,v.door,v.colour,calm);
    burst.show(traffic.hit,v.colour,calm);
  }

  return {
    group,update,
    dispose() {
      if (disposed) return;
      disposed = true;
      group.removeFromParent();
      crew.dispose();
      burst.dispose();
      for (const car of cars.values()) car.dispose();
      cars.clear();
      active = undefined;
      body.clear();
      anchor.clear();
      group.clear();
    }
  };
}
