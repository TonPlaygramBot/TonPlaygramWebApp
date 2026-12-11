import * as THREE from 'three';
import { driftPeriod, sprayFrame, sprayPoint } from './windSprayPath.mjs';

// A single draw for three overlapping layers of streaks, wisps and fine spray.
const waterColor = (blue: boolean) => new THREE.Color(blue ? 0x006c98 : 0xc5d7de);

function spray(blue: boolean) {
  let seed = 15;
  const random = () => ((seed = Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  const grain = new THREE.DataTexture(
    Uint8Array.from({ length: 64 * 64 }, () => random() * 256), 64, 64, THREE.RedFormat
  );
  grain.wrapS = grain.wrapT = THREE.RepeatWrapping;
  grain.magFilter = THREE.LinearFilter;
  grain.minFilter = THREE.LinearMipmapLinearFilter;
  grain.generateMipmaps = true;
  grain.needsUpdate = true;
  const geometry = new THREE.InstancedBufferGeometry();
  geometry.setIndex([0, 1, 2, 0, 2, 3]);
  geometry.setAttribute('position', new THREE.Float32BufferAttribute([
    -1,-1,0, 1,-1,0, 1,1,0, -1,1,0
  ], 3));
  const seeds: number[] = [];
  for (let i = 0; i < 1800; i++) seeds.push((i * .618034) % 1, random(), random(), i < 320 ? 0 : i < 520 ? 1 : 2);
  geometry.setAttribute('seed', new THREE.InstancedBufferAttribute(new Float32Array(seeds), 4));
  geometry.instanceCount = seeds.length / 4;

  const onCurve = (u: number) => {
    const { x, y, z } = sprayPoint(u, -1, blue);
    return new THREE.Vector3(x, y, z);
  };
  const start = onCurve(0), end = onCurve(1);
  const bow = onCurve(.5).sub(start.clone().lerp(end, .5));
  const material = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, toneMapped: false, side: THREE.DoubleSide,
    uniforms: {
      grain: {value: grain}, tint: {value: waterColor(blue)},
      start: {value: start}, end: {value: end}, bow: {value: bow},
      clock: {value: 0}, head: {value: 0}, tail: {value: 0}, period: {value: driftPeriod}
    },
    vertexShader: `
      uniform float clock, head, tail, period;
      uniform vec3 start, end, bow;
      attribute vec4 seed;
      varying vec2 point, drift;
      varying float alpha, light;
      void main() {
        float u = fract(seed.x + clock / period);
        if (u < tail || u > head) {
          gl_Position = vec4(2., 2., 2., 1.);
          return;
        }
        vec3 center = mix(start, end, u) + bow * (4. * u * (1. - u));
        vec3 tangent = end - start + 4. * bow * (1. - 2. * u);
        vec2 flow = (modelViewMatrix * vec4(tangent, 0.)).xy;
        vec2 axis = normalize(flow + vec2(.0001));
        float roll = sin(48. * u - 32. * clock) + sin(93. * u - 75. * clock);
        float width = .069 + .54 * u * (.88 + .12 * roll);
        float angle = seed.y * 6.283185;
        vec2 offset = vec2(cos(angle), sin(angle)) * sqrt(seed.z) * width;
        vec2 size;
        if (seed.w == 0.) {
          center.yz += offset * .64;
          size = vec2(.32 + .44 * seed.z, width * (.35 + .62 * seed.y));
          alpha = .88;
          light = -.38 + .52 * seed.z;
        } else if (seed.w == 1.) {
          center.yz += offset * 1.06;
          size = vec2(.36 + .83 * seed.z, width * (1.4 + .92 * seed.y));
          alpha = .31;
          light = .23 + .29 * seed.z;
        } else {
          center.yz += offset * (1.2 + 1.8 * seed.z);
          center.y -= u * u * seed.z;
          size = vec2(.017 + .088 * seed.z, .004 + .014 * seed.y);
          alpha = .86;
          light = .85;
        }
        // Feather the outer edge until only airborne specks remain.
        size.x = min(size.x, .13 + u * 14.);
        alpha *= 1. - smoothstep(.58, 1., u);
        center.y += roll * width * .11;
        point = position.xy;
        drift = seed.yz + vec2(.041, -.077) * clock;
        vec4 view = modelViewMatrix * vec4(center, 1.);
        view.xy += mat2(axis, vec2(-axis.y, axis.x)) * (point * size);
        gl_Position = projectionMatrix * view;
      }`,
    fragmentShader: `
      uniform sampler2D grain;
      uniform vec3 tint;
      varying vec2 point, drift;
      varying float alpha, light;
      void main() {
        float r2 = dot(point, point);
        if (r2 > 1.) discard;
        vec2 uv = point * .072 + drift;
        float n = .53 * texture2D(grain, uv).r + .31 * texture2D(grain, uv * 2.7).r
          + .16 * texture2D(grain, uv * 6.1).r;
        float puff = 1. - smoothstep(.04, 1., r2 + (.5 - n) * .93);
        float foam = clamp(light + (n - .44) * 1.8, 0., 1.);
        // Preserve the blue centre through overlapping translucent wisps.
        vec3 c = mix(tint, vec3(1.), vec3(foam * foam * foam, foam, foam));
        gl_FragColor = vec4(c, alpha * puff * smoothstep(.23, .81, n) * (1. - r2));
        #include <colorspace_fragment>
      }`
  });
  material.forceSinglePass = true;
  const mesh = new THREE.Mesh(geometry, material);
  mesh.frustumCulled = false;
  mesh.renderOrder = 2;
  return mesh;
}

export function createWindSpray(truck: THREE.Group, black: boolean) {
  const mist = spray(black);
  mist.name = 'Windblown water';
  truck.add(mist);
  const uniforms = mist.material.uniforms;
  return {
    update(time: number, reduced: boolean, pair = false) {
      // The empty gallery has a shared crosswind. The march keeps both
      // bands on the far side of the parked vehicles.
      mist.scale.x = pair || truck.position.x > 0 ? -1 : 1;
      const {head, tail} = sprayFrame(time, reduced, black);
      mist.visible = head > tail;
      uniforms.clock.value = reduced ? 0 : time;
      uniforms.head.value = head;
      uniforms.tail.value = tail;
    },
    dispose() {
      mist.removeFromParent();
      uniforms.grain.value.dispose();
      mist.geometry.dispose();
      mist.material.dispose();
    }
  };
}
