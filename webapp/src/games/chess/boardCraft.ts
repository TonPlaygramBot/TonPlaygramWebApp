import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

export function createVeneerTile(tile: number, thickness: number) {
  return new RoundedBoxGeometry(tile, thickness, tile, 1, Math.min(tile * 0.012, thickness * 0.42));
}

// An imported board can have a raised rim. Sample a playable square, not
// the top of the decorative frame or the height of the loading board.
export function boardSurfaceY(board: THREE.Object3D, tile: number, fallback: number) {
  board.updateWorldMatrix(true, true);
  const y = new THREE.Box3().setFromObject(board).max.y;
  if (!Number.isFinite(y)) return fallback;
  const ray = new THREE.Raycaster(
    new THREE.Vector3(tile / 2, y + tile, -tile / 2),
    new THREE.Vector3(0, -1, 0)
  );
  return ray.intersectObject(board, true)[0]?.point.y ?? fallback;
}

// Four cuts of figured wood in a single small, mipmapped atlas. The
// translucent finish keeps the selected board colours and imported albedo.
// The same samples perturb the highlight and break up the flat reflections.
function veneerAtlas() {
  const n = 256;
  const bytes = new Uint8Array(n * n * 4);
  let seed = 321;
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      const u = x % 128, v = y % 128;
      const cut = (x >> 7) + 2 * (y >> 7);
      const fibre = y + 1.7 * Math.sin(x * 0.033 + cut) + 2.3 * Math.sin(x * 0.019 + y * 0.053);
      const wave = 0.5 + 0.32 * Math.sin(fibre * 0.55) + 0.18 * Math.sin(fibre * 1.83);
      const edge = Math.min(u, v, 127 - u, 127 - v);
      const bevel = edge < 3 && (u === edge || v === edge);
      const tone = edge === 0 ? 18 : bevel ? 248 : edge < 3 ? 36 : 55 + wave * 77 + (seed >>> 27);
      const i = (x + y * n) * 4;
      bytes[i] = tone;
      bytes[i + 1] = tone * 0.87;
      bytes[i + 2] = tone * 0.7;
      bytes[i + 3] = edge === 0 ? 156 : edge < 3 ? 65 : 43 - wave * 27;
    }
  }
  const map = new THREE.DataTexture(bytes, n, n, THREE.RGBAFormat);
  map.generateMipmaps = true;
  map.magFilter = THREE.LinearFilter;
  map.minFilter = THREE.LinearMipmapLinearFilter;
  map.needsUpdate = true;
  return map;
}

function veneerGeometry() {
  // An independent UV island per square avoids 64 more draw calls. Turn
  // alternate cuts across the grain and flip adjacent bookmatched pairs.
  const grid = new THREE.PlaneGeometry(8, 8, 8, 8).toNonIndexed();
  const uv = grid.getAttribute('uv');
  for (let i = 0; i < uv.count; i++) {
    const cell = Math.floor(i / 6);
    const row = cell >> 3, col = cell % 8;
    let u = uv.getX(i) * 8 - col;
    let v = uv.getY(i) * 8 - (7 - row);
    if ((row + col) % 2) [u, v] = [v, u];
    if (col % 2) u = 1 - u;
    const cut = (cell * 7 + row * 3 + (col >> 1)) % 4;
    uv.setXY(i, (u + cut % 2) / 2, (v + (cut >> 1)) / 2);
  }
  return grid.rotateX(-Math.PI / 2);
}

// A separate non-pickable layer leaves the model's hit bounds, theme
// snapshots, legal-move halos and captured-piece positions untouched.
export function mountBoardFinish(parent: THREE.Object3D, tile: number, surfaceY: number) {
  const root = new THREE.Group();
  root.name = 'Marquetry';
  root.position.y = surfaceY;
  root.scale.setScalar(tile);

  const map = veneerAtlas();
  const veneer = new THREE.Mesh(veneerGeometry(), new THREE.MeshStandardMaterial({
    map, bumpMap: map, bumpScale: tile * 0.0025, roughnessMap: map,
    roughness: 0.86, transparent: true, depthWrite: false,
    polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1
  }));
  veneer.position.y = 0.001;
  veneer.renderOrder = -1;
  veneer.raycast = () => {};
  root.add(veneer);

  // Narrow, flush brass band and square-cut corner studs, in tile units.
  const trim = new THREE.InstancedMesh(
    new THREE.BoxGeometry(1, 1, 1),
    new THREE.MeshStandardMaterial({
      color: 0xd4ad67, metalness: 0.58, roughness: 0.36
    }),
    12
  );
  const part = new THREE.Object3D();
  let index = 0;
  for (let side = 0; side < 4; side++) {
    const theta = side * Math.PI / 2;
    const add = (x: number, z: number, width: number, depth: number, angle = 0) => {
      part.position.set(x * Math.cos(theta) + z * Math.sin(theta), 0.002,
        z * Math.cos(theta) - x * Math.sin(theta));
      part.rotation.y = theta + angle;
      part.scale.set(width, 0.008, depth);
      part.updateMatrix();
      trim.setMatrixAt(index++, part.matrix);
    };
    add(0, 3.985, 7.97, 0.027);
    add(0, 3.932, 7.68, 0.012);
    add(3.928, 3.928, 0.072, 0.072, Math.PI / 4);
  }
  trim.raycast = () => {};
  root.add(trim);
  parent.add(root);

  return () => {
    root.removeFromParent();
    map.dispose();
    veneer.geometry.dispose();
    veneer.material.dispose();
    trim.dispose();
    trim.geometry.dispose();
    trim.material.dispose();
  };
}
