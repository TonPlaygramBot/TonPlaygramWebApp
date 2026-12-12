import * as THREE from 'three';

// One translucent patch per truck. Trace the reflected eye ray against a
// simplified cab and body in local space, without a second city render.
export function createWetStreet(truck: THREE.Group, black: boolean) {
  let seed = black ? 27 : 17;
  const grain = new THREE.DataTexture(
    Uint8Array.from({ length: 128 * 128 }, () => (seed = Math.imul(seed, 16807) >>> 0) >>> 24),
    128, 128, THREE.RedFormat
  );
  grain.wrapS = grain.wrapT = THREE.RepeatWrapping;
  grain.magFilter = THREE.LinearFilter;
  grain.minFilter = THREE.LinearMipmapLinearFilter;
  grain.generateMipmaps = true;
  grain.needsUpdate = true;

  const time = { value: 0 }, night = { value: 0 }, lit = { value: 1 }, brake = { value: 0 };
  const material = new THREE.ShaderMaterial({
    uniforms: {
      time, night, lit, brake, grain: { value: grain }, hood: { value: black ? 3.09 : 3.28 },
      roof: { value: black ? 2.39 : 2.97 }, paint: { value: new THREE.Color(black ? 0x283644 : 0xc6d0da) }
    },
    transparent: true, depthWrite: false, toneMapped: false,
    polygonOffset: true, polygonOffsetFactor: -2,
    vertexShader: `
      varying vec3 view;
      varying vec2 p;
      void main() {
        p = position.xz;
        vec4 eye = modelViewMatrix * vec4(position, 1.);
        view = -eye.xyz * mat3(modelViewMatrix);
        gl_Position = projectionMatrix * eye;
      }`,
    fragmentShader: `
      varying vec3 view;
      varying vec2 p;
      uniform float time, hood, roof, night, lit, brake;
      uniform vec3 paint;
      uniform sampler2D grain;
      float noise(vec2 at) { return texture2D(grain, at).r; }
      float band(float x, float halfWidth, float softness) {
        return 1. - smoothstep(halfWidth, halfWidth + softness, abs(x));
      }
      void main() {
        float shore = noise(p * .021) * .47 + noise(p * .052) * .34 + noise(p * .134) * .19;
        vec2 unit = (p + vec2(0., .98)) / vec2(5.47, 7.42);
        float rim = length(unit);
        float wet = (1. - smoothstep(.53, .98, rim)) * smoothstep(.22, .57, shore - .14 * rim);
        if (wet < .015) discard;

        // Short ripples break up the sky and long reflections near grazing angles.
        vec2 drift = vec2(.014, -.021) * time;
        float swell = noise(p * .089 + drift) - .5;
        float wave = noise(p * vec2(.24, .56) - drift) - .5;
        float glitter = noise(p * .93);
        vec3 ray = normalize(view);
        ray.xz += vec2(swell + .7 * wave, wave) * .087;
        ray.y = max(.012, ray.y + wave * .047 + .018 * (glitter - .5));
        vec2 slope = ray.xz / ray.y;
        vec2 slopeInv = mix(vec2(-1.), vec2(1.), step(vec2(0.), slope)) / max(abs(slope), vec2(.0001));
        vec2 a = (p - vec2(1.1, hood)) * slopeInv;
        vec2 b = (p + vec2(1.1, hood)) * slopeInv;
        vec2 entry = min(a, b), exitAt = max(a, b);
        float h = max(.36, max(entry.x, entry.y));
        float top = min(roof, min(exitAt.x, exitAt.y));
        float body = 1. - smoothstep(-.08, .14, h - top);
        vec2 hit = p - slope * h;
        float front = smoothstep(-.11, .11, entry.y - entry.x);
        // Hide the edge-on sliver of a panel when ripples carry the ray
        // across its grazing angle. It would otherwise sparkle at a pixel.
        float incidence = mix(abs(ray.x), abs(ray.z), front);
        body *= .13 + .87 * smoothstep(.04, .35, incidence);
        float glass = smoothstep(roof * .61, roof * .67, h) * step(hit.y, -.94);
        vec3 reflection = mix(paint, vec3(.04,.082,.125), glass);
        reflection = mix(reflection, vec3(.014,.054,.19), band(h - 1.4, .075, .175));
        reflection *= .17 + .75 * smoothstep(.75, 1.15, h);
        float grille = band(hit.x, .56, .05) * band(h - .93, .23, .06) * front;
        reflection *= 1. - grille * .82;
        vec3 sky = mix(vec3(.31,.42,.57), vec3(.055,.086,.12), smoothstep(.07, .74, ray.y));
        vec3 tint = mix(sky, reflection, body);
        tint += vec3(.12,.28,.48) * max(0., wave + .8 * swell) * (1. - body);
        tint *= mix(vec3(1.), vec3(.12,.17,.24), night);
        // Sample just the pair of lamps facing this camera. Orbit views can
        // see the lower tail lights as a braking truck comes to rest.
        float back = step(0., ray.z);
        vec2 lens = p - slope * mix(.92, .575, back);
        vec2 delta = vec2(abs(lens.x) - .81, lens.y - mix(-hood - .15, hood + .05, back));
        float lamps = lit * exp(-dot(delta * delta, vec2(23., 1.4))) * smoothstep(.2, .75, abs(ray.z));
        float glow = lamps * (.69 + glitter * .7 + wave * .57);
        vec3 tail = vec3(1.,.025,.01) * (.24 + .76 * brake);
        tint += mix(vec3(1., .82, .52), tail, back) * glow;
        float dark = band(p.x, .84, .84) * band(p.y, hood - .2, .76);
        tint *= (1. - .91 * dark) * (.78 + .35 * glitter);
        float alpha = wet * (.52 + .17 * body + .42 * lamps + .09 * swell);
        gl_FragColor = vec4(tint, min(.92, alpha));
        #include <colorspace_fragment>
      }`
  });
  const plane = new THREE.PlaneGeometry(11, 15).rotateX(-Math.PI / 2).translate(0, 0, -.98);
  const patch = new THREE.Mesh(plane, material);
  patch.name = 'Street · wet paving';
  patch.position.y = .04;
  patch.renderOrder = -1;
  truck.add(patch);
  return {
    update(elapsed: number, reduced: boolean, darkness = 0, active = true, braking = 0) {
      time.value = reduced ? 0 : elapsed;
      night.value = darkness;
      lit.value = active ? 1 : 0;
      brake.value = braking;
    },
    dispose() {
      patch.removeFromParent();
      plane.dispose();
      material.dispose();
      grain.dispose();
    }
  };
}
