import * as THREE from 'three';
import { lightDuration } from './neon.mjs';

const { sin, cos, PI } = Math;
const { smoothstep, lerp } = THREE.MathUtils;
const palette = [0xb45bff, 0xffbd28, 0x11edff, 0xff4ac1, 0xffffe0].map(c => new THREE.Color(c));
const [violet, gold, cyan, pink, light] = palette;
const stops = [-1, -.46, -.19, -.07, .07, .19, .46, 1];
const power = [0, .17, .56, 1, 1, .56, .17, 0];

export function createNeonShow() {
  const group = new THREE.Group();
  group.visible = false;
  const geometry = new THREE.BufferGeometry();
  const xyz = new THREE.BufferAttribute(new Float32Array(768 * 3), 3);
  const rgba = new THREE.BufferAttribute(new Float32Array(768 * 4), 4);
  const indices = new THREE.BufferAttribute(new Uint16Array(2400), 1);
  for (const attr of [xyz, rgba, indices]) attr.setUsage(THREE.DynamicDrawUsage);
  geometry.setAttribute('position', xyz);
  geometry.setAttribute('color', rgba);
  geometry.setIndex(indices);
  const material = new THREE.MeshBasicMaterial({
    transparent: true, vertexColors: true, depthWrite: false, side: THREE.DoubleSide,
    toneMapped: false, fog: false
  });
  material.forceSinglePass = true;
  const mesh = new THREE.Mesh(geometry, material);
  mesh.frustumCulled = false;
  mesh.renderOrder = 8;
  group.add(mesh);

  let count = 0, elements = 0;
  function vertex(x: number, y: number, z: number, color: THREE.Color, opacity: number) {
    xyz.setXYZ(count, x, y, z);
    rgba.setXYZW(count, color.r, color.g, color.b, opacity);
    return count++;
  }
  function face(a: number, b: number, c: number) {
    indices.setXYZ(elements, a, b, c);
    elements += 3;
  }
  function quad(a: number, b: number, c: number, d: number) {
    face(a, b, c);
    face(c, d, a);
  }
  function disc(x: number, y: number, z: number, radius: number, tint: THREE.Color,
    alpha: number, edge = 0) {
    const start = vertex(x, y, z, tint, alpha);
    for (let i = 0; i < 16; i++) {
      const a = i * PI / 8;
      vertex(x + radius * cos(a), y + radius * sin(a), z, tint, edge);
      face(start, start + i + 1, start + 1 + ((i + 1) % 16));
    }
  }
  function sparkle(x: number, y: number, z: number, radius: number, tint: THREE.Color, alpha: number) {
    const k = vertex(x, y, z, light, alpha);
    for (let i = 0; i < 8; i++) {
      const r = radius * (i % 2 ? .23 : 1);
      vertex(x + r * cos(i * PI / 4), y + 1.32 * r * sin(i * PI / 4), z, tint, alpha);
      face(k, k + 1 + i, k + 1 + (i + 1) % 8);
    }
  }

  function fan(t: number, alpha: number) {
    for (let i = -4; i <= 4; i++) {
      const color = [cyan, violet, pink, cyan, gold][Math.abs(i)];
      const x = .57 * i + .33 * sin(2.8 * t + i * .48);
      const y = 4.59 - .11 * Math.abs(i) + .13 * sin(5.8 * t + i);
      for (const h of [0, .11, .64, .89, 1]) {
        const fade = alpha * smoothstep(h, 0, .11) * (1 - smoothstep(h, .59, 1));
        for (let j = 0; j < stops.length; j++) {
          const k = vertex(lerp(i * .065, x, h) + stops[j] * (.052 + .26 * h),
            lerp(2.27, y, h), -.31 - h * (.6 + .17 * cos(i + t * 3)),
            j === 3 || j === 4 ? light : color, fade * power[j]);
          if (h && j) quad(k - 9, k - 8, k, k - 1);
        }
      }
    }
    for (let i = 0; i < 19; i++) {
      const h = (i * .618 + t * .52) % 1;
      sparkle(sin(9 * i + t) * (1.15 + 1.25 * h), 2.48 + h * 2, -.39,
        .041 + .046 * h, palette[i % 5], alpha * sin(PI * h));
    }
  }

  return {
    group,
    update(age: number, reduced: boolean, tall: boolean) {
      group.visible = age >= 0 && age < lightDuration;
      if (!group.visible) return;
      count = elements = 0;
      const alpha = smoothstep(age, 0, .19) * (1 - smoothstep(age, 3.73, lightDuration));
      mesh.scale.x = tall ? .78 : 1;
      fan(reduced ? 0 : age, .92 * alpha);
      geometry.setDrawRange(0, elements);
      for (const attr of [xyz, rgba, indices]) {
        attr.clearUpdateRanges();
        attr.addUpdateRange(0, attr === indices ? elements : attr.itemSize * count);
        attr.needsUpdate = true;
      }
    },
    dispose() {
      group.removeFromParent();
      group.clear();
      geometry.dispose();
      material.dispose();
    }
  };
}
