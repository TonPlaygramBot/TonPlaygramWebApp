import * as THREE from 'three';
import { fountainFrame, fountainPoint } from './fountain.mjs';

// Two stage colours, shared by the translucent sheet, spray and wet paving.
const waterColor = (blue: boolean) => new THREE.Color(blue ? 0x0088c7 : 0xb7d2e5);

// One curved surface per vehicle. Vary its width along the fall and carry
// the white streaks along with the advancing front of the water.
function ribbon(black: boolean) {
  const path = new THREE.CatmullRomCurve3(Array.from({length: 21}, (_, i) => {
    const {x, y, z} = fountainPoint(i / 20, -1, black);
    return new THREE.Vector3(x, y, z);
  }));
  // Use the same time parameter as the droplets, even as the curve steepens.
  path.getPointAt = path.getPoint.bind(path);
  path.getTangentAt = path.getTangent.bind(path);
  const geometry = new THREE.TubeGeometry(path, 56, .115, 12, false);
  const material = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, toneMapped: false,
    uniforms: { time: {value: 0}, head: {value: 0}, tail: {value: 0},
      tint: {value: waterColor(black)} },
    vertexShader: `
      uniform float time;
      varying vec2 flow;
      varying float rim;
      void main() {
        flow = uv;
        float u = uv.x - time / .95;
        float foam = sin(47. * u + 18.85 * uv.y) * .022 + sin(116. * u - 31.416 * uv.y) * .016;
        vec3 p = position + normal * (.108 * uv.x * uv.x + foam * (.32 + uv.x));
        vec4 v = modelViewMatrix * vec4(p, 1.);
        rim = 1. - abs(dot(normalize(normalMatrix * normal), normalize(v.xyz)));
        gl_Position = projectionMatrix * v;
      }`,
    fragmentShader: `
      uniform float time, head, tail;
      uniform vec3 tint;
      varying vec2 flow;
      varying float rim;
      void main() {
        float u = flow.x - time / .95;
        float a = 6.283185 * flow.y;
        float ripple = sin(13. * u + 4. * a) + .42 * sin(34. * u - a);
        float streak = sin(9. * a + ripple) + .6 * sin(21. * a + 33. * u);
        float glint = smoothstep(.76, 1.55, streak);
        float edge = sin(11. * a + .4 * ripple) * .012;
        if ((flow.x > head + edge && head < 1.) || (flow.x < tail + edge && tail > 0.)) discard;
        float froth = clamp(.32 * rim * rim + glint * .42 + flow.x * flow.x * .16, 0., 1.);
        vec3 c = mix(tint * (.83 + .14 * ripple), vec3(.94, .985, 1.), froth);
        gl_FragColor = vec4(c, (.9 - .33 * rim) * (1. - .4 * flow.x));
        #include <colorspace_fragment>
      }`
  });
  return new THREE.Mesh(geometry, material);
}

// Water on the pavement lingers briefly after the last droplets arrive.
function puddle(blue: boolean) {
  const material = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, toneMapped: false,
    polygonOffset: true, polygonOffsetFactor: -2,
    uniforms: { time: {value: 0}, splash: {value: 0}, tint: {value: waterColor(blue)} },
    vertexShader: `
      varying vec2 point;
      void main() {
        point = uv * 2. - 1.;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
      }`,
    fragmentShader: `
      uniform float splash, time;
      uniform vec3 tint;
      varying vec2 point;
      void main() {
        float d = length(point) + .026 * sin(point.x * 27. + sin(point.y * 48.)) + .018 * sin(point.y * 45.);
        float wave = smoothstep(.71, 1., sin(37. * d - 11. * time));
        float grain = sin(133. * point.y - time * 6. + 3. * sin(point.x * 22. + time));
        float foam = (1. - smoothstep(.1, .52, d)) + wave * (.19 + .14 * grain);
        vec3 c = mix(tint * (.33 + grain * .08), vec3(.87,.98,1.), min(1.,foam));
        gl_FragColor = vec4(c, (.56 + .25 * foam) * (1. - smoothstep(.63, .97, d)) * splash);
        #include <colorspace_fragment>
      }`
  });
  return new THREE.Mesh(new THREE.PlaneGeometry(3.4, 2.7).rotateX(-Math.PI / 2), material);
}

