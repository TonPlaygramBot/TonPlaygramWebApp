import * as THREE from 'three';
import { artDuration, burstTimes, festivalColors } from './artActions.mjs';

// A low opening, a higher cool-coloured passage and a red-and-gold finale.
const blooms = [
  { at: [-2.8, 8.1, -16], accent: 0xffab32, shape: 'peony', count: 60 },
  { at: [2.9, 8.4, -17], accent: 0xff384a, shape: 'ring', count: 54 },
  { at: [-.3, 9.4, -19], accent: 0xfff4bf, shape: 'dahlia', count: 72 },
  { at: [-2.6, 9, -17], accent: 0xd2fff5, shape: 'star', count: 66 },
  { at: [2.6, 9.1, -17], accent: 0xffb6f3, shape: 'ring', count: 54 },
  { at: [.4, 10, -18], accent: 0xffbff1, shape: 'peony', count: 68 },
  { at: [-2.4, 8.3, -17], accent: 0xff6927, shape: 'willow', count: 64 },
  { at: [2.2, 8.6, -16], accent: 0xfff4c4, shape: 'star', count: 70 },
  { at: [0, 9.2, -17], accent: 0xffc051, shape: 'finale', count: 100 }
];

export function createFireworks() {
  const group = new THREE.Group();
  const duration = artDuration('fireworks');
  const origins: number[] = [], rays: number[] = [], sparks: number[] = [], colors: number[] = [];
  const counts: number[] = [];
  const color = new THREE.Color();
  // Vary the arcs without changing them on replay or at a different frame rate.
  let seed = 27;
  const random = () => ((seed = Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;

  burstTimes.forEach((_, round) => {
    const { at: [x, y, z], accent, shape, count } = blooms[round];
    const primary = festivalColors[round];
    // One billboard per wisp, ember or short segment of a curved luminous trail.
    // Width < 0 marks a wisp. A zero time span marks a single point of light.
    function sample(dx: number, dy: number, dz: number, life: number, tint: number,
      phase: number, width: number, delay: number, span: number, opacity: number) {
      origins.push(x, y, z, round);
      rays.push(dx, dy, dz, life);
      sparks.push(phase, width, delay, span);
      color.setHex(tint);
      colors.push(color.r, color.g, color.b, opacity);
    }

    // Overlapping puffs trace each bloom outward, then curl up in the breeze.
    // Draw them first so the sparks stay crisp over the soft backlight.
    for (let i = 0; i < 11; i++) {
      const angle = (i + random() * .6) * 2 * Math.PI / 11;
      const span = (2.6 + random() * .8) * (shape === 'finale' ? 1.23 : 1);
      const slope = shape === 'willow' ? .68 * Math.sin(angle) + .35 : Math.sin(angle);
      for (let j = 0; j < 4; j++) {
        const r = span * (.1 + j * .26);
        sample(r * Math.cos(angle), r * slope, -.65, 1.65 + random() * .6,
          i % 3 ? primary : accent, angle + random(), -.68 - random() * .36 + j * .09,
          j * .105, 0, .24 + random() * .14);
      }
    }
    function trail(dx: number, dy: number, dz: number, life: number, tint: number) {
      const phase = random() * Math.PI * 2;
      const width = .1 + random() * .055;
      const length = (.3 + random() * .17) * (shape === 'willow' ? 1.5 : 1);
      const steps = 8;
      for (let j = steps - 1; j >= 0; j--) {
        const fade = 1 - j / steps;
        sample(dx, dy, dz, life, tint, phase, width * (.55 + .45 * fade),
          j * length / steps, length / steps, fade * (.6 + random() * .4));
      }
      sample(dx, dy, dz, life, tint, phase, width * 1.87, 0, 0, 1);
    }

    for (let i = 0; i < count; i++) {
      const angle = (i + random() * .68) * Math.PI * 2 / count;
      const inner = random() < .28;
      const depth = shape === 'ring' ? .55 * Math.cos(angle) : shape === 'star' ? .18 * Math.sin(angle) : 2 * random() - 1;
      let span = 3.1 + random() * .65;
      if (shape === 'dahlia') span *= .92 + .26 * Math.cos(angle * 6);
      if (shape === 'star') span *= .84 + .32 * Math.sin(angle * 5);
      if (shape === 'finale') span *= 1.25;
      if (inner) span *= .49 + .2 * random();
      const radius = span * Math.sqrt(1 - depth * depth);
      const dx = Math.cos(angle) * radius, dz = depth * span;
      const dy = shape === 'willow' ? (random() * .9 - .18) * radius : Math.sin(angle) * radius;
      const life = (shape === 'willow' ? 1.17 : .77) + random() * .52;
      const tint = (inner && random() < .6) || (shape === 'finale' && i % 11 === 0) ? accent : primary;
      trail(dx, dy, dz, life, tint);
      // Tiny gold flecks separate from the fading tips.
      for (let j = 0; j < 2; j++) {
        sample(dx + random() - .5, dy + random() - .5, dz, 1.15 + random() * .56,
          j ? 0xffad38 : tint, random() * 6.28, .12, .08 + random() * .28, 0, .86);
      }
    }
    counts.push(origins.length / 4);
  });

  const geometry = new THREE.InstancedBufferGeometry();
  geometry.setIndex([0, 1, 2, 0, 2, 3]);
  geometry.setAttribute('position', new THREE.Float32BufferAttribute([
    -1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0
  ], 3));
  for (const [name, data] of Object.entries({ origin: origins, ray: rays, spark: sparks, tint: colors })) {
    geometry.setAttribute(name, new THREE.InstancedBufferAttribute(new Float32Array(data), 4));
  }
  geometry.instanceCount = origins.length / 4;
  const grain = new THREE.DataTexture(
    Uint8Array.from({ length: 64 * 64 }, () => random() * 256), 64, 64, THREE.RedFormat
  );
  grain.wrapS = grain.wrapT = THREE.RepeatWrapping;
  grain.magFilter = THREE.LinearFilter;
  grain.minFilter = THREE.LinearMipmapLinearFilter;
  grain.generateMipmaps = true;
  grain.needsUpdate = true;
  const clock = { value: 0 }, calm = { value: false };
  const sky = burstTimes.map(beat => new THREE.Vector3(0, 0, beat));
  const material = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: { age: clock, duration: { value: duration }, reduced: calm, grain: { value: grain }, sky: { value: sky } },
    vertexShader: `
      uniform float age, duration;
      uniform vec3 sky[${burstTimes.length}];
      uniform bool reduced;
      attribute vec4 origin, ray, spark, tint;
      varying vec4 glow;
      varying vec2 offset;
      varying float halfSpan, shine;

      vec3 drift(float t, mat2 sector) {
        vec3 arc = ray.xyz * (1. - exp(-2.85 * t));
        arc.xz = sector * arc.xz;
        if (spark.y < 0.) {
          float eddy = spark.x + 2. * t;
          return arc + t * vec3(.77 + .21 * sin(eddy), .48 + .16 * cos(eddy), 0.);
        }
        arc.y -= t * t * (1.35 + .35 * sin(spark.x));
        arc.x += t * (.37 + .11 * sin(spark.x + 7. * t));
        return arc;
      }

      void main() {
        vec3 opening = sky[int(origin.w)];
        float elapsed = age - opening.z;
        // A fixed, fully opened flower in reduced motion. Only opacity changes.
        float t = (reduced ? .58 : elapsed) - spark.z;
        float life = reduced ? 1.65 : ray.w;
        if (elapsed < 0. || t < 0. || elapsed > life) {
          gl_Position = vec4(2., 2., 2., 1.);
          return;
        }
        bool smoke = spark.y < 0.;
        bool point = spark.w == 0.;
        float fade = 1. - smoothstep(life * .54, life, elapsed);
        if (reduced) fade *= .78 * smoothstep(0., .52, elapsed);
        float twinkle = reduced ? .22 : pow(.5 + .5 * sin((17. + 5. * cos(spark.x)) * t + spark.x), 5.);
        float flash = reduced ? 0. : 1. - smoothstep(.0, .22, elapsed);
        // Rotate the whole silhouette so rings and stars remain face-on
        // even after a quarter turn. The wind still moves in world space.
        float c = cos(opening.x), s = sin(opening.x);
        mat2 sector = mat2(c, s, -s, c);
        vec3 center = drift(t, sector);
        vec3 flower = origin.xyz;
        flower.xz = sector * flower.xz;
        // Looking down must never bring the centre to street level.
        flower.y += opening.y > 0. ? 13. * opening.y : 2.4 * (exp(2.95 * opening.y) - 1.);
        vec4 view = modelViewMatrix * vec4(flower + center, 1.);
        float width = abs(spark.y);
        glow = vec4(tint.rgb, tint.a * fade * (1. - smoothstep(duration - (reduced ? .65 : .38), duration, age)));
        shine = point ? (.38 + twinkle * 3.) : .035;
        if (smoke) {
          shine = -1. - spark.x - .45 * t;
          width *= .4 + .91 * t;
          glow.rgb = mix(tint.rgb * 1.45, vec3(.094, .032, .065), smoothstep(.24, 1.6, t));
          glow.a *= smoothstep(0., .25, t);
        } else {
          if (point) width *= .72 + .78 * twinkle;
          glow.rgb = mix(tint.rgb, vec3(.95, .105, .008), smoothstep(.76, 1.45, t));
          glow.a *= .74 + .26 * twinkle;
          shine += flash * .55;
        }
        vec2 delta = vec2(0.);
        if (!point) {
          vec3 span = drift(max(0., t - spark.w), sector) - center;
          delta = (modelViewMatrix * vec4(span, 0.)).xy;
        }
        // Stretch the quad between successive samples for a continuous trail.
        float len = length(delta);
        vec2 axis = len > .00001 ? delta / len : vec2(1., 0.);
        halfSpan = .5 * len / width;
        offset = position.xy * vec2(1. + halfSpan, 1.);
        view.xy += .5 * delta + width * mat2(axis, vec2(-axis.y, axis.x)) * offset;
        gl_Position = projectionMatrix * view;
      }`,
    fragmentShader: `
      uniform sampler2D grain;
      varying vec4 glow;
      varying vec2 offset;
      varying float halfSpan, shine;
      void main() {
        vec2 uv = vec2(max(abs(offset.x) - halfSpan, 0.), offset.y);
        float r2 = dot(uv, uv);
        if (r2 > 1.) discard;
        if (shine < 0.) {
          vec2 p = offset * .061 + vec2(shine, .47 * shine);
          float mist = texture2D(grain, p).r * .62 + texture2D(grain, p * 2.3).r * .26
            + texture2D(grain, p * 4.9).r * .12;
          float puff = 1. - smoothstep(.06, .97, r2 + (.5 - mist) * .68);
          gl_FragColor = vec4(glow.rgb * (.67 + .72 * mist), glow.a * puff * (.4 + mist));
        } else {
          float filament = exp(-9. * r2);
          float halo = exp(-3.2 * r2);
          float glint = max(shine - 1.2, 0.) * exp(-115. * min(uv.x * uv.x, uv.y * uv.y)) * (1. - r2);
          float hot = exp(-62. * r2) * shine + glint * .25;
          gl_FragColor = vec4(glow.rgb * 1.25 + hot * vec3(1., .65, .31), glow.a * min(1., filament + halo * .46 + glint * .3));
        }
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  });
  const particles = new THREE.Mesh(geometry, material);
  particles.frustumCulled = false;
  group.add(particles);
  group.visible = false;
  return {
    group,
    update(age: number, reduced: boolean, blooms: { yaw: number; pitch: number }[]) {
      clock.value = age;
      calm.value = reduced;
      geometry.instanceCount = 0;
      if (age < duration) {
        for (let i = 0; i < sky.length && age >= burstTimes[i]; i++) {
          sky[i].set(blooms[i].yaw, blooms[i].pitch, burstTimes[i]);
          geometry.instanceCount = counts[i];
        }
      }
      group.visible = geometry.instanceCount > 0;
    },
    dispose() {
      group.removeFromParent();
      geometry.dispose();
      material.dispose();
      grain.dispose();
    }
  };
}
