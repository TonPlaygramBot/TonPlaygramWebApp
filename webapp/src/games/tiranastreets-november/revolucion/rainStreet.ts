import * as THREE from 'three';

// Gallery only. Keep the noise, pavement grains, curb litter and wisps fixed
// in street coordinates as the camera moves between the two service vehicles.
export function createRainStreet() {
  const group = new THREE.Group();
  let seed = 1291;
  const random = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  const grain = new THREE.DataTexture(Uint8Array.from({ length: 128 * 128 }, () => random() * 256),
    128, 128, THREE.RedFormat);
  const clock = { value: 0 };
  const loaded = { value: 0 };
  const stone = new THREE.TextureLoader().load('/assets/tirana-streets/environment/asphalt_02-diff.jpg',
    () => { loaded.value = 1; });
  stone.colorSpace = THREE.SRGBColorSpace;
  stone.anisotropy = 4;
  for (const map of [grain, stone]) {
    map.wrapS = map.wrapT = THREE.RepeatWrapping;
    map.magFilter = THREE.LinearFilter;
    map.minFilter = THREE.LinearMipmapLinearFilter;
    map.generateMipmaps = true;
    map.needsUpdate = true;
  }

  const street = new THREE.ShaderMaterial({
    uniforms: { clock, grain: { value: grain }, road: { value: stone }, loaded },
    toneMapped: false, polygonOffset: true, polygonOffsetFactor: -1,
    vertexShader: `
      varying vec2 p;
      varying vec3 view;
      void main() {
        p = position.xz;
        vec4 eye = modelViewMatrix * vec4(position, 1.);
        view = -eye.xyz * mat3(modelViewMatrix);
        gl_Position = projectionMatrix * eye;
      }`,
    fragmentShader: `
      uniform sampler2D grain, road;
      uniform float clock, loaded;
      varying vec2 p;
      varying vec3 view;
      float noise(vec2 at) { return texture2D(grain, at).r; }
      float stripe(float d, float w) {
        float pixel = max(.008, fwidth(d));
        return 1. - smoothstep(w - pixel * .5, w + pixel * .5, abs(d));
      }
      void main() {
        vec2 st = p / 5.4;
        vec3 stone = mix(vec3(.115), texture2D(road, st).rgb, loaded);
        float n = noise(p * .023) * .53 + noise(p * .071) * .29 + noise(p * .21) * .18;
        float pebble = noise(p * .56);
        float wet = smoothstep(.27, .68, n + .12 * (pebble - .5));
        float x = abs(p.x);
        vec3 base = stone * vec3(.87,.96,1.08) * (1.1 - wet * .59);
        float dash = 1. - smoothstep(1.22, 1.27, abs(mod(p.y + 2., 6.) - 3.));
        float lanes = stripe(x - 4.42, .068) * dash + stripe(x - 9.65, .08);
        float middle = stripe(x - .098, .038);
        base += vec3(.41,.4,.36) * (lanes + .76 * middle) * (.19 + .7 * pebble);
        // Cool sky reflected at a low angle. Broken bright patches follow the
        // sky corridor between the two rows of trees along the boulevard.
        vec3 eye = normalize(view);
        vec2 wind = vec2(.032, -.07) * clock;
        float ripples = noise(p * vec2(.22,.75) + wind) - .5;
        float gleam = noise(p * vec2(.31,1.28) + wind * .91);
        float sky = 1. - smoothstep(.11, .69, abs(eye.x + .09 * ripples + .12 * (n - .5)));
        float edge = 1. - smoothstep(.7, 1., x / 11.);
        float fresnel = pow(clamp(1. - eye.y, 0., 1.), 3.);
        float shine = (.03 + .43 * fresnel) * wet * (.31 + .69 * sky) * edge;
        vec3 sheen = vec3(.57,.74,.96) * (.85 + .59 * ripples + .3 * gleam);
        vec3 result = mix(base, sheen, shine);
        float glints = smoothstep(.72, .97, gleam + .37 * ripples);
        result += glints * shine * vec3(.64,.78,.93);
        result = mix(result, vec3(.38,.47,.57), smoothstep(19., 68., length(view)) * .73);
        gl_FragColor = vec4(result, 1.);
        #include <colorspace_fragment>
      }`
  });
  // The shared scene disposer traverses materials. These sampler uniforms
  // are local to this layer, so release them when its material is disposed.
  street.addEventListener('dispose', () => { stone.dispose(); grain.dispose(); });
  const bed = new THREE.PlaneGeometry(22, 84).rotateX(-Math.PI / 2).translate(0, .019, -30);
  group.add(new THREE.Mesh(bed, street));

  // Small clumps of damp leaves and grit, denser towards the two gutters.
  const litter = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1),
    new THREE.MeshLambertMaterial(), 290);
  const chip = new THREE.Object3D();
  const tint = new THREE.Color();
  const colors = [0x262832, 0x4b4640, 0x1c2228, 0x655038, 0x473723, 0x98724a];
  for (let i = 0; i < litter.count; i++) {
    const curb = i < 108;
    const x = (i % 2 ? 1 : -1) * (curb ? 7.4 + 2.6 * random() : 1.2 + 6.2 * random());
    const z = -6 - random() * (curb ? 28 : 16);
    const r = .014 + .061 * random() ** 2;
    const leaf = i % 4 === 0;
    chip.scale.set(leaf ? r * 1.8 : r, leaf ? .008 : .46 * r, r * .64);
    chip.position.set(x, .023 + chip.scale.y, z);
    chip.rotation.set(.16 * random(), random() * Math.PI, .11 * random());
    chip.updateMatrix();
    litter.setMatrixAt(i, chip.matrix);
    litter.setColorAt(i, tint.setHex(colors[(leaf ? 3 : 0) + i % 3]));
  }
  group.add(litter);

  // Near the camera the wisps are shallow, with denser banks behind the
  // trucks. Animate only the sampling coordinates, so pausing never pops.
  const haze = new THREE.ShaderMaterial({
    uniforms: { clock, grain: { value: grain } },
    transparent: true, depthWrite: false, toneMapped: false,
    vertexShader: `
      uniform float clock;
      varying vec2 point;
      varying float opacity, phase, clearance;
      void main() {
        point = position.xy;
        phase = float(gl_InstanceID) * 2.39996;
        vec4 eye = modelViewMatrix * vec4(instanceMatrix[3].xyz, 1.);
        vec2 span = vec2(instanceMatrix[0].x, instanceMatrix[1].y);
        opacity = instanceMatrix[2].z * smoothstep(.7, 3., -eye.z);
        vec2 shift = span * (point + vec2(.14 * sin(.42 * clock + phase), .1 * sin(.9 * clock + phase)));
        clearance = (instanceMatrix[3].y + dot(shift, modelViewMatrix[1].xy) - .02) / span.y;
        eye.xy += shift;
        gl_Position = projectionMatrix * eye;
      }`,
    fragmentShader: `
      uniform sampler2D grain;
      uniform float clock;
      varying vec2 point;
      varying float opacity, phase, clearance;
      float noise(vec2 at) { return texture2D(grain, at).r; }
      void main() {
        vec2 drift = vec2(-.019, .011) * clock;
        vec2 p = point * vec2(.062,.033) + vec2(phase,.63 * phase);
        float curl = noise(p + drift * .59);
        p.y += .022 * (curl - .5);
        float fog = .51 * curl + .29 * noise(p * 2.07 + drift) +
          .14 * noise(p * 4.1 + drift * 1.35) + .06 * noise(p * 8.2 + drift * 1.8);
        float shape = 1. - smoothstep(.03, .99, dot(point,point) + (.5 - fog) * .56);
        float density = opacity * shape * smoothstep(.14, .76, fog) * smoothstep(.0, .39, clearance);
        vec3 mist = mix(vec3(.28,.52,.76), vec3(.89,.96,1.), fog);
        gl_FragColor = vec4(mist, density);
        #include <colorspace_fragment>
      }`
  });
  const banks = new THREE.InstancedMesh(new THREE.PlaneGeometry(2, 2), haze, 60);
  banks.frustumCulled = false;
  banks.renderOrder = 3;
  const matrix = new THREE.Matrix4();
  let count = 0;
  function wisp(x: number, y: number, z: number, width: number, height: number, density: number) {
    banks.setMatrixAt(count++, matrix.makeScale(width, height, density).setPosition(x, y, z));
  }
  for (let i = 0; i < 12; i++) {
    wisp((random() - .5) * 25, .94 + random(), -25 - random() * 16, 9, 3.5, .21);
  }
  for (let i = 0; i < 48; i++) {
    const side = i % 2 ? 1 : -1;
    const q = (i >> 1) / 24;
    const x = side * (1.1 + 5.7 * q + .55 * Math.sin(q * 11));
    const z = -6.9 - 5.7 * q - random() * 1.45 - (side > 0 ? 1.5 : 0);
    const radius = .26 + random() * .59;
    wisp(x, radius * (.38 + .32 * random()), z, 1.16 + random() * 1.54, radius, .29 + .18 * random());
  }
  group.add(banks);
  return { group, update(time: number, reduced: boolean) { clock.value = reduced ? 0 : time; } };
}
