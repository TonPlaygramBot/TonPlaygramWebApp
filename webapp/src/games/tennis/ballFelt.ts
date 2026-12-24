import * as THREE from 'three';
import { BALL_RADIUS } from './engine';

export const FELT_WIDTH = 256;
export const FELT_HEIGHT = 128;

/** Original procedural tennis felt. The closed pale shell join is painted
 * into the UV material, not represented by a raised plastic tube. */
export function tennisFeltPixels() {
  const out = new Uint8ClampedArray(FELT_WIDTH * FELT_HEIGHT * 4);
  const seam: number[][] = [];
  for (let i = 0; i < 192; i++) {
    const t = i / 192 * Math.PI * 2, bend = Math.sin(t * 2) * .7;
    seam.push([Math.sin(t), Math.cos(t) * Math.cos(bend),
      Math.cos(t) * Math.sin(bend)]);
  }
  for (let row = 0; row < FELT_HEIGHT; row++) {
    const theta = Math.PI * (row + .5) / FELT_HEIGHT;
    const sy = Math.cos(theta), st = Math.sin(theta);
    for (let col = 0; col < FELT_WIDTH; col++) {
      const phi = Math.PI * 2 * (col + .5) / FELT_WIDTH;
      const sx = -Math.cos(phi) * st, sz = Math.sin(phi) * st;
      let cosine = -1;
      for (const p of seam)
        cosine = Math.max(cosine, sx*p[0] + sy*p[1] + sz*p[2]);
      const arc = Math.acos(Math.min(1, cosine));
      const join = 1 - THREE.MathUtils.smoothstep(arc, .035, .065);
      // Fine persistent pile variation, mip filtered for distant phone views.
      let h = Math.imul(col + 1, 0x1f123bb5) ^ Math.imul(row + 1, 0x5324ca75);
      h ^= h >>> 16; h = Math.imul(h, 0x7feb352d); h ^= h >>> 15;
      const grain = ((h >>> 0) & 255) / 255 * 20 - 10;
      const edge = .91 + .09 * THREE.MathUtils.smoothstep(arc, .045, .10);
      const i = (row * FELT_WIDTH + col) * 4;
      out[i] = THREE.MathUtils.lerp((218 + grain)*edge, 238 + grain*.35, join);
      out[i+1] = THREE.MathUtils.lerp((241 + grain)*edge, 237 + grain*.35, join);
      out[i+2] = THREE.MathUtils.lerp((66 + grain*.7)*edge, 213 + grain*.35, join);
      out[i+3] = 255;
    }
  }
  return out;
}

export function createTennisBall() {
  const canvas = document.createElement('canvas');
  canvas.width = FELT_WIDTH; canvas.height = FELT_HEIGHT;
  const ctx = canvas.getContext('2d');
  let map: THREE.CanvasTexture | null = null;
  if (ctx) {
    const pixels = ctx.createImageData(FELT_WIDTH, FELT_HEIGHT);
    pixels.data.set(tennisFeltPixels());
    ctx.putImageData(pixels, 0, 0);
    map = new THREE.CanvasTexture(canvas);
    map.colorSpace = THREE.SRGBColorSpace;
    map.wrapS = THREE.RepeatWrapping;
  }
  const material = new THREE.MeshStandardMaterial({
    color: map ? 0xffffff : 0xdcff36, map, roughness: .93, metalness: 0,
    // A small readability lift under the existing stadium lights, never a glow.
    emissive: 0x667615, emissiveIntensity: .055
  });
  const ball = new THREE.Mesh(new THREE.SphereGeometry(BALL_RADIUS, 24, 16), material);
  ball.castShadow = true;
  return ball;
}
