import * as THREE from 'three';

// One instanced pass for the airy backwash, breaking foam and individual drops.
// Evaluate from the pose clock so pausing and replaying never reseed a splash.
export function createStepSpray() {
  const group = new THREE.Group();
  group.name = 'Turi • street splash';
  group.visible = false;
  let seed = 127;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const noise = new THREE.DataTexture(
    Uint8Array.from({ length: 128 * 128 }, () => random() * 256), 128, 128, THREE.RedFormat
  );
  noise.wrapT = noise.wrapS = THREE.RepeatWrapping;
  noise.minFilter = THREE.LinearMipmapLinearFilter;
  noise.magFilter = THREE.LinearFilter;
  noise.generateMipmaps = noise.needsUpdate = true;

  const geometry = new THREE.InstancedBufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute([
    -1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0
  ], 3));
  geometry.setIndex([0, 1, 2, 0, 2, 3]);
  const motion: number[] = [], shape: number[] = [];
  for (const layer of [0, 1, 2]) {
    const count = [100, 390, 2200][layer];
    for (let i = 0; i < count; i++) {
      const landing = random() < .39;
      const crest = !landing && random() < .71;
      const angle = random() * Math.PI * 2;
      const speed = 1.2 + 5.2 * random();
      const x = crest ? (random() + random() - .79) * 4.6 : Math.cos(angle) * speed;
      const z = crest ? -1.2 - random() * 2.7 : Math.sin(angle) * speed * .58;
      const y = crest ? 2.2 + random() * 4.7 : 1 + random() * (landing ? 3.8 : 2.4);
      const time = (landing ? .695 : .015) + random() * (landing ? .105 : .17);
      const width = [.24, .042, .004][layer] * (1 + random() ** 2 * 2);
      motion.push(x, y, z, time);
      shape.push(width, random(), layer, random() - .5);
    }
  }
  geometry.instanceCount = shape.length / 4;
  geometry.setAttribute('motion', new THREE.InstancedBufferAttribute(new Float32Array(motion), 4));
  geometry.setAttribute('shape', new THREE.InstancedBufferAttribute(new Float32Array(shape), 4));
  const material = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, toneMapped: false,
    uniforms: { age: { value: -1 }, noiseMap: { value: noise } },
    vertexShader: `
      uniform float age;
      attribute vec4 motion, shape;
      varying vec2 coord;
      varying vec3 params;
      void main() {
        float t = max(0., age - motion.w);
        bool mist = shape.z < .5;
        bool drop = shape.z > 1.5;
        float fade = smoothstep(0., .05, t) * (1. - smoothstep(1.15, 1.65, age));
        vec3 p = vec3(shape.w * .5, .035, -.21);
        vec3 velocity = motion.xyz;
        float radius = shape.x;
        if (mist) {
          p += velocity * (.34 * (1. - exp(-3.5 * t)));
          p.y *= 1. - smoothstep(.32, 1.5, t);
          p.x += .45 * t;
          radius *= .5 + t * 1.55;
          fade *= .39 * (1. - smoothstep(.2, 1.17, t));
        } else {
          p += velocity * t;
          p.y -= 5.6 * t * t;
          velocity.y -= 11.2 * t;
          fade *= smoothstep(0., .09, p.y);
          if (!drop) {
            fade *= .8 * (1. - smoothstep(.16, .65, t));
            radius *= .5 + t * 1.5;
          }
        }
        if (fade <= .001) { gl_Position = vec4(2., 2., 2., 1.); return; }
        vec4 mv = modelViewMatrix * vec4(p, 1.);
        vec2 direction = (modelViewMatrix * vec4(velocity, 0.)).xy;
        float stretch = mist ? 0. : length(direction) * (drop ? .006 : .023);
        vec2 axis = direction / max(.001, length(direction));
        mv.xy += axis * position.y * (radius + stretch)
               + vec2(axis.y, -axis.x) * position.x * radius;
        coord = position.xy;
        params = vec3(fade, shape.y + .048 * t, shape.z);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: `
      uniform sampler2D noiseMap;
      varying vec2 coord;
      varying vec3 params;
      void main() {
        float edge = max(0., 1. - dot(coord, coord));
        float opacity = edge;
        if (params.z < 1.5) {
          vec2 uv = .026 * coord + params.y;
          float n = .44 * texture2D(noiseMap, uv).r
                  + .33 * texture2D(noiseMap, uv * 3.7).r
                  + .23 * texture2D(noiseMap, uv * 13.5).r;
          opacity = edge * smoothstep(.22, .71, n * (.62 + .55 * edge));
        }
        gl_FragColor = vec4(mix(vec3(.62, .8, .92), vec3(1.), min(1., opacity + params.z * .45)), opacity * params.x);
        #include <colorspace_fragment>
      }
    `
  });
  material.addEventListener('dispose', () => noise.dispose());
  const mesh = new THREE.Mesh(geometry, material);
  mesh.frustumCulled = false;
  group.add(mesh);
  return {
    group,
    update(age: number, reduced: boolean) {
      group.visible = !reduced && age >= 0 && age < 1.65;
      material.uniforms.age.value = age;
    }
  };
}
