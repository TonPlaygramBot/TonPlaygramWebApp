import { reportSubject } from './reportage.mjs';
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
  const guides = new THREE.InstancedMesh(chevron,yellow,9);
  guides.name = 'District directions';
  guides.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  guides.frustumCulled = false;
  guides.count = 0;
  group.add(guides);
  // A second ring identifies the current shot without borrowing the route
  // arrow or district colour. Hide all map props during the exposure.
  const photoMat = new THREE.MeshBasicMaterial({color:0xf9b678,toneMapped:false,side:THREE.DoubleSide});
  const subjectRing = new THREE.Mesh(new THREE.RingGeometry(.39,.45,28),photoMat);
  subjectRing.name='Reportage subject';
  subjectRing.visible=false;
  group.add(subjectRing);
  const transform=new THREE.Matrix4(), size=new THREE.Vector3();
  const shadow = new THREE.Mesh(new THREE.CircleGeometry(.45,22).rotateX(-Math.PI/2),
    new THREE.MeshBasicMaterial({ color:0x151322, transparent:true, opacity:.27, depthWrite:false }));
  group.add(shadow);
  function update(t:Tour, p:{x:number,z:number}, time:number, calm:boolean) {
    // The compass and arrows can now be active before the first crossing.
    // Keep the battle's own shadow and hide travel-only arrival props.
    const directionsOnly=t.guided && !t.walking;
    const filming=!!t.report?.lens;
    group.visible=!filming;
    if (filming) return -1;
    const subject=reportSubject(t);
    subjectRing.visible=!!subject && (t.ride?.active??-1)<0 && Math.hypot(subject.x-p.x,subject.z-p.z)<32;
    if (subject && subjectRing.visible) {
      subjectRing.position.set(subject.x,subject.height+1.13+(calm?0:.09*Math.sin(time*3)),subject.z);
      subjectRing.rotation.y=Math.atan2(p.x-subject.x,p.z-subject.z);
    }
    shadow.visible = !directionsOnly && (t.ride?.active ?? -1) < 0;
    shadow.position.set(p.x,t.y+.027,p.z);
    let closest = -1, range = 60;
    markers.forEach(({base,light},i) => {
      const at = toLocal(t.district, districts[i]);
      const d = Math.hypot(p.x-at.x,p.z-at.z);
      if (d < range) { closest = i; range = d; }
      const selected = t.destination === i;
      // Free Protest tours have a district contest. The gold gem and
      // arrows still mark the destination without the ground circle.
      base.visible = !directionsOnly && d < 130 && !(selected && t.contest);
      light.visible = !directionsOnly && d < 130 && d > 5;
      if (d >= 130) return;
      base.material = light.material = selected ? yellow : mint;
      base.position.set(at.x,at.y+.075,at.z);
      light.position.set(at.x,at.y+3.4+(calm ? 0 : .18*Math.sin(time*2)),at.z);
      if (!calm) light.rotation.y = time;
    });
    // Carry the spacing across junctions. A short first leg should not
    // remove the entire guide just as the player reaches a corner.
    const driving = (t.ride?.active ?? -1) >= 0;
    let ahead=driving ? 4 : 2.5;
    let x=p.x,y=t.y,z=p.z;
    guides.count=0;
    if (t.destination >= 0 && t.nearby !== t.destination) {
      for (const point of t.waypoints) {
        const dx=point.x-x, dz=point.z-z;
        const span=Math.hypot(dx,dz);
        const yaw=Math.atan2(-dx,-dz);
        while (ahead<span && guides.count<9) {
          const u=ahead/span;
          const scale=(driving?1.4:1)+guides.count*.045;
          transform.makeRotationY(yaw).scale(size.setScalar(scale))
            .setPosition(x+dx*u,y+.1+(point.y-y)*u,z+dz*u);
          guides.setMatrixAt(guides.count++,transform);
          ahead+=driving ? 4.3 : 2.3;
        }
        if (guides.count===9) break;
        ahead-=span;
        x=point.x; y=point.y; z=point.z;
      }
    }
    guides.visible=guides.count>0;
    if (guides.visible) guides.instanceMatrix.needsUpdate=true;
    return closest;
  }
  return {group, update};
}
