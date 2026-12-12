import * as THREE from 'three';
import { artDuration, burstTimes, festivalColors, festivalFrame } from './artActions.mjs';

// Each effect owns a small tile and can be disposed independently.
export function festivalGrain(random: () => number) {
  const grain = new THREE.DataTexture(
    Uint8Array.from({length: 128 * 128}, () => random() * 256), 128, 128, THREE.RedFormat
  );
  grain.wrapS = grain.wrapT = THREE.RepeatWrapping;
  grain.minFilter = THREE.LinearMipmapLinearFilter;
  grain.magFilter = THREE.LinearFilter;
  grain.generateMipmaps = grain.needsUpdate = true;
  return grain;
}

// Reflected colour in drifting haze, set to the same beats as the skyline.
// One instanced draw, with soft opacity for smoke and additive light for glints.
export function createFestivalGlow() {
  const group = new THREE.Group();
  group.name = 'Festival • illuminated haze';
  group.visible = false;
  let seed = 2701;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const grain = festivalGrain(random);

  const geometry = new THREE.InstancedBufferGeometry();
  geometry.setIndex([0, 1, 2, 0, 2, 3]);
  geometry.setAttribute('position', new THREE.Float32BufferAttribute([
    -1,-1,0, 1,-1,0, 1,1,0, -1,1,0
  ], 3));
  // Layer order: reflected light, haze, diffuse halo, glowing motes.
  const particles: number[] = [0,0,0,0];
  for (const layer of [1,2,3]) {
    if (layer === 2) {
      particles.push(2,0,0,0);
      continue;
    }
    for (const beat of burstTimes) {
      const count = layer === 1 ? 13 : 54;
      for (let i = 0; i < count; i++) {
        particles.push(layer, beat + .23 * random(), (i + random()) / count, random());
      }
    }
  }
  geometry.setAttribute('sampleData', new THREE.InstancedBufferAttribute(new Float32Array(particles), 4));
  geometry.instanceCount = particles.length / 4;
  const uniforms = {
    age: {value: 0}, pulse: {value: 0}, strength: {value: 0},
    wash: {value: new THREE.Color(festivalColors[0])},
    center: {value: new THREE.Vector3()}, grain: {value: grain}
  };
  const material = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, toneMapped: false, uniforms,
    blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    vertexShader: `
      uniform float age, pulse, strength;
      uniform vec3 center;
      attribute vec4 sampleData;
      varying vec2 coord;
      varying vec4 mvData;
      void main() {
        vec2 corner = position.xy;
        float layer = sampleData.x;
        float t = age - sampleData.y;
        float angle = sampleData.z * 6.283185;
        float seed = sampleData.w;
        float opacity = strength;
        vec3 p = center;
        vec2 span = vec2(.82);
        float heat = pulse;
        if (layer < .5) {
          // The colour wash lies flat on the street, clear of the paving.
          p.y = .068;
          p.xz += vec2(corner.x, -corner.y) * vec2(2.25, 1.65);
          span = vec2(0.);
        } else if (layer < 1.5 || layer > 2.5) {
          bool smoke = layer < 1.5;
          float life = smoke ? 1.18 + seed * .98 : .42 + seed * .69;
          if (t < 0. || t > life) {
            gl_Position = vec4(2., 2., 2., 1.);
            return;
          }
          float u = t / life;
          float swirl = angle + .35 * sin(3.8 * t + seed * 5.);
          float radius = (.19 + .72 * seed) * (.4 + 1.4 * u);
          p.xz += radius * vec2(cos(swirl), sin(swirl));
          opacity *= smoothstep(0., .095, t) * (1. - smoothstep(.46, 1., u));
          if (smoke) {
            p.x += .39 * t;
            p.z -= .18 + .64 * t;
            p.y += .36 * sin(angle) + t * (.09 + seed * .43);
            // Thin the foreground wisps so the stars remain legible.
            float foreground = (modelViewMatrix * vec4(p - center, 0.)).z;
            opacity *= 1. - .72 * smoothstep(-.18, .27, foreground);
            span = vec2(1.24, .96) * (.28 + .28 * seed + u * .54);
            heat = (1. - smoothstep(.08, .75, u)) * (.4 + .6 * pulse);
          } else {
            p.y += -.24 + .4 * cos(angle * 3.) + t * (.2 + 1.04 * seed);
            p.x += .14 * sin(angle + t * 6.);
            span = vec2(.033, .048) * (.7 + seed * .64);
            opacity *= .73 + .27 * sin(21. * t + angle);
            heat = 1. - u;
          }
        }
        coord = corner;
        mvData = vec4(layer, opacity, heat, seed);
        vec4 eye = modelViewMatrix * vec4(p, 1.);
        eye.xy += span * corner;
        gl_Position = projectionMatrix * eye;
      }`,
    fragmentShader: `
      uniform sampler2D grain;
      uniform float age;
      uniform vec3 wash;
      varying vec2 coord;
      varying vec4 mvData;
      void main() {
        float d = dot(coord, coord);
        if (d > 1.) discard;
        float layer = mvData.x;
        float alpha = mvData.y;
        float heat = mvData.z;
        float seed = mvData.w;
        vec3 color = wash;
        float cover = 0.;
        if (layer < .5) {
          float mottling = texture2D(grain, coord * vec2(.28,.95)).r;
          alpha *= (.76 + .36 * mottling) * (.18 + .34 * heat) * pow(1. - d, 3.);
        } else if (layer < 1.5) {
          vec2 uv = .054 * coord + vec2(seed, 3.4 * seed);
          uv += vec2(-.011, -.015) * age;
          float curl = texture2D(grain, uv).r;
          uv.y += .029 * (curl - .5);
          float n = .48 * curl + .28 * texture2D(grain, uv * 2.35).r
            + .16 * texture2D(grain, uv * 4.42).r + .08 * texture2D(grain, uv * 9.6).r;
          float edge = 1. - smoothstep(.08, .98, d + (.5 - n) * .92);
          alpha *= .28 * edge * smoothstep(.2, .83, n);
          color = mix(vec3(.36, .415, .48) * (.67 + .64 * n), wash, heat);
          cover = .95 - .23 * heat;
        } else if (layer < 2.5) {
          alpha *= (.2 + .55 * heat) * exp(-4.5 * d) * (1. - d);
        } else {
          color = mix(wash, vec3(1., .87, .53), exp(-32. * d) * heat);
          alpha *= .47 * exp(-4. * d) + .86 * exp(-27. * d);
        }
        gl_FragColor = vec4(color, cover * alpha);
        #include <colorspace_fragment>
        gl_FragColor.rgb *= alpha;
      }`
  });
  const layer = new THREE.Mesh(geometry, material);
  layer.frustumCulled = false;
  layer.renderOrder = 3;
  group.add(layer);

  const duration = artDuration('fireworks');
  return {
    group,
    update(showAge: number, reduced: boolean, center?: THREE.Vector3, firstPerson = false) {
      group.visible = showAge >= .38 && showAge < duration;
      if (!group.visible) return;
      if (center) uniforms.center.value.copy(center);
      else uniforms.center.value.set(0, 1.2, -.65);
      // Reduced motion keeps a steady pool of red light and still smoke.
      const frame = festivalFrame(showAge, reduced);
      uniforms.age.value = reduced ? 1.45 : showAge;
      uniforms.pulse.value = reduced ? .14 : frame.glow;
      uniforms.wash.value.setHex(festivalColors[reduced ? 0 : Math.max(0,frame.lit-1)]);
      uniforms.strength.value = THREE.MathUtils.smoothstep(showAge, .38, .72)
        * THREE.MathUtils.smoothstep(duration - showAge, 0, .86) * (reduced ? .55 : 1)
        * (firstPerson ? .42 : 1);
      geometry.instanceCount = reduced ? 2 + 13 * burstTimes.length : particles.length / 4;
    },
    dispose() {
      group.removeFromParent();
      geometry.dispose();
      material.dispose();
      grain.dispose();
    }
  };
}
