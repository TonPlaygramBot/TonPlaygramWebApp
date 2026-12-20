import * as THREE from 'three';

const axis = new THREE.Vector3();

// Solver velocity is distance per base step, so omega is radians per base
// step. Apply the turn in table axes before the next rail or ball impulse.
export function integrateBallRotation(ball, stepScale) {
  const { omega, vel, mesh } = ball;
  // The solver retains vertical spin after the shot ends. Leave settled
  // balls still while aiming, even when a previous shot used side.
  if (!vel.x && !vel.y && !omega.x && !omega.z && !ball.lift) return;
  const speed = omega.length();
  if (speed > 0 && Number.isFinite(speed)) {
    axis.copy(omega).multiplyScalar(1 / speed);
    mesh.rotateOnWorldAxis(axis, speed * stepScale);
  }
}

// Sample the tight contact core and softer overhead penumbra on concentric
// rings. All balls on a table share this geometry, with no texture or pass.
export function createBallContactShadow(radius) {
  const geometry = new THREE.RingGeometry(0, radius * 1.55, 32, 10);
  const position = geometry.attributes.position;
  const colors = new Float32Array(position.count * 4);
  for (let i = 0; i < position.count; i++) {
    const r = Math.hypot(position.getX(i), position.getY(i)) / radius;
    const core = 0.46 * Math.exp(-4 * r * r);
    const penumbra = 0.36 * Math.exp(-0.92 * r * r);
    colors[i * 4 + 3] = (core + penumbra) * (1 - THREE.MathUtils.smoothstep(r, 1.1, 1.55));
  }
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 4));
  geometry.rotateX(-Math.PI / 2);
  const material = new THREE.MeshBasicMaterial({
    vertexColors: true,
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -0.5,
    polygonOffsetUnits: -0.5
  });
  return { geometry, material };
}

// Derive height from the rendered pose so replay interpolation matches live play.
export function syncBallContactShadow({ mesh, shadow }, centerY, shadowY, radius, onTable) {
  if (!shadow) return;
  shadow.visible = mesh.visible && onTable;
  if (!shadow.visible) return;
  const lift = Math.max(0, (mesh.position.y - centerY) / radius);
  const spread = 1 + Math.min(0.55, lift * 0.34);
  shadow.position.set(mesh.position.x, shadowY, mesh.position.z);
  shadow.scale.setScalar(mesh.scale.x * spread);
  shadow.material.opacity = 1 / (1 + 1.8 * lift);
}
