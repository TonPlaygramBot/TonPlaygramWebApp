import * as THREE from 'three';
import { artDuration, burstTimes } from './artActions.mjs';

// Local skyline positions, colours and silhouettes for the five beats.
const blooms = [
  { at: [-2.8, 8.1, -16], colors: [0xff132b, 0xffb52e], shape: 'peony', count: 74 },
  { at: [2.9, 8.4, -17], colors: [0x0071ff, 0x32efff], shape: 'ring', count: 60 },
  { at: [-.3, 9.4, -19], colors: [0x9e22ff, 0xff318c], shape: 'dahlia', count: 87 },
  { at: [-2.4, 7.7, -17], colors: [0x00a569, 0xffae2c], shape: 'willow', count: 72 },
  { at: [1.3, 8.6, -16], colors: [0xff1a22, 0xffa823], shape: 'finale', count: 118 }
];

export function createFireworks() {
  const group = new THREE.Group();
  const duration = artDuration('fireworks');
  const origins: number[] = [], rays: number[] = [], sparks: number[] = [], colors: number[] = [];
  const color = new THREE.Color();
  // Vary the arcs without changing them on replay or at a different frame rate.
  let seed = 27;
  const random = () => ((seed = Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;

  burstTimes.forEach((beat, round) => {
    const { at: [x, y, z], colors: [primary, accent], shape, count } = blooms[round];
    // One billboard per wisp, ember or short segment of a curved luminous trail.
    // Width < 0 marks a wisp. A zero time span marks a single point of light.
    function sample(dx: number, dy: number, dz: number, life: number, tint: number,
      phase: number, width: number, delay: number, span: number, opacity: number) {
      origins.push(x, y, z, beat);
      rays.push(dx, dy, dz, life);
      sparks.push(phase, width, delay, span);
      color.setHex(tint);
      colors.push(color.r, color.g, color.b, opacity);
    }

    // Smoke drifts behind the light and outlasts each burst.
    for (let i = 0; i < 19; i++) {
      const angle = random() * 2 * Math.PI, r = .4 + random() * 2.1;
      sample(r * Math.cos(angle), r * Math.sin(angle), -.5, 1.35 + random() * .55,
        i % 3 ? 0x716974 : 0xf3e6d5, angle, -.65 - random(), 0, 0, .075 + random() * .12);
    }
    function trail(dx: number, dy: number, dz: number, life: number, tint: number) {
      const phase = random() * Math.PI * 2;
      const width = (.085 + random() * .055) * (life < 0 ? 1.45 : 1);
      const length = life < 0 ? .38 : (.25 + random() * .19) * (shape === 'willow' ? 1.6 : 1);
      const steps = life < 0 ? 18 : 11;
      for (let j = steps - 1; j >= 0; j--) {
        const fade = 1 - j / steps;
        sample(dx, dy, dz, life, tint, phase, width * (.55 + .45 * fade),
          j * length / steps, length / steps, fade * (.6 + random() * .4));
      }
      sample(dx, dy, dz, life, tint, phase, width * 1.87, 0, 0, 1);
    }

    // Negative lifetime denotes the curling comet before each beat.
    trail(x * .32 + .5, 4.7, -1, -.61, accent);
    for (let i = 0; i < count; i++) {
      const angle = (i + random() * .68) * Math.PI * 2 / count;
      const inner = random() < .28;
      const depth = shape === 'ring' ? .55 * Math.cos(angle) : 2 * random() - 1;
      let span = 3.1 + random() * .65;
      if (shape === 'dahlia') span *= .92 + .26 * Math.cos(angle * 6);
      if (shape === 'finale') span *= 1.25;
      if (inner) span *= .49 + .2 * random();
      const radius = span * Math.sqrt(1 - depth * depth);
      const dx = Math.cos(angle) * radius, dz = depth * span;
      const dy = shape === 'willow' ? (random() * .9 - .18) * radius : Math.sin(angle) * radius;
      const life = (shape === 'willow' ? 1.17 : .77) + random() * .52;
      const tint = inner || (shape === 'finale' && random() < .42) ? accent : primary;
      trail(dx, dy, dz, life, tint);
      // Tiny gold flecks separate from the fading tips.
      for (let j = 0; j < 2; j++) {
        sample(dx + random() - .5, dy + random() - .5, dz, 1.15 + random() * .56,
          j ? 0xffad38 : tint, random() * 6.28, .12, .08 + random() * .28, 0, .86);
      }
    }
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
  const clock = { value: 0 };
  const material = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: { age: clock, duration: { value: duration } },
    vertexShader: `
      uniform float age, duration;
      attribute vec4 origin, ray, spark, tint;
      varying vec4 glow;
      varying vec2 offset;
      varying float halfSpan, shine;

      vec3 drift(float t) {
        if (ray.w < 0.) {
          float u = t / -ray.w;
          return (.18 * sin(6.283 * u)) * vec3(1., 0., 0.) - ray.xyz * (1. - u);
        }
        vec3 arc = ray.xyz * (1. - exp(-2.85 * t));
        if (spark.y < 0.) return arc + vec3(.79, .42, 0.) * t;
        arc.y -= t * t * (1.35 + .35 * sin(spark.x));
        arc.x += t * (.37 + .11 * sin(spark.x + 7. * t));
        return arc;
      }

      void main() {
        float elapsed = age - origin.w - min(0., ray.w);
        float t = elapsed - spark.z, life = abs(ray.w);
        if (t < 0. || elapsed > life) {
          gl_Position = vec4(2., 2., 2., 1.);
          return;
        }
        bool smoke = spark.y < 0.;
        bool point = spark.w == 0.;
        float fade = 1. - smoothstep(life * (ray.w < 0. ? .95 : .54), life, elapsed);
        float twinkle = pow(.5 + .5 * sin((21. + 5. * cos(spark.x)) * t + spark.x), 5.);
        float flash = 1. - smoothstep(.0, .22, elapsed);
        vec4 view = modelViewMatrix * vec4(origin.xyz + drift(t), 1.);
        float width = abs(spark.y);
        glow = vec4(tint.rgb, tint.a * fade * (1. - smoothstep(duration - .3, duration, age)));
        shine = point ? (.38 + twinkle * 3.) : .035;
        if (smoke) {
          shine = -1.;
          width *= .34 + .9 * t;
          glow.rgb += vec3(1., .62, .26) * flash;
          glow.a *= smoothstep(0., .17, t);
        } else {
          if (point) width *= .72 + .78 * twinkle;
          glow.rgb = mix(tint.rgb, vec3(1., .29, .035), smoothstep(.71, 1.3, t));
          glow.a *= .74 + .26 * twinkle;
          if (ray.w > 0.) shine += flash * .68;
        }
        vec2 delta = vec2(0.);
        if (!point) {
          vec3 span = drift(max(0., t - spark.w)) - drift(t);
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
      varying vec4 glow;
      varying vec2 offset;
      varying float halfSpan, shine;
      void main() {
        vec2 uv = vec2(max(abs(offset.x) - halfSpan, 0.), offset.y);
        float r2 = dot(uv, uv);
        if (r2 > 1.) discard;
        if (shine < 0.) {
          float wisps = .79 + .13 * sin(12. * offset.x + 3. * sin(8. * offset.y)) + .08 * sin(19. * offset.y);
          gl_FragColor = vec4(glow.rgb, glow.a * wisps * (1. - smoothstep(.05, 1., r2)));
        } else {
          float filament = exp(-9. * r2);
          float halo = exp(-3.2 * r2);
          float glint = max(shine - 1.2, 0.) * exp(-115. * min(uv.x * uv.x, uv.y * uv.y)) * (1. - r2);
          float hot = exp(-62. * r2) * shine + glint * .25;
          gl_FragColor = vec4(glow.rgb * 1.25 + hot, glow.a * min(1., filament + halo * .46 + glint * .3));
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
    update(age: number) {
      clock.value = age;
      group.visible = age >= 0 && age < duration;
    },
    dispose() {
      group.removeFromParent();
      geometry.dispose();
      material.dispose();
    }
  };
}
