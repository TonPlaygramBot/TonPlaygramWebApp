import * as THREE from 'three';

const MAX_LIFE_MS = 330;
const CAPACITY = 26;
const CELL = 32;

// Four soft, irregular chalk flecks with transparent gutters. A single
// channel holds coverage, the tint is linear light in the material.
let atlasPixels;
function chalkAtlas() {
  const width = CELL * 2;
  if (!atlasPixels) {
    atlasPixels = new Uint8Array(width * width);
    for (let y = 0; y < width; y++) {
      for (let x = 0; x < width; x++) {
        const u = ((x % CELL) + 0.5) / CELL * 2 - 1;
        const v = ((y % CELL) + 0.5) / CELL * 2 - 1;
        const tilt = x < CELL ? -0.33 : 0.33;
        const r = Math.hypot(u + tilt * v, v * (y < CELL ? 1.45 : 1.1));
        const grain = 0.8 + 0.2 * Math.sin(x * 3.7 + y * 8.3 + Math.sin(x + y));
        atlasPixels[y * width + x] = 255 * grain * (1 - THREE.MathUtils.smoothstep(r, 0.08, 0.85));
      }
    }
  }
  const map = new THREE.DataTexture(atlasPixels, width, width, THREE.RedFormat);
  map.minFilter = map.magFilter = THREE.LinearFilter;
  map.needsUpdate = true;
  return map;
}

function createBurst() {
  const geometry = new THREE.InstancedBufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute([
    -0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0
  ], 3));
  geometry.setIndex([0, 1, 2, 0, 2, 3]);
  // Fixed stratified samples keep cosmetic randomness out of gameplay.
  const seeds = new Float32Array(CAPACITY * 4);
  for (let i = 0; i < CAPACITY; i++) {
    seeds[i * 4] = (i * 0.618034) % 1;
    seeds[i * 4 + 1] = (i * 0.414214) % 1;
    seeds[i * 4 + 2] = (i * 0.754878) % 1;
    seeds[i * 4 + 3] = MAX_LIFE_MS - (i * 53) % 151;
  }
  geometry.setAttribute('seed', new THREE.InstancedBufferAttribute(seeds, 4));
  const material = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, toneMapped: false,
    uniforms: {
      atlas: { value: chalkAtlas() }, tint: { value: new THREE.Color(0xd8e7ff) },
      ageMs: { value: 0 }, power: { value: 0 }
    },
    vertexShader: `
      attribute vec4 seed;
      uniform float ageMs, power;
      varying vec2 atlasUv;
      varying float opacity;
      void main() {
        float age = ageMs * 0.001;
        float t = min(1.0, ageMs / seed.w);
        float drag = (1.0 - exp(-10.0 * age)) * 0.1;
        vec3 drift = vec3((seed.x - 0.5) * 5.6, 1.9 + seed.y * 4.2, 2.6 + seed.z * 7.5);
        vec3 offset = drift * drag * power;
        offset.y -= 3.2 * age * age;
        vec4 centre = modelViewMatrix * vec4(offset, 1.0);
        float diameter = (0.24 + seed.z * 0.24) * (1.0 + t * 0.6);
        centre.xy += position.xy * diameter * length(modelViewMatrix[0].xyz);
        gl_Position = projectionMatrix * centre;
        float cell = mod(float(gl_InstanceID), 4.0);
        atlasUv = (position.xy + 0.5 + vec2(mod(cell, 2.0), floor(cell * 0.5))) * 0.5;
        opacity = (1.0 - t) * (1.0 - t) * (0.16 + 0.18 * power);
      }
    `,
    fragmentShader: `
      uniform sampler2D atlas;
      uniform vec3 tint;
      varying vec2 atlasUv;
      varying float opacity;
      void main() {
        gl_FragColor = vec4(tint, texture2D(atlas, atlasUv).r * opacity);
        #include <colorspace_fragment>
      }
    `
  });
  const burst = new THREE.Mesh(geometry, material);
  burst.name = 'cue-chalk-dust';
  burst.frustumCulled = false;
  return burst;
}

// Contact coordinates and radius are table-local. Both games have one
// active stroke at a time, so even rapid restarts reuse the same batch.
export function createBilliardCueDust(parent, radius) {
  const motion = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)');
  let burst, startedAt;
  let disposed = false;
  function spawn(tip, aim, power, now = performance.now()) {
    if (disposed || !tip || !aim || motion?.matches || !Number.isFinite(power) || power < 0.72) return;
    if (!burst) {
      burst = createBurst();
      burst.scale.setScalar(radius);
      parent.add(burst);
    }
    startedAt = now;
    burst.position.copy(tip);
    burst.rotation.y = Math.atan2(aim.x, aim.y);
    burst.geometry.instanceCount = Math.min(CAPACITY, Math.round(10 + power * 16));
    burst.material.uniforms.power.value = Math.min(1, power);
    burst.material.uniforms.ageMs.value = 0;
    burst.visible = true;
  }
  function update(now, inReplay) {
    if (!burst?.visible) return;
    const elapsed = Math.max(0, now - startedAt);
    if (inReplay || motion?.matches || elapsed >= MAX_LIFE_MS) burst.visible = false;
    else burst.material.uniforms.ageMs.value = elapsed;
  }
  function dispose() {
    disposed = true;
    if (!burst) return;
    burst.removeFromParent();
    burst.material.uniforms.atlas.value.dispose();
    burst.material.dispose();
    burst.geometry.dispose();
    burst = null;
  }
  return { spawn, update, dispose };
}