// One batch of soft, moving billboards. Short wisps follow the existing
// fountain curve and a separate layer billows up from the outer verge.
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
  for (let i = 0; i < 156; i++) seeds.push((i * .618034) % 1, random(), random(), i < 112 ? 0 : 1);
  geometry.setAttribute('seed', new THREE.InstancedBufferAttribute(new Float32Array(seeds), 4));
  geometry.instanceCount = seeds.length / 4;

  const onCurve = (u: number) => {
    const { x, y, z } = fountainPoint(u, -1, blue);
    return new THREE.Vector3(x, y, z);
  };
  const start = onCurve(0), end = onCurve(1);
  const bow = onCurve(.5).sub(start.clone().lerp(end, .5));
  const material = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, toneMapped: false, side: THREE.DoubleSide,
    uniforms: {
      grain: {value: grain}, tint: {value: waterColor(blue)},
      start: {value: start}, end: {value: end}, bow: {value: bow},
      clock: {value: 0}, head: {value: 0}, tail: {value: 0}, splash: {value: 0}
    },
    vertexShader: `
      uniform float clock, head, tail, splash;
      uniform vec3 start, end, bow;
      attribute vec4 seed;
      varying vec2 point, drift;
      varying float alpha, light;
      void main() {
        vec3 center;
        vec2 size;
        float angle = seed.y * 6.283185;
        vec2 dir = vec2(cos(angle), sin(angle));
        vec2 axis = vec2(1., 0.);
        if (seed.w == 0.) {
          float u = fract(seed.x + clock / .95);
          if (u < tail || u > head) {
            gl_Position = vec4(2., 2., 2., 1.);
            return;
          }
          center = mix(start, end, u) + bow * (4. * u * (1. - u));
          center.xz += dir * (.064 + .4 * u * u) * seed.z;
          vec3 tangent = end - start + 4. * bow * (1. - 2. * u);
          vec2 flow = (modelViewMatrix * vec4(tangent, 0.)).xy;
          axis = normalize(flow + vec2(.0001));
          size = vec2(.22 + .067 * length(flow), .13 + .52 * u * u) * (.68 + .67 * seed.z);
          alpha = (.26 + .3 * u) * smoothstep(0., .105, u);
          light = .3 * seed.z;
        } else {
          if (splash <= 0.) {
            gl_Position = vec4(2., 2., 2., 1.);
            return;
          }
          float t = fract(seed.x + clock * (.69 + .55 * seed.z));
          center = end;
          center.xz += dir * t * (.55 + seed.z);
          center.x += t * .53;
          center.y += .12 + t * (.38 + .64 * seed.z) + .11 * sin(angle + t * 5.);
          size = vec2(.21 + .79 * t, .26 + .48 * t);
          alpha = sin(t * 3.141593) * .62 * splash;
          light = .18 + .67 * t;
        }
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

export function createFountain(truck: THREE.Group, black: boolean) {
  const root = new THREE.Group();
  root.name = 'Decorative curb fountain';
  const stream = ribbon(black);
  const pool = puddle(black);
  const mist = spray(black);
  const end = fountainPoint(1, -1, black);
  pool.position.copy(end);
  const drops = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 0),
    new THREE.MeshBasicMaterial({color: black ? 0x8ceaff : 0xe8f8ff, transparent: true, opacity: .68, depthWrite: false, toneMapped: false}), 270);
  drops.frustumCulled = false;
  drops.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  drops.renderOrder = 3;
  stream.renderOrder = 1;
  root.add(stream, pool, mist, drops);
  truck.add(root);
  const matrix = new THREE.Matrix4();
  const point = new THREE.Vector3();
  const seeds = Array.from({length: drops.instanceMatrix.count}, (_, i) => {
    const angle = i * 2.39996;
    const r = .33 + .67 * ((i * .7211) % 1);
    return { x: Math.cos(angle) * r, z: Math.sin(angle) * r, start: (i * .61803) % 1,
      size: .005 + .011 * ((i * .371) % 1), height: .16 + (i * .427 % 1) * .64 };
  });
  return {
    update(time: number, reduced: boolean) {
      if (!truck.visible) return;
      root.scale.x = truck.position.x > 0 ? -1 : 1;
      const { head, tail, splash } = fountainFrame(time, reduced, black);
      const clock = reduced ? 0 : time;
      mist.visible = head > tail || splash > 0;
      mist.material.uniforms.clock.value = clock;
      mist.material.uniforms.head.value = head;
      mist.material.uniforms.tail.value = tail;
      mist.material.uniforms.splash.value = splash;
      stream.visible = head > tail;
      stream.material.uniforms.head.value = head;
      stream.material.uniforms.tail.value = tail;
      stream.material.uniforms.time.value = clock;
      pool.visible = splash > 0;
      pool.material.uniforms.time.value = clock;
      pool.material.uniforms.splash.value = splash;
      let count = 0;
      for (let i = 0; i < seeds.length; i++) {
        const seed = seeds[i];
        let r = seed.size;
        if (i < 155) {
          const u = (seed.start + clock / .95) % 1;
          if (u > head || u < tail) continue;
          fountainPoint(u, -1, black, point);
          const width = .085 + .47 * u * u;
          point.x += seed.x * width;
          point.z += seed.z * width;
          r *= .6 + u;
          matrix.makeScale(r, r * (1 + 2.5 * u), r);
        } else {
          if (!splash) continue;
          const t = (seed.start + clock * 1.63) % 1;
          point.set(end.x + seed.x * t, end.y + seed.height * 4 * t * (1 - t) * splash, end.z + seed.z * t);
          r *= (2.6 - t * 1.8) * splash;
          matrix.makeScale(r, 1.5 * r, r);
        }
        drops.setMatrixAt(count++, matrix.setPosition(point));
      }
      drops.count = count;
      drops.visible = count > 0;
      if (count) drops.instanceMatrix.needsUpdate = true;
    },
    dispose() {
      root.removeFromParent();
      drops.dispose();
      mist.material.uniforms.grain.value.dispose();
      for (const object of [stream, pool, mist, drops]) {
        object.geometry.dispose();
        object.material.dispose();
      }
    }
  };
}
