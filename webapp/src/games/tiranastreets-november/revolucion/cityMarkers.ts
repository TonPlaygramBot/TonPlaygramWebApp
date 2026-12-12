import * as THREE from 'three';
import { districts, toLocal } from './cityWalk.mjs';
import type { begin } from './campaign.mjs';

type Tour = NonNullable<ReturnType<typeof begin>['tour']>;

// Decorative guides share geometry, remain in the street's local frame and
// are disposed with it. Navigation also works with all motion disabled.
export function createCityMarkers() {
  const group = new THREE.Group();
  const ring = new THREE.RingGeometry(2.79, 2.96, 56).rotateX(-Math.PI/2);
  const gem = new THREE.OctahedronGeometry(.33);
  const mint = new THREE.MeshBasicMaterial({ color:0x64ffe0, toneMapped:false });
  const yellow = new THREE.MeshBasicMaterial({ color:0xffd063, toneMapped:false });
  const markers = districts.map(() => {
    const base = new THREE.Mesh(ring, mint), light = new THREE.Mesh(gem, mint);
    group.add(base, light);
    return { base, light };
  });
  const path = new THREE.Shape();
  path.moveTo(0,.4);
  path.lineTo(-.47,-.1);
  path.lineTo(-.47,-.38);
  path.lineTo(0,.07);
  path.lineTo(.47,-.38);
  path.lineTo(.47,-.1);
  path.closePath();
  const chevron = new THREE.ShapeGeometry(path).rotateX(-Math.PI/2);
  const guides = Array.from({length:6}, () => {
    const arrow = new THREE.Mesh(chevron,yellow);
    group.add(arrow);
    return arrow;
  });
  const shadow = new THREE.Mesh(new THREE.CircleGeometry(.45,22).rotateX(-Math.PI/2),
    new THREE.MeshBasicMaterial({ color:0x151322, transparent:true, opacity:.27, depthWrite:false }));
  group.add(shadow);
  function update(t:Tour, p:{x:number,z:number}, time:number, calm:boolean) {
    shadow.visible = (t.ride?.active ?? -1) < 0;
    shadow.position.set(p.x,t.y+.027,p.z);
    let closest = -1, range = 60;
    markers.forEach(({base,light},i) => {
      const at = toLocal(t.district, districts[i]);
      const d = Math.hypot(p.x-at.x,p.z-at.z);
      if (d < range) { closest = i; range = d; }
      base.visible = light.visible = d < 130;
      if (!base.visible) return;
      light.visible = d > 5;
      base.material = light.material = t.destination === i ? yellow : mint;
      base.position.set(at.x,at.y+.075,at.z);
      light.position.set(at.x,at.y+3.4+(calm ? 0 : .18*Math.sin(time*2)),at.z);
      if (!calm) light.rotation.y = time;
    });
    const span = Math.hypot(t.next.x-p.x,t.next.z-p.z);
    guides.forEach((arrow,i) => {
      const ahead = 2.5 + i*2.2;
      arrow.visible = t.destination >= 0 && ahead < span && t.nearby !== t.destination;
      if (!arrow.visible) return;
      arrow.position.set(p.x+Math.sin(t.next.yaw)*ahead, t.y+.1, p.z-Math.cos(t.next.yaw)*ahead);
      arrow.rotation.y = -t.next.yaw;
      arrow.scale.setScalar(1+i*.085);
    });
    return closest;
  }
  return {group, update};
}
