import * as THREE from 'three';
import { relayHoldSeconds, relayStops, type startRelay } from './cityRelay.mjs';

type Run = ReturnType<typeof startRelay>;

// Three portable street transmitters use one set of shared geometry/materials.
// No map edits, hitboxes, lights or texture downloads are needed.
export function createCityRelayView() {
  const group = new THREE.Group();
  const paint = new THREE.MeshStandardMaterial({color:0x354741, metalness:.25, roughness:.78});
  const rubber = new THREE.MeshStandardMaterial({color:0x222b28, roughness:.9});
  const trim = new THREE.MeshStandardMaterial({color:0xd4ac54, metalness:.32, roughness:.5});
  const led = new THREE.MeshBasicMaterial({color:0xb6ffdc, toneMapped:false});
  const dim = new THREE.MeshBasicMaterial({color:0x45665a});
  const ringMat = new THREE.MeshBasicMaterial({color:0xa5ffdd, transparent:true, opacity:.65, depthWrite:false, toneMapped:false});
  const box = new THREE.BoxGeometry(1,1,1);
  const ring = new THREE.RingGeometry(1.52,1.57,40).rotateX(-Math.PI/2);
  const lens = new THREE.SphereGeometry(.059,12,8);
  function part(owner:THREE.Group, mat:THREE.Material, x:number,y:number,z:number, sx:number,sy:number,sz:number) {
    const mesh = new THREE.Mesh(box,mat);
    mesh.position.set(x,y,z);
    mesh.scale.set(sx,sy,sz);
    owner.add(mesh);
  }
  const markers = relayStops.map(stop => {
    const beacon = new THREE.Group();
    const {x,y,z} = stop.world;
    beacon.position.set(x,y,z);
    group.add(beacon);
    part(beacon,rubber,0,.035,0,.46,.07,.44);
    part(beacon,paint,0,.47,0,.095,.88,.095);
    part(beacon,paint,0,.99,0,.32,.29,.24);
    part(beacon,trim,0,.876,0,.337,.042,.252);
    part(beacon,rubber,0,1.138,0,.36,.035,.27);
    part(beacon,paint,-.09,1.26,0,.014,.21,.014);
    for (const face of [-1,1]) {
      for (let i=0;i<3;i++) part(beacon,rubber,0,.944+i*.025,face*.121,.177,.011,.013);
    }
    const indicator = new THREE.Mesh(lens,dim);
    indicator.position.set(.087,1.171,0);
    beacon.add(indicator);
    const halo = new THREE.Mesh(ring,ringMat);
    halo.position.y = .035;
    beacon.add(halo);
    return {indicator,halo,beacon};
  });
  function update(run:Run | null, calm:boolean) {
    group.visible = !!run;
    if (!run) return;
    for (const [index,m] of markers.entries()) {
      const active = run.status==='running' && run.index===index;
      const done = index < run.index;
      m.beacon.visible = active || done;
      m.halo.visible = active;
      m.indicator.material = done || active ? led : dim;
      if (active) {
        const scale = calm ? 1 : 1 + .028*Math.sin(run.time*5);
        m.halo.scale.set(scale,1,scale);
        ringMat.opacity = .46 + .48 * (run.progress/relayHoldSeconds);
      }
    }
  }
  function dispose() {
    group.removeFromParent();
    for (const geometry of [box, ring, lens]) geometry.dispose();
    for (const material of [paint, rubber, trim, led, dim, ringMat]) material.dispose();
  }
  return {group, update, dispose};
}
