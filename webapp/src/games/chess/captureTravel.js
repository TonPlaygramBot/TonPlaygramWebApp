import * as THREE from 'three';

// Measure once on capture, in board space. The scene may rotate, translate
// and scale the board, and different piece sets use different origins.
export function measureCaptureLift(mesh, target, pieces, tile) {
  const board = mesh.parent;
  const minimum = tile * 0.24;
  if (!board) return minimum;
  board.updateWorldMatrix(true, false);
  const inverse = board.matrixWorld.clone().invert();
  const transform = new THREE.Matrix4();
  const bounds = new THREE.Box3();
  const part = new THREE.Box3();
  function measure(piece) {
    bounds.makeEmpty();
    piece.updateWorldMatrix(false, true);
    piece.traverseVisible((node) => {
      if (!node.isMesh) return;
      const geometry = node.geometry;
      if (!geometry.boundingBox) geometry.computeBoundingBox();
      transform.multiplyMatrices(inverse, node.matrixWorld);
      bounds.union(part.copy(geometry.boundingBox).applyMatrix4(transform));
    });
  }
  measure(mesh);
  if (bounds.isEmpty()) return minimum;
  const { x, y, z } = mesh.position;
  const floor = bounds.min.y + Math.min(0, target.y - y);
  const left = x - bounds.min.x;
  const right = bounds.max.x - x;
  const front = z - bounds.min.z;
  const back = bounds.max.z - z;
  const delta = new THREE.Vector3(target.x - x, 0, target.z - z);
  const length = delta.length();
  if (!length) return minimum;
  const ray = new THREE.Ray(new THREE.Vector3(x, 0, z), delta.normalize());
  const hit = new THREE.Vector3();
  let lift = minimum;
  for (const peer of pieces) {
    if (!peer || peer === mesh || peer.parent !== board || !peer.visible) continue;
    measure(peer);
    if (bounds.isEmpty()) continue;
    const height = bounds.max.y - floor + tile * 0.08;
    if (height <= lift) continue;
    // Sweep the full footprint, including off-center models such as knights.
    bounds.min.x -= right;
    bounds.max.x += left;
    bounds.min.z -= back;
    bounds.max.z += front;
    bounds.min.y = -1;
    bounds.max.y = 1;
    if (bounds.containsPoint(ray.origin) ||
        (ray.intersectBox(bounds, hit) && hit.distanceTo(ray.origin) <= length)) {
      lift = height;
    }
  }
  return lift;
}

// Keep horizontal travel strictly inside the full-height interval. Sample
// from the original endpoints so a frame skip never accumulates drift.
export function placeCapturedPiece({ mesh, start, target, lift }, t) {
  const progress = THREE.MathUtils.smoothstep(t, 0.22, 0.78);
  const up = THREE.MathUtils.smoothstep(t, 0, 0.22);
  const down = THREE.MathUtils.smoothstep(t, 0.78, 1);
  mesh.position.lerpVectors(start, target, progress);
  mesh.position.y += lift * (up - down);
}
