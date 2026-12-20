import * as THREE from 'three';
import { flareLimit, truckCapacity, truckFlashSeconds, type createTrucks } from './waterCycle.mjs';

type Truck = ReturnType<typeof createTrucks>[number];

// One optional draw per marked unit. The short reflective bands on each
// face repeat the same meter. Scuffing accumulates across the whole livery,
// regardless of which way the vehicle happens to face.
export function createTruckCondition(tanker: boolean, originZ: number) {
  const vertices: number[] = [], colours: number[] = [], starts: number[] = [];
  const colour = new THREE.Color();
  function plate(x: number, y: number, z: number, yaw: number, w: number, h: number,
    bevel: number, rise: number, tint: number) {
    const dx = Math.cos(yaw), dz = -Math.sin(yaw);
    colour.setHex(tint);
    function vertex(u: number, v: number) {
      const r = u * w + v * bevel;
      vertices.push(x + dx * r, y + v * h + u * rise, z + dz * r - originZ);
      colours.push(colour.r, colour.g, colour.b);
    }
    vertex(-1,-1); vertex(1,-1); vertex(1,1);
    vertex(-1,-1); vertex(1,1); vertex(-1,1);
  }
  const side = tanker ? 1.098 : 1.168;
  const level = tanker ? 1.645 : 1.532;
  const front = tanker ? -3.464 : -3.274;
  const rear = tanker ? 3.31 : 3.121;
  // Interleave each panel's four copies. Dim the spent segments together.
  for (let j = 0; j < flareLimit; j++) {
    const k = j - (flareLimit - 1) / 2;
    for (const sign of [-1,1]) {
      plate(sign*side, level, 1.1 - sign*k*.32, sign*Math.PI/2, .137, .059, .036, 0, 0xffffff);
    }
    plate(-k*.22, 1.338, front, Math.PI, .095, .049, .027, 0, 0xffffff);
    plate(k*.22, 1.698, rear, 0, .095, .049, .027, 0, 0xffffff);
  }
  for (let i = 0; i < flareLimit; i++) {
    starts.push(vertices.length / 3);
    const tilt = i % 2 ? .064 : -.046;
    for (const sign of [-1, 1]) {
      const seed = (i*5 + sign + 1) % flareLimit;
      const z = .08 + seed*.51;
      const y = level + .25 + .068*((5*i+2) % flareLimit);
      const yaw = sign*Math.PI/2;
      for (let j = 0; j < 3; j++) {
        const width = .22 - j*.042;
        plate(sign*side,y+.029*j,z+j*.052,yaw,width,.014,.056,tilt,0x171b22);
        plate(sign*side,y+.029*j+.009,z+j*.052,yaw,width,.005,.032,tilt,0xc3b5a1);
      }
      const u = sign*(.32 + i*.123);
      const row = 1.61 + tilt*(i%3);
      plate(u,row,front,Math.PI,.081,.021,.041,tilt,0x222832);
      plate(u,row-.011,front,Math.PI,.075,.006,.043,tilt,0xb7ae9e);
      plate(u,row+.37,rear,0,.109,.026,.044,-tilt,0x23212b);
    }
  }
  starts.push(vertices.length / 3);
  const geometry = new THREE.BufferGeometry();
  const rgb = new THREE.Float32BufferAttribute(colours, 3);
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(vertices, 3));
  geometry.setAttribute('color',rgb);
  const material = new THREE.MeshBasicMaterial({vertexColors:true, toneMapped:false});
  const mesh = new THREE.Mesh(geometry,material);
  mesh.name = 'Free Protest · vehicle condition';
  mesh.matrixAutoUpdate = false;
  let previous = -1;
  return {
    mesh,
    update(tank: Truck | undefined, reduced: boolean) {
      // A direct Flaka mark spends one of six bands. Ordinary damage
      // retains the separate five-point gauge, scaled onto the same mesh.
      const live = !tank || tank.painted ? flareLimit : Math.min(
        flareLimit-tank.flareContacts.length, Math.ceil(flareLimit*tank.energy/truckCapacity));
      mesh.visible = live < flareLimit;
      if (!mesh.visible || !tank) return;
      if (previous !== live) {
        previous = live;
        geometry.setDrawRange(0,starts[flareLimit-live]);
        const band = starts[0] / flareLimit;
        for (let i = 0; i < flareLimit; i++) {
          colour.setHex(i < live ? (live > 2 ? 0xffbb2c : 0xff5327) : live ? 0x231c20 : 0xc32c27);
          for (let j = i * band; j < (i+1) * band; j++) rgb.setXYZ(j,colour.r,colour.g,colour.b);
        }
        rgb.needsUpdate = true;
      }
      material.color.setScalar(reduced ? 1 : 1 + 1.9 * tank.flash / truckFlashSeconds);
    },
    dispose() {
      mesh.removeFromParent();
      geometry.dispose();
      material.dispose();
    }
  };
}
