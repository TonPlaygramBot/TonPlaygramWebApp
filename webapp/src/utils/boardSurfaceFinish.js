import * as THREE from 'three';

// Small, deterministic, linear tangent-space finish. The relief lives only
// in shading: no geometry, layout, hit surface or tile artwork is changed.
const finishes = new WeakMap();
const SIZE = 128;
const TAU = Math.PI * 2;
const smooth = (x) => {
  const t = Math.max(0, Math.min(1, x));
  return t * t * (3 - 2 * t);
};

function reliefHeight(u, v) {
  const edge = Math.min(u, v, 1 - u, 1 - v);
  // The broad inset shoulder catches light like a moulded glazed tile.
  // Fine irregular satin grain fades into the shoulder; colours stay intact.
  const shoulder = .018 * smooth(edge / .075);
  const grain = .0007 * (
    Math.sin(TAU * (11 * u + 13 * v)) +
    .55 * Math.sin(TAU * (23 * u - 19 * v + .17)) +
    .35 * Math.sin(TAU * (31 * u + 7 * v + .41))
  );
  return shoulder + grain * smooth(edge / .045);
}

export function acquireBoardSurfaceFinish(board) {
  const existing = finishes.get(board);
  if (existing) return existing;
  const bytes = new Uint8Array(SIZE * SIZE * 4);
  const e = 1 / SIZE;
  for (let y = 0; y < SIZE; y++) {
    for (let x = 0; x < SIZE; x++) {
      const u = (x + .5) * e, v = (y + .5) * e;
      const dx = (reliefHeight(u + e, v) - reliefHeight(u - e, v)) / (2 * e);
      const dy = (reliefHeight(u, v + e) - reliefHeight(u, v - e)) / (2 * e);
      const inv = 1 / Math.hypot(dx, dy, 1);
      const i = (y * SIZE + x) * 4;
      bytes[i] = Math.round(127.5 * (1 - dx * inv));
      bytes[i + 1] = Math.round(127.5 * (1 - dy * inv));
      bytes[i + 2] = Math.round(127.5 * (1 + inv));
      bytes[i + 3] = 255;
    }
  }
  const normalMap = new THREE.DataTexture(bytes, SIZE, SIZE);
  normalMap.name = 'Board satin ceramic surface (procedural)';
  normalMap.colorSpace = THREE.NoColorSpace;
  normalMap.wrapS = normalMap.wrapT = THREE.ClampToEdgeWrapping;
  normalMap.generateMipmaps = true;
  normalMap.minFilter = THREE.LinearMipmapLinearFilter;
  normalMap.magFilter = THREE.LinearFilter;
  normalMap.needsUpdate = true;
  const finish = Object.freeze({ normalMap });
  finishes.set(board, finish);
  return finish;
}

export function releaseBoardSurfaceFinish(board) {
  if (!board) return;
  const finish = finishes.get(board);
  if (!finish) return;
  finishes.delete(board);
  finish.normalMap.dispose();
}
