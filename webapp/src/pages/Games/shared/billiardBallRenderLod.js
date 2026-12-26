import * as THREE from 'three';

// Keep the original 80×60 sphere for the cue, all close-ups, and raycasts.
// Two smaller spheres use the same radius, UV convention and material only
// while rendering small object balls; no game state or input changes.
const DETAILS = Object.freeze({
  far: [32, 24],
  medium: [48, 36]
});

// Conservative screen diameter in actual drawing-buffer pixels. The
// thresholds leave a hysteresis band and keep polygon silhouette error
// substantially below one render pixel; close balls retain full detail.
export function chooseBilliardDetail(diameter, previous = 'full') {
  if (!Number.isFinite(diameter) || diameter <= 0) return 'full';
  if (previous === 'far' && diameter <= 36) return 'far';
  if (diameter <= 30) return 'far';
  if (previous !== 'full' && diameter <= 82) return 'medium';
  return diameter <= 70 ? 'medium' : 'full';
}

// Bound any affine model transform, including nonuniform scale or shear,
// by the largest row sum of its 3×3 Gram matrix (operator norm upper bound).
function maxRadiusScale(m) {
  const a = m[0], b = m[1], c = m[2];
  const d = m[4], e = m[5], f = m[6];
  const g = m[8], h = m[9], i = m[10];
  const ab = Math.abs(a*d + b*e + c*f);
  const ac = Math.abs(a*g + b*h + c*i);
  const bc = Math.abs(d*g + e*h + f*i);
  return Math.sqrt(Math.max(
    a*a + b*b + c*c + ab + ac,
    d*d + e*e + f*f + ab + bc,
    g*g + h*h + i*i + ac + bc
  ));
}

export function billiardScreenDiameter(mesh, camera, radius, viewport, scratch = new THREE.Vector3()) {
  if (!(radius > 0) || !(viewport.x > 0) || !(viewport.y > 0)) return Infinity;
  mesh.updateWorldMatrix(true, false);
  // Measure the sphere in view space. Camera-scale is incorporated rather
  // than presumed unit (normally all game cameras are unscaled).
  const m = mesh.matrixWorld.elements;
  const v = camera.matrixWorldInverse.elements;
  // Common camera transform is orthonormal. The norm bound also handles
  // unexpected parent scaling safely.
  const r = radius * maxRadiusScale(m) * maxRadiusScale(v);
  scratch.setFromMatrixPosition(mesh.matrixWorld).applyMatrix4(camera.matrixWorldInverse);
  const depth = -scratch.z;
  const p = camera.projectionMatrix.elements;
  const xScale = Math.abs(p[0]) * viewport.x;
  const yScale = Math.abs(p[5]) * viewport.y;
  if (!(r > 0) || !(depth > r + camera.near) || ![xScale, yScale].every(Number.isFinite)) return Infinity;
  // Standard perspective/orthographic camera only. Off-center principal
  // point cancels from projected displacement. A nonstandard skew uses full.
  if (p[1] !== 0 || p[4] !== 0) return Infinity;
  if (camera.isOrthographicCamera && p[3] === 0 && p[7] === 0 && p[11] === 0 && p[15] === 1) {
    return Math.max(xScale, yScale) * r;
  }
  if (!camera.isPerspectiveCamera || p[3] !== 0 || p[7] !== 0 || p[11] !== -1 || p[15] !== 0) return Infinity;
  // For each point in the sphere, |δx|,|δd| <= r. The resulting
  // maximum perspective displacement from the projected center is bounded
  // by r*(depth+|x|)/(depth*(depth-r)); same for y.
  const factor = r / (depth * (depth - r));
  return Math.max(
    xScale * (depth + Math.abs(scratch.x)),
    yScale * (depth + Math.abs(scratch.y))
  ) * factor;
}

export function createBilliardBallRenderLod(fullGeometry, radius) {
  const viewport = new THREE.Vector2();
  const scratch = new THREE.Vector3();
  const chosen = new WeakMap();
  const variants = Object.create(null);
  const changed = [];
  function render(renderer, scene, camera, balls) {
    renderer.getDrawingBufferSize(viewport);
    camera.updateWorldMatrix(true, false);
    try {
      for (const ball of balls) {
        const mesh = ball.mesh;
        if (!mesh?.visible || ball.id === 'cue' || mesh.geometry !== fullGeometry) continue;
        const diameter = billiardScreenDiameter(mesh, camera, radius, viewport, scratch);
        const detail = chooseBilliardDetail(diameter, chosen.get(mesh));
        chosen.set(mesh, detail);
        if (detail === 'full') continue;
        if (!variants[detail]) variants[detail] = new THREE.SphereGeometry(radius, ...DETAILS[detail]);
        changed.push(mesh);
        mesh.geometry = variants[detail];
      }
      renderer.render(scene, camera);
    } finally {
      // Preserve exact original geometry for picking, snapshots, replays,
      // pocket pop-ups and all other code, even after a failed WebGL render.
      for (const mesh of changed) mesh.geometry = fullGeometry;
      changed.length = 0;
    }
  }
  function dispose() {
    for (const detail of Object.keys(variants)) {
      variants[detail].dispose();
      delete variants[detail];
    }
  }
  return { render, dispose };
}
