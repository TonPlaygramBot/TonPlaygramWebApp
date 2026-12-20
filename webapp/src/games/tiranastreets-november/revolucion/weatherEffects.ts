import * as THREE from 'three';
import { effects, slipDuration, type begin } from './campaign.mjs';

// A small tile of value noise gives both the surface and the vapour detail.
// Stable seeds keep the animation identical across frame rates and retries.
export function createWeatherEffects() {
  const group = new THREE.Group();
  let seed = 27;
  const random = () => ((seed = Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  const grain = new THREE.DataTexture(
    Uint8Array.from({ length: 64 * 64 }, () => random() * 256), 64, 64, THREE.RedFormat
  );
  grain.wrapS = grain.wrapT = THREE.RepeatWrapping;
  grain.magFilter = THREE.LinearFilter;
  grain.minFilter = THREE.LinearMipMapLinearFilter;
  grain.generateMipmaps = true;
  grain.needsUpdate = true;

  // One instanced draw. Water starts with a ground plane, followed by groups
  // of ripples and drops. Haze reuses the first 36 quads as soft billboards.
  const seeds = [0, 0, 0, -1];
  for (let i = 0; i < 20; i++) {
    const radius = Math.sqrt((i + .5) / 20) * .78;
    const x = Math.cos(i * 2.4) * radius, z = Math.sin(i * 2.4) * radius;
    const phase = random();
    for (let j = 0; j < 10; j++) seeds.push(x, z, phase, j ? random() + .01 : 0);
  }
  // Low drifting wisps at the leading edge of the moving puddle.
  for (let i = 0; i < 32; i++) seeds.push((i / 31 - .5) * 1.8, (random() - .44) * .86, random(), -2);
  const geometry = new THREE.InstancedBufferGeometry();
  geometry.setIndex([0, 1, 2, 0, 2, 3]);
  geometry.setAttribute('position', new THREE.Float32BufferAttribute([
    -1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0
  ], 3));
  geometry.setAttribute('sampleData', new THREE.InstancedBufferAttribute(new Float32Array(seeds), 4));
  const uniforms = {
    clock: { value: 0 }, intensity: { value: 0 }, water: { value: false }, dyed: { value: false },
    extent: { value: new THREE.Vector2() }, tint: { value: new THREE.Color() }, grain: { value: grain }
  };
  const material = new THREE.ShaderMaterial({
    uniforms, transparent: true, depthWrite: false, toneMapped: false,
    polygonOffset: true, polygonOffsetFactor: -3,
    vertexShader: `
      uniform float clock;
      uniform bool water;
      uniform vec2 extent;
      attribute vec4 sampleData;
      varying vec2 uvLocal, footprint;
      varying float layer, progress, lift;
      void main() {
        uvLocal = position.xy;
        lift = position.y * .5 + .5;
        vec2 center = sampleData.xy;
        float phase = sampleData.z;
        float drop = sampleData.w;
        progress = fract(clock * (1. + .54 * phase) + phase);
        if (water && drop < -1.) {
          layer = 3.;
          progress = fract(.53 * clock + phase);
          center += vec2(.065 * (progress - .5), -.38 * progress);
          vec4 view = modelViewMatrix * vec4(center.x * extent.x, .19 + progress * .41, center.y * extent.y, 1.);
          vec2 offset = uvLocal * vec2(.79 + progress * .57, .37 + progress * .43);
          view.xy += offset;
          footprint = center + vec2(dot(offset, modelViewMatrix[0].xy), dot(offset, modelViewMatrix[2].xy)) / extent;
          gl_Position = projectionMatrix * view;
          return;
        }
        if (water && drop <= 0.) {
          layer = drop;
          float radius = .08 + progress * (.32 + .28 * phase);
          footprint = center + vec2(1., -1.) * uvLocal * (drop < 0. ? vec2(1.) : radius / extent);
          vec2 ground = footprint * extent;
          vec3 p = vec3(ground.x, drop < 0. ? .072 : .078, ground.y);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.);
          return;
        }
        vec2 offset;
        float height;
        if (water) {
          layer = 1.;
          progress = fract(progress + .21 * drop);
          float apex = .17 + .86 * drop * drop;
          vec2 spread = vec2(cos(31. * drop), sin(31. * drop));
          center += spread * (.04 + .42 * progress) / extent;
          height = .09 + 4. * progress * (1. - progress) * apex;
          // Stretch each droplet along the screen projection of its arc.
          vec3 speed = vec3(spread.x * .42, 4. * (1. - 2. * progress) * apex, spread.y * .42);
          vec2 velocity = (modelViewMatrix * vec4(speed, 0.)).xy;
          vec2 axis = normalize(velocity + vec2(.0001));
          vec2 size = vec2(.03 + .046 * length(velocity), .018 + .022 * drop);
          offset = mat2(axis, vec2(-axis.y, axis.x)) * (uvLocal * size);
        } else {
          layer = 2.;
          float i = float(gl_InstanceID);
          float angle = i * 2.4 + .14 * clock;
          progress = fract(.4142 * i + .27 * clock);
          center = vec2(cos(angle), sin(angle)) * sqrt(i / 36.) * .78;
          center.x += .085 * sin(4. * progress + i);
          float span = .72 + .51 * progress + .13 * sin(i);
          height = .51 + 1.07 * progress + .2 * sin(2.4 * i);
          offset = uvLocal * span * vec2(.38 * extent.x, .9);
          float turn = i + .48 * clock;
          uvLocal = mat2(cos(turn), sin(turn), -sin(turn), cos(turn)) * uvLocal;
        }
        vec4 view = modelViewMatrix * vec4(center.x * extent.x, height, center.y * extent.y, 1.);
        view.xy += offset;
        // Project each billboard back into the zone's local XZ ellipse.
        vec2 delta = vec2(dot(offset, modelViewMatrix[0].xy), dot(offset, modelViewMatrix[2].xy));
        footprint = center + delta / extent;
        gl_Position = projectionMatrix * view;
      }`,
    fragmentShader: `
      uniform vec3 tint;
      uniform bool dyed;
      uniform sampler2D grain;
      uniform float clock, intensity;
      varying vec2 uvLocal, footprint;
      varying float layer, progress, lift;

      float textureNoise(vec2 p) {
        return texture2D(grain, p).r * .56 + texture2D(grain, p * 2.2).r * .29
          + texture2D(grain, p * 5.1).r * .15;
      }
      void main() {
        float d = length(footprint);
        if (d > 1.) discard;
        float r = length(uvLocal);
        vec3 color;
        float alpha;
        if (layer < -.5) {
          vec2 flow = uvLocal * vec2(.26, .4);
          float wave = textureNoise(flow - vec2(0., clock * .21));
          float gleam = textureNoise(flow * vec2(.8, 1.9) + vec2(clock * .08, wave * .11));
          float foam = smoothstep(.63, .82, gleam) + smoothstep(.86, .99, d + .28 * (wave - .5));
          color = dyed ? mix(tint * .26, mix(tint, vec3(1.), .28), wave)
                       : mix(tint * vec3(.05, .14, .23), vec3(.36,.69,.86), wave);
          color = mix(color, vec3(.92, 1., 1.), clamp(foam, 0., 1.));
          alpha = .59 + .28 * foam;
        } else if (layer < .5) {
          float ring = abs(r - .85);
          float echo = abs(r - .55);
          color = mix(tint, vec3(1.), .75);
          alpha = (1. - smoothstep(.015, .14, ring) + .38 * (1. - smoothstep(.01, .11, echo)))
            * pow(1. - progress, 1.45) * smoothstep(0., .12, progress);
        } else if (layer < 1.5) {
          color = mix(vec3(1.), tint, smoothstep(.1, .95, r));
          alpha = (1. - smoothstep(.32, 1., r)) * (1. - smoothstep(.77, 1., progress))
            * smoothstep(0., .08, progress);
        } else if (layer > 2.5) {
          float fog = textureNoise(uvLocal * .096 + vec2(progress * .17, clock * .018));
          float puff = 1. - smoothstep(.05, 1., r + (.5 - fog) * .86);
          color = dyed ? mix(tint, vec3(1.), fog + lift * .36)
                       : mix(vec3(.24, .58, .77), vec3(.93, .99, 1.), fog + lift * .36);
          alpha = puff * (.22 + .34 * fog) * sin(3.14159 * progress);
        } else {
          float vapor = textureNoise(uvLocal * .086 + vec2(progress * .37, clock * .022));
          color = mix(tint * .28, mix(tint, vec3(1.), .62), vapor * .69 + lift * .31);
          float billow = 1. - smoothstep(.15, 1., r + .59 * (.5 - vapor));
          alpha = billow * (.1 + .42 * vapor) * sin(3.14159 * progress) * (1. - smoothstep(.88, 1., r));
        }
        gl_FragColor = vec4(color, alpha * intensity * (1. - smoothstep(.93, .99, d)));
        #include <colorspace_fragment>
      }`
  });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.frustumCulled = false;
  mesh.renderOrder = 1;
  group.add(mesh);
  return {
    group,
    update(type: keyof typeof effects, age: number, reducedMotion: boolean, dye = 0) {
      const { width, depth, life, color } = effects[type];
      geometry.instanceCount = type === 'water' ? seeds.length / 4 : 36;
      uniforms.water.value = type === 'water';
      uniforms.extent.value.set(width, depth);
      uniforms.dyed.value = dye !== 0;
      uniforms.tint.value.setHex(dye || color);
      uniforms.clock.value = reducedMotion ? .6 : age;
      const { smoothstep } = THREE.MathUtils;
      uniforms.intensity.value = smoothstep(age, 0, .14) * smoothstep(life - age, 0, Math.min(.55, life * .3));
    },
    dispose() {
      group.removeFromParent();
      geometry.dispose();
      material.dispose();
      grain.dispose();
    }
  };
}

// The moving puddle keeps travelling. Two little rings stay where Turi
// first lost his footing, fading away as he recovers.
export function createFootRipples() {
  const life = { value: 0 };
  const material = new THREE.ShaderMaterial({
    uniforms: { life }, transparent: true, depthWrite: false, toneMapped: false,
    polygonOffset: true, polygonOffsetFactor: -3,
    vertexShader: `
      varying vec2 p;
      void main() {
        p = uv * 2. - 1.;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
      }`,
    fragmentShader: `
      varying vec2 p;
      uniform float life;
      void main() {
        float r = length(p) + .012 * sin(27. * p.x) * sin(32. * p.y);
        float wave = sqrt(life) * .96;
        float first = 1. - smoothstep(.006, .07, abs(r - wave));
        float second = 1. - smoothstep(.01, .055, abs(r - wave + .14));
        float alpha = (first + .56 * second) * (1. - life);
        gl_FragColor = vec4(.74,.92,1.,alpha);
        #include <colorspace_fragment>
      }`
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(2.7, 2.7).rotateX(-Math.PI / 2), material);
  mesh.renderOrder = 2;
  function update(slip: ReturnType<typeof begin>['slip'], reduced: boolean) {
    mesh.visible = slip.age >= 0 && !reduced;
    if (!mesh.visible) return;
    mesh.position.set(slip.x, .119, slip.z);
    life.value = Math.min(1, slip.age / slipDuration);
  }
  return { mesh, update };
}
