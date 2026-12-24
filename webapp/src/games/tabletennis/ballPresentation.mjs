import * as THREE from 'three';
import { HALF_LENGTH, HALF_WIDTH, TABLE_HEIGHT, BALL_RADIUS } from '../../../../shared/tabletennis/rules.js';

// One display-only contact projection. The ball's center and shared physics
// are never interpolated, offset, clamped or modified by this presentation.
const SHADOW_Y = TABLE_HEIGHT + 0.0007;

function softContactMap() {
  const size = 32, data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const dx = 2 * x / (size - 1) - 1, dy = 2 * y / (size - 1) - 1;
    const radial = Math.max(0, 1 - dx * dx - dy * dy);
    const a = Math.round(255 * radial * radial), i = (y * size + x) * 4;
    data[i] = data[i + 1] = data[i + 2] = a; data[i + 3] = 255;
  }
  // Three reads the green channel of alphaMap, so preserve a linear map.
  const map = new THREE.DataTexture(data, size, size);
  map.name = 'Ball soft contact projection';
  map.colorSpace = THREE.NoColorSpace;
  map.magFilter = THREE.LinearFilter;
  map.minFilter = THREE.LinearFilter;
  map.generateMipmaps = false;
  map.needsUpdate = true;
  return map;
}

export function createTableBallPresentation(softShadow) {
  const ball = new THREE.Mesh(
    new THREE.SphereGeometry(BALL_RADIUS, softShadow ? 24 : 16, softShadow ? 16 : 12),
    new THREE.MeshStandardMaterial({
      color: '#faf9f2', roughness: 0.76, metalness: 0
    })
  );
  ball.name = '40 mm matte competition ball';
  ball.castShadow = true;
  ball.renderOrder = 3;
  const shadow = new THREE.Mesh(
    softShadow ? new THREE.PlaneGeometry(1, 1) : new THREE.CircleGeometry(1, 20),
    new THREE.MeshBasicMaterial({
      color: '#071826', transparent: true, opacity: 0.42, depthWrite: false,
      ...(softShadow ? { alphaMap: softContactMap() } : {})
    })
  );
  shadow.name = 'Height-faded ball contact projection';
  shadow.rotation.x = -Math.PI / 2;
  shadow.visible = false;
  return { ball, shadow };
}

export function updateTableBallShadow(shadow, point) {
  const { x, y, z } = point;
  if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z) ||
      y < TABLE_HEIGHT || Math.abs(x) >= HALF_WIDTH || Math.abs(z) >= HALF_LENGTH) {
    shadow.visible = false;
    return;
  }
  const gap = Math.max(0, y - TABLE_HEIGHT - BALL_RADIUS);
  const radius = BALL_RADIUS * (1.7 + 2.6 * Math.min(1, gap / 0.85));
  const opacity = 0.42 / (1 + gap / 0.18);
  const map = shadow.material.alphaMap;
  shadow.material.opacity = opacity;
  if (!map) {
    // The compatibility CPU renderer does not evaluate alpha maps. Keep a
    // conservative solid circle entirely supported by the table.
    const r = Math.min(radius, HALF_WIDTH - Math.abs(x), HALF_LENGTH - Math.abs(z));
    shadow.visible = r >= 0.002;
    shadow.position.set(x, SHADOW_Y, z);
    shadow.scale.set(r, r, 1);
    return;
  }
  // Crop the quad and sample the corresponding part of the original radial
  // map. Its center is never slid inward or squeezed with the crop.
  const minX = Math.max(-HALF_WIDTH, x - radius), maxX = Math.min(HALF_WIDTH, x + radius);
  const minZ = Math.max(-HALF_LENGTH, z - radius), maxZ = Math.min(HALF_LENGTH, z + radius);
  const w = maxX - minX, h = maxZ - minZ, dia = 2 * radius;
  shadow.position.set((minX + maxX) / 2, SHADOW_Y, (minZ + maxZ) / 2);
  shadow.scale.set(w, h, 1);
  // Plane local +Y becomes -Z after rotation by -pi/2.
  map.offset.set((minX - x + radius) / dia, (z + radius - maxZ) / dia);
  map.repeat.set(w / dia, h / dia);
  shadow.visible = true;
}
