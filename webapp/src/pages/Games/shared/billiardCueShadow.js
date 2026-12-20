import * as THREE from 'three';

// A single translucent strip on the bed, shared by live aim, strokes and
// replays. Width and density follow the actual height along the tapered cue.
export function createBilliardCueShadow(cue, tipLocal, buttLocal, radius, bedY, width, length) {
  const rows = 32, columns = 12;
  const geometry = new THREE.PlaneGeometry(1, 1, columns, rows);
  const points = geometry.attributes.position.setUsage(THREE.DynamicDrawUsage);
  const tint = new THREE.BufferAttribute(new Float32Array(points.count * 4), 4);
  geometry.setAttribute('color', tint.setUsage(THREE.DynamicDrawUsage));
  const shadow = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({
    vertexColors: true, transparent: true, depthWrite: false, polygonOffset: true,
    polygonOffsetFactor: -0.5, polygonOffsetUnits: -0.5
  }));
  shadow.name = 'cueStickShadow';
  shadow.visible = false;
  shadow.renderOrder = cue.renderOrder - 0.5;
  // Vertices move in table space, so the original plane bounds are invalid.
  shadow.frustumCulled = false;
  shadow.position.y = bedY;
  const tip = new THREE.Vector3(), butt = new THREE.Vector3();
  const previousPosition = new THREE.Vector3(), previousRotation = new THREE.Quaternion();

  function sync() {
    if (!cue.visible) {
      shadow.visible = false;
      return;
    }
    if (shadow.visible && previousPosition.equals(cue.position) && previousRotation.equals(cue.quaternion)) return;
    previousPosition.copy(cue.position);
    previousRotation.copy(cue.quaternion);
    tip.copy(tipLocal).applyQuaternion(cue.quaternion).add(cue.position);
    butt.copy(buttLocal).applyQuaternion(cue.quaternion).add(cue.position);
    const dx = butt.x - tip.x, dz = butt.z - tip.z;
    const span = Math.hypot(dx, dz);
    shadow.visible = span > radius * 0.01;
    if (!shadow.visible) return;
    for (let row = 0; row <= rows; row++) {
      const t = row / rows;
      const height = Math.max(0, (THREE.MathUtils.lerp(tip.y, butt.y, t) - bedY) / radius);
      const thickness = 0.17 + 0.31 * Math.min(1, t / 0.68);
      const spread = thickness + Math.min(1.75, 0.14 + height * 0.36);
      const density = 0.56 * thickness / spread / (1 + 0.12 * height);
      const endFade = Math.min(1, row, rows - row);
      for (let col = 0; col <= columns; col++) {
        const i = row * (columns + 1) + col;
        const u = col * 2 / columns - 1;
        const offset = u * spread * radius * 1.7 / span;
        const x = tip.x + dx * t + dz * offset;
        const z = tip.z + dz * t - dx * offset;
        // Clip the strip itself at the cushions, even on elevated shots.
        const inset = Math.min(width / 2 - Math.abs(x), length / 2 - Math.abs(z));
        points.setXYZ(i, THREE.MathUtils.clamp(x, -width / 2, width / 2), 0,
          THREE.MathUtils.clamp(z, -length / 2, length / 2));
        const profile = (1 - u * u) ** 3;
        tint.setW(i, density * profile * endFade * THREE.MathUtils.smoothstep(inset, 0, radius));
      }
    }
    points.needsUpdate = tint.needsUpdate = true;
  }
  return { shadow, sync };
}
