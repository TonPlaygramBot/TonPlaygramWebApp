import * as THREE from 'three';

type Ring = [radius: number, depth: number, color: number];

// Each ring carries its own finish. Rotating +Y onto -Z puts the crown at
// the forward end of both cues, including when the cue is jacked up.
function turn(rings: Ring[], material: THREE.MeshStandardMaterial, name: string) {
  const geometry = new THREE.LatheGeometry(rings.map(([r, y]) => new THREE.Vector2(r, y)), 40);
  const colors = rings.map(([, , color]) => new THREE.Color(color));
  const position = geometry.attributes.position;
  const tint = new THREE.BufferAttribute(new Float32Array(position.count * 3), 3);
  for (let i = 0; i < position.count; i++) {
    const { r, g, b } = colors[i % rings.length];
    tint.setXYZ(i, r, g, b);
  }
  geometry.setAttribute('color', tint);
  geometry.rotateX(-Math.PI / 2);
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = name;
  return mesh;
}

// Fixed grain so changing views or reloading a replay never changes the chalk.
function chalkGrain() {
  const size = 128;
  const bytes = new Uint8Array(size * size * 4);
  let seed = 1729;
  for (let i = 0; i < bytes.length; i += 4) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    bytes[i] = bytes[i + 1] = bytes[i + 2] = 128 + (seed >>> 25);
    bytes[i + 3] = 255;
  }
  const map = new THREE.DataTexture(bytes, size, size);
  map.wrapS = THREE.RepeatWrapping;
  map.magFilter = THREE.LinearFilter;
  map.minFilter = THREE.LinearMipmapLinearFilter;
  map.generateMipmaps = true;
  map.needsUpdate = true;
  return map;
}

export function addBilliardCueTip(group: THREE.Group, scale: number, radius: number, brass: boolean) {
  // Preserve the existing stroke length. A longer ferrule replaces part of
  // the old cylindrical tip, leaving a short stack of laminated leather.
  const reach = 0.0375 * scale;
  const equator = reach - radius;
  const joint = equator - radius * 0.56;
  const edge = brass ? 0x946637 : 0xa9997d;
  const face = brass ? 0xf9c879 : 0xfff5d8;
  const ferrule = turn([
    [0.008 * scale, 0, 0x302721],
    [radius * 0.96, joint * 0.035, edge],
    [radius, joint * 0.075, face],
    [radius, joint * 0.865, face],
    [radius * 0.986, joint * 0.89, edge],
    [radius, joint * 0.92, face],
    [radius, joint * 0.96, face],
    [radius * 0.98, joint, 0x31201a]
  ], new THREE.MeshStandardMaterial({
    vertexColors: true, metalness: brass ? 0.56 : 0.04, roughness: brass ? 0.29 : 0.35
  }), 'CueFerrule');

  const rings: Ring[] = [[radius * 0.98, joint, 0x221510]];
  for (let i = 0; i < 4; i++) {
    const layer = (equator - joint) / 4;
    rings.push([radius, joint + (i + 0.46) * layer, 0x925131]);
    rings.push([radius, joint + (i + 1) * layer, 0x3b231e]);
  }
  // Both clearance solvers use a sphere centred one tip radius behind
  // the apex. Keep every sample on that sphere for side and draw shots.
  for (let i = 1; i <= 16; i++) {
    const angle = i * Math.PI / 32;
    const chalk = i === 1 ? 0x62453b : i === 2 ? 0x436685 : i < 6 ? 0x6296ca : 0x84b5e1;
    rings.push([radius * Math.cos(angle), equator + radius * Math.sin(angle), chalk]);
  }
  const leather = turn(rings, new THREE.MeshStandardMaterial({
    vertexColors: true, roughness: 0.94, map: chalkGrain()
  }), 'CueLeather');
  group.add(ferrule, leather);
  return reach;
}
