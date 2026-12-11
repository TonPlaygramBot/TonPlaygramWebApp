import * as THREE from 'three';
import { artDuration, burstTimes } from './artActions.mjs';

// Local skyline positions and contrasting colours for each beat of the celebration.
const blooms = [
  [-2.8, 8.1, -16, 0xff1641, 0xffad24],
  [2.9, 8.4, -17, 0x008bff, 0x15ffeb],
  [-.3, 9.4, -19, 0x982eff, 0xff36af],
  [-2.4, 7.7, -17, 0x00b78a, 0xffdb40],
  [1.3, 8.6, -16, 0xff2842, 0xffb52e]
];

// Each billboard is one sample along a glimmering trail. A single clock drives
// all of them, so pause and frame skips preserve the timing of the sound cues.
export function createFireworks() {
  const group = new THREE.Group();
  const duration = artDuration('fireworks');
  const origins: number[] = [], rays: number[] = [], sparks: number[] = [], colors: number[] = [];
  const color = new THREE.Color();
  burstTimes.forEach((beat, round) => {
    const [x, y, z, primary, accent] = blooms[round];
    const count = round === 4 ? 112 : 72;
    function trail(dx: number, dy: number, dz: number, life: number, tint: number, phase: number) {
      color.setHex(tint);
      const samples = life < 0 ? 26 : 14;
      for (let j = samples - 1; j >= 0; j--) {
        const tail = j / samples;
        origins.push(x, y, z, beat);
        rays.push(dx, dy, dz, life);
        sparks.push(phase, j * .019, 1 - tail, j === 0 ? 1 : 0);
        colors.push(color.r, color.g, color.b);
      }
    }
    // A curled streak of light precedes each bloom. Negative lifetime marks
    // these streaks for the shader's pre-beat animation.
    trail(x * .32 + .5, 4.7, -1, -.61, accent, round);
    for (let i = 0; i < count; i++) {
      const angle = i * 2.399963 + round;
      const depth = round === 1 ? Math.sin(angle * 2) * .36 : (i + .5) * 2 / count - 1;
      const inner = i % 3 === 0;
      const scallop = round === 2 ? 1 + .18 * Math.cos(angle * 5) : 1;
      const span = (round === 4 ? 4.15 : 3.2) * (inner ? .61 : 1) * scallop * (1 + .09 * Math.sin(i * 10));
      const radius = span * Math.sqrt(1 - depth * depth);
      trail(Math.cos(angle) * radius, Math.sin(angle) * radius, depth * span,
        1.12 + .25 * Math.sin(i * 31 + round), inner ? accent : primary, i * 1.7 + round);
    }
    // Fine, independently fading flecks in the space between the larger trails.
    for (let i = 0; i < count; i++) {
      const angle = i * 2.41, radius = 2.8 + Math.sin(i * 5.5);
      origins.push(x, y, z, beat);
      rays.push(radius * Math.cos(angle), radius * Math.sin(angle), Math.cos(i), 1.1 + .24 * Math.sin(i));
      sparks.push(i, .11 + .09 * Math.cos(i * 4.3), .9, .15);
      color.setHex(i % 2 ? 0xffcc55 : primary);
      colors.push(color.r, color.g, color.b);
    }
  });

  const geometry = new THREE.InstancedBufferGeometry();
  geometry.setIndex([0, 1, 2, 0, 2, 3]);
  geometry.setAttribute('position', new THREE.Float32BufferAttribute([
    -1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0
  ], 3));
  geometry.setAttribute('origin', new THREE.InstancedBufferAttribute(new Float32Array(origins), 4));
  geometry.setAttribute('ray', new THREE.InstancedBufferAttribute(new Float32Array(rays), 4));
  geometry.setAttribute('spark', new THREE.InstancedBufferAttribute(new Float32Array(sparks), 4));
  geometry.setAttribute('tint', new THREE.InstancedBufferAttribute(new Float32Array(colors), 3));
  geometry.instanceCount = colors.length / 3;
  const clock = { value: 0 };
  const material = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: { age: clock },
    vertexShader: `
      uniform float age;
      attribute vec4 origin, ray, spark;
      attribute vec3 tint;
      varying vec2 offset;
      varying vec4 glow;
      varying float white;
      void main() {
        float t = age - origin.w;
        bool comet = ray.w < 0.0;
        float life = abs(ray.w);
        float elapsed = t + (comet ? life : 0.0);
        float sampleTime = elapsed - spark.y;
        if (sampleTime < 0.0 || sampleTime > life || elapsed > life + .08) {
          gl_Position = vec4(2., 2., 2., 1.);
          return;
        }
        float fade = 1.0 - smoothstep(life * .46, life + .08, elapsed);
        float twinkle = pow(.5 + .5 * sin(29.0 * sampleTime + spark.x), 6.0);
        vec3 p = origin.xyz;
        if (comet) {
          float u = sampleTime / life;
          p -= ray.xyz * (1.0 - u);
          p.x += .24 * sin(6.283 * u);
          fade = 1.0 - smoothstep(life, life + .08, elapsed);
        } else {
          p += ray.xyz * (1.0 - exp(-2.9 * sampleTime));
          p.y -= 1.45 * sampleTime * sampleTime;
        }
        float size = (.14 + .095 * spark.w) * (.44 + .56 * spark.z);
        size *= (comet ? 1.55 : 1.0) * (.88 + .75 * twinkle);
        vec4 view = modelViewMatrix * vec4(p, 1.0);
        view.xy += position.xy * size;
        gl_Position = projectionMatrix * view;
        offset = position.xy;
        glow = vec4(tint, fade * spark.z * (.70 + .3 * twinkle));
        white = spark.w * (1.7 + twinkle * 2.5);
      }`,
    fragmentShader: `
      varying vec2 offset;
      varying vec4 glow;
      varying float white;
      void main() {
        float r = length(offset);
        float rim = 1.0 - smoothstep(.16, 1.0, r);
        float star = (1.0 - smoothstep(.0, .075, abs(offset.x * offset.y))) * (1.0 - smoothstep(.2, 1., r));
        float core = 1.0 - smoothstep(.03, .27, r);
        gl_FragColor = vec4(glow.rgb * 1.35 + core * white, glow.a * min(1., rim * rim + star * .5));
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
