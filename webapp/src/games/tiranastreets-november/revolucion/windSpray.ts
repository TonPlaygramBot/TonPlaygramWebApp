import * as THREE from 'three';
import { bindWaterMonitor } from './waterMonitor';
import { flowSeconds } from './waterCycle.mjs';
import { driftPeriod, sprayHead, sprayPoint } from './windSprayPath.mjs';

export type WaterCue = {type: string; source?: string; x: number; z: number; y?: number; age: number; waterDye?: number};

// A single draw for three overlapping layers of streaks, wisps and fine spray.
const waterColor = (blue: boolean) => blue ? 0x006c98 : 0xc5d7de;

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
      grain: {value: grain}, tint: {value: new THREE.Color(waterColor(blue))}, dyed: {value: false},
      start: {value: start}, end: {value: end}, bow: {value: bow},
      clock: {value: 0}, head: {value: 0}, period: {value: driftPeriod},
      live: {value: false}, intensity: {value: 1}
    },
    vertexShader: `
      uniform float clock, head, period, intensity;
      uniform bool live;
      uniform vec3 start, end, bow;
      attribute vec4 seed;
      varying vec2 point, drift;
      varying float alpha, light;
      void main() {
        point = position.xy;
        drift = seed.yz + vec2(.041, -.077) * clock;
        float u = fract(seed.x + clock / period);
        if (u > head) {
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
        // Keep the rotating cross-section normal to the visible curve.
        vec3 side = normalize(vec3(-tangent.z, 0., tangent.x));
        vec3 rise = normalize(cross(side, tangent));
        vec3 radial = offset.x * rise + offset.y * side;
        vec2 size;
        if (live && seed.w == 2. && seed.z > .74) {
          // Reuse part of the existing particle budget for low rolling
          // vapour and glints that spring up around the moving end.
          float v = fract(seed.x + clock * (1.55 + seed.y));
          float radius = .06 + v * (1.45 + .53 * sin(seed.x * 48.));
          vec3 dir = vec3(sin(angle), 0., cos(angle));
          float peak = .24 + .89 * seed.x;
          center = end + radius * dir;
          center.y += 4. * v * (1. - v) * peak;
          vec3 velocity = dir * radius + vec3(0., 4. * (1. - 2. * v) * peak, 0.);
          vec2 splatter = (modelViewMatrix * vec4(velocity, 0.)).xy;
          axis = normalize(splatter + vec2(.0001));
          bool fog = seed.z > .948;
          size = fog ? vec2(.17 + .54*v, .23 + .43*v)
            : vec2(.023 + .024*length(splatter), .011 + .009*seed.y);
          alpha = (fog ? .26 : .94) * (1. - smoothstep(.52, 1., v));
          light = .48 + .45 * seed.x;
        } else if (seed.w == 0.) {
          center += radial * .64;
          size = vec2(.32 + .44 * seed.z, width * (.35 + .62 * seed.y));
          alpha = .88;
          light = -.38 + .52 * seed.z;
        } else if (seed.w == 1.) {
          center += radial * 1.06;
          size = vec2(.36 + .83 * seed.z, width * (1.4 + .92 * seed.y));
          alpha = .31;
          light = .23 + .29 * seed.z;
        } else {
          center += radial * (1.2 + 1.8 * seed.z);
          center.y -= u * u * seed.z;
          size = vec2(.017 + .088 * seed.z, .004 + .014 * seed.y);
          alpha = .86;
          light = .85;
        }
        // The gallery dissolves into the air. Keep a connected white
        // centre through the last section of a live street wave.
        if (!live || seed.w != 2. || seed.z <= .74) {
          size.x = min(size.x, .105 + u * 14.);
          if (!live) alpha *= 1. - smoothstep(.58, 1., u);
          else {
            alpha *= 1. - .6 * smoothstep(.88, 1., u);
            light += .22 * smoothstep(.68, 1., u);
          }
          center.y += roll * width * .11;
        }
        vec4 view = modelViewMatrix * vec4(center, 1.);
        // Bound near-eye overdraw without masking the warning on the road.
        alpha *= intensity * smoothstep(.25, 1.45, -view.z);
        size = min(size, vec2(.245 * max(0., -view.z)));
        view.xy += mat2(axis, vec2(-axis.y, axis.x)) * (point * size);
        gl_Position = projectionMatrix * view;
      }`,
    fragmentShader: `
      uniform sampler2D grain;
      uniform vec3 tint;
      uniform bool dyed;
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
        // Neutral highlights on tinted water keep the brown mist warm.
        float core = foam * foam * foam;
        vec3 c = mix(tint, vec3(1.), dyed ? vec3(core) : vec3(core, foam, foam));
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

export function createWindSpray(truck: THREE.Group, black: boolean, monitor: THREE.Mesh) {
  const mist = spray(black);
  mist.name = 'Windblown water';
  truck.add(mist);
  const aim = bindWaterMonitor(monitor, mist);
  const uniforms = mist.material.uniforms;
  const galleryEnd = uniforms.end.value.clone();
  const galleryBow = uniforms.bow.value.clone();
  return {
    update(time: number, reduced: boolean, pair: boolean, flowAge: number, wave?: WaterCue, dye = 0) {
      const live = !!wave && wave.age >= 0 && wave.age < flowSeconds;
      const head = wave ? (live && flowAge >= 0 ? 1 : 0) : sprayHead(flowAge, reduced);
      mist.visible = head > 0;
      uniforms.head.value = head;
      uniforms.live.value = live;
      if (!mist.visible) { aim(); return; }
      uniforms.dyed.value = dye !== 0;
      uniforms.tint.value.setHex(dye || waterColor(black));
      if (wave) {
        // Both points are in this gathering's own street frame. Invert only
        // the mount transform, so rotated districts cannot shift the splash.
        const x = wave.x - truck.position.x, z = wave.z - truck.position.z;
        const c = Math.cos(truck.rotation.y), s = Math.sin(truck.rotation.y);
        mist.scale.x = 1;
        uniforms.end.value.set(x*c - z*s, (wave.y ?? .12) - truck.position.y, x*s + z*c);
        uniforms.bow.value.set(0, .8, 0);
        if (wave.type==='rescue' && !reduced) uniforms.head.value=Math.min(1,wave.age/.48);
        uniforms.clock.value = reduced ? 0 : wave.age;
        uniforms.period.value = .48;
        uniforms.intensity.value = (.52 + .48 * THREE.MathUtils.smoothstep(wave.age, 0, .17))
          * (1 - THREE.MathUtils.smoothstep(wave.age, flowSeconds - .37, flowSeconds));
      } else {
        mist.scale.x = pair || truck.position.x > 0 ? -1 : 1;
        uniforms.end.value.copy(galleryEnd);
        uniforms.bow.value.copy(galleryBow);
        uniforms.clock.value = reduced ? 0 : time;
        uniforms.period.value = driftPeriod;
        uniforms.intensity.value = 1;
      }
      aim();
    },
    dispose() {
      mist.removeFromParent();
      uniforms.grain.value.dispose();
      mist.geometry.dispose();
      mist.material.dispose();
    }
  };
}
