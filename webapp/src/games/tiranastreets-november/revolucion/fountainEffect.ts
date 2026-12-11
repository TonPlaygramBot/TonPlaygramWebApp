import * as THREE from 'three';
import { fountainFrame, fountainPoint } from './fountain.mjs';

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
    uniforms: { time: {value: 0}, head: {value: 0}, tail: {value: 0} },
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
      varying vec2 flow;
      varying float rim;
      void main() {
        float u = flow.x - time / .95;
        float a = 6.283185 * flow.y;
        float ripple = sin(13. * u + 4. * a) + .42 * sin(34. * u - a);
        float streak = sin(9. * a + ripple) + .6 * sin(21. * a + 33. * u);
        float glint = smoothstep(.12, 1.55, streak);
        float edge = sin(11. * a + .4 * ripple) * .012;
        if ((flow.x > head + edge && head < 1.) || (flow.x < tail + edge && tail > 0.)) discard;
        float froth = clamp(.17 + rim * .65 + glint * .52 + flow.x * flow.x * .37, 0., 1.);
        vec3 c = mix(vec3(.08, .43, .69), vec3(.96, 1., 1.), froth);
        gl_FragColor = vec4(c, .53 + .42 * froth);
        #include <colorspace_fragment>
      }`
  });
  return new THREE.Mesh(geometry, material);
}

// Water on the pavement lingers briefly after the last droplets arrive.
function puddle() {
  const material = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, toneMapped: false,
    polygonOffset: true, polygonOffsetFactor: -2,
    uniforms: { time: {value: 0}, splash: {value: 0} },
    vertexShader: `
      varying vec2 point;
      void main() {
        point = uv * 2. - 1.;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
      }`,
    fragmentShader: `
      uniform float splash, time;
      varying vec2 point;
      void main() {
        float d = length(point) + .026 * sin(point.x * 27. + sin(point.y * 48.)) + .018 * sin(point.y * 45.);
        float wave = smoothstep(.66, 1., sin(32. * d - 12. * time));
        float foam = (1. - smoothstep(.05, .5, d)) + wave * .43;
        vec3 c = mix(vec3(.045,.18,.23), vec3(.87,.98,1.), min(1.,foam));
        gl_FragColor = vec4(c, (.56 + .25 * foam) * (1. - smoothstep(.63, .97, d)) * splash);
        #include <colorspace_fragment>
      }`
  });
  return new THREE.Mesh(new THREE.PlaneGeometry(2.6, 2.15).rotateX(-Math.PI / 2), material);
}

export function createFountain(truck: THREE.Group, black: boolean) {
  const root = new THREE.Group();
  root.name = 'Decorative curb fountain';
  const stream = ribbon(black);
  const pool = puddle();
  const end = fountainPoint(1, -1, black);
  pool.position.copy(end);
  const drops = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 0),
    new THREE.MeshBasicMaterial({color: 0xdff9ff, transparent: true, opacity: .79, depthWrite: false, toneMapped: false}), 270);
  drops.frustumCulled = false;
  drops.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  drops.renderOrder = 2;
  stream.renderOrder = 1;
  root.add(stream, pool, drops);
  truck.add(root);
  const matrix = new THREE.Matrix4();
  const point = new THREE.Vector3();
  const seeds = Array.from({length: drops.instanceMatrix.count}, (_, i) => {
    const angle = i * 2.39996;
    const r = .33 + .67 * ((i * .7211) % 1);
    return { x: Math.cos(angle) * r, z: Math.sin(angle) * r, start: (i * .61803) % 1,
      size: .009 + .019 * ((i * .371) % 1), height: .16 + (i * .427 % 1) * .59 };
  });
  return {
    update(time: number, reduced: boolean) {
      if (!truck.visible) return;
      root.scale.x = truck.position.x > 0 ? -1 : 1;
      const { head, tail, splash } = fountainFrame(time, reduced, black);
      const clock = reduced ? 0 : time;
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
      for (const object of [stream, pool, drops]) {
        object.geometry.dispose();
        object.material.dispose();
      }
    }
  };
}
