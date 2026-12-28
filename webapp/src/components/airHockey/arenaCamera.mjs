import * as THREE from 'three';

// Fit the real rail corners, including the front return slot. A fixed number
// of backwards steps used to clip both sides on narrow portrait screens.
export function fitArenaCamera(camera, table, { width, height, top, bottom, topView, lift, surfaceY, centerZ }) {
  camera.aspect = width / height;
  const angle = THREE.MathUtils.degToRad(topView ? 90 : 62 + (lift - 1) * 24);
  const sin = Math.sin(angle), cos = Math.cos(angle);
  const tan = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
  const halfWidth = table.outerWidth / 2;
  const halfLength = table.outerLength / 2 + 1.2;
  // Aim slightly towards the near goal to balance perspective foreshortening.
  const targetZ = halfLength * cos * .33;
  const safeTop = Math.max(.4, 1 - 2 * top / height);
  const safeBottom = Math.max(.4, 1 - 2 * bottom / height);
  let distance = 0;
  for (const end of [-1, 1]) {
    for (const y of [-5.4, 2.75]) {
      const z = end * halfLength - targetZ;
      const vertical = y * cos - z * sin;
      const depth = y * sin + z * cos;
      distance = Math.max(distance,
        depth + halfWidth / (tan * camera.aspect * .965),
        depth + Math.abs(vertical) / (tan * (vertical > 0 ? safeTop : safeBottom))
      );
    }
  }
  camera.up.set(0, topView ? 0 : 1, topView ? -1 : 0);
  camera.position.set(0, surfaceY + distance * sin, centerZ + targetZ + distance * cos);
  camera.lookAt(0, surfaceY, centerZ + targetZ);
  camera.updateProjectionMatrix();
  camera.updateMatrixWorld();
}
