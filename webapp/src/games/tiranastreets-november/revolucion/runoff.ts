import * as THREE from 'three';
import { drainSeconds } from './waterCycle.mjs';

// Local coordinates follow a stopped vehicle. An uneven advancing edge,
// ripples and short cascades all sample the same clock as the water meter.
export function createRunoff(root: THREE.Group, dark: boolean) {
  const group = new THREE.Group();
  root.add(group);
  group.visible = false;
  const phase = { value: 0 }, strength = { value: 0 }, spread = { value: 0 };
  const pool = new THREE.Mesh(new THREE.PlaneGeometry(10.5, 10.5).rotateX(-Math.PI / 2),
    new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -3,
      uniforms: { phase, strength, spread, tint: { value: new THREE.Color(dark ? 0x2ab5d6 : 0x9ed2ec) } },
      vertexShader: `
        varying vec2 p;
        void main() {
          p = position.xz;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
        }`,
      fragmentShader: `
        varying vec2 p;
        uniform float phase, strength, spread;
        uniform vec3 tint;
        void main() {
          vec2 v = vec2(abs(p.x),p.y);
          vec2 q = p * vec2(1., .78);
          float r = length(q);
          float grain = sin(11.2*p.x + sin(22.*p.y)) * sin(p.y*16. - 2.*p.x);
          float bank = sin(p.x * 4. + p.y) * cos(5.*p.y) * .12 + .04*grain;
          float radius = .74 + 3.04*spread + bank + .16 * sin(p.y*3.);
          float edge = radius - r;
          if (edge < 0.) discard;
          float d = length((v - vec2(1.35, .36)) * vec2(1., .54));
          float crest = sin(18. * d - 13.*phase + 1.42*grain + sin(p.x*7.+phase));
          float light = smoothstep(.5, 1., crest) * exp(-.79*d);
          float foam = (1. - smoothstep(.1, .92, d + .09 * grain)) * (.52 + .32*crest);
          foam += .72 * (1. - smoothstep(0., .11, edge)) * (.61 + .39*grain);
          vec3 water = mix(vec3(.053,.13,.18), tint, .18 + strength * (.18 + .13 * crest));
          water += strength * (vec3(.74,.89,.95)*foam + .9 * light);
          float a = smoothstep(0.,.043,edge) * (.42 + .46 * strength) * smoothstep(0., .1, spread);
          gl_FragColor = vec4(water, a);
          #include <colorspace_fragment>
        }`
    }));
  pool.position.set(0, .064, .09);
  pool.renderOrder = 1;
  // A thin sheet under the body separates into strands as the flow wanes.
  // Both sides share one shader and ride the same clock as the ripples.
  const curtain = new THREE.Mesh(new THREE.PlaneGeometry(1, 1, 22, 10),
    new THREE.ShaderMaterial({
      side: THREE.DoubleSide, transparent: true, depthWrite: false, toneMapped: false,
      uniforms: { phase, strength, tint: pool.material.uniforms.tint },
      vertexShader: `
        uniform float phase, strength;
        varying vec2 flow;
        void main() {
          flow = uv;
          float drop = 1. - uv.y;
          float width = .65 + .43 * strength;
          float fringe = .05 * sin(uv.x * 31. + phase * 5. - drop * 3.);
          vec3 v = vec3(.88 + (.36 + .34 * strength + fringe) * sqrt(drop),
            .78 - .71 * drop, .39 + (uv.x * 2. - 1.) * width);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(v, 1.);
        }`,
      fragmentShader: `
        uniform vec3 tint;
        uniform float phase, strength;
        varying vec2 flow;
        void main() {
          float h = flow.y;
          float t = phase * 11. + h * 6.;
          float x = flow.x * 41. + .47 * sin(t + flow.x * 15.);
          float channels = .53 + .21 * sin(x) + .17 * sin(1.7*x + t) + .08 * cos(4.*x - t);
          float foam = (1. - smoothstep(.0,.26,h)) * channels;
          float a = smoothstep(.44 - .34 * strength,.73,channels + .36 * foam);
          a *= 1. - smoothstep(.24, .5, abs(flow.x - .5));
          gl_FragColor = vec4(mix(tint, vec3(1.), .52 * channels + foam), a * sqrt(strength));
          #include <colorspace_fragment>
        }`
    }));
  curtain.frustumCulled = false;
  curtain.renderOrder = 2;
  const otherSide = curtain.clone();
  otherSide.scale.x = -1;
  const drops = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 0),
    new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, toneMapped: false }), 156);
  drops.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  drops.frustumCulled = false;
  drops.renderOrder = 3;
  const color = new THREE.Color();
  for (let i = 0; i < drops.count; i++) {
    drops.setColorAt(i, color.setHex(i % 3 ? 0xe6faff : dark ? 0x4eccfb : 0xb3e2ff));
  }
  group.add(pool, curtain, otherSide, drops);
  const sample = new THREE.Object3D();

  return {
    update(reserve: number, age: number, reduced: boolean) {
      group.visible = reserve > 0;
      if (!group.visible) return;
      const t = THREE.MathUtils.clamp(age / drainSeconds, 0, 1);
      phase.value = reduced ? 0 : age;
      spread.value = Math.sqrt(reserve) * (reduced ? 1 : 1 - (1 - t) ** 3);
      strength.value = Math.sqrt(reserve) * (1 - t) * (reduced ? 1 : THREE.MathUtils.smoothstep(age, 0, .24));
      curtain.visible = otherSide.visible = drops.visible = strength.value > .02;
      if (!drops.visible) return;
      drops.material.opacity = .42 + .53 * strength.value;
      const volume = Math.sqrt(strength.value);
      for (let i = 0; i < drops.count; i++) {
        const side = i % 2 ? 1 : -1;
        const u = (.618034*i + phase.value * (1.68 + .093 * (i % 9))) % 1;
        const lane = .4 + .82 * Math.sin(17.39*i) + .08 * Math.cos(3.2*i + phase.value*7);
        const radius = (.011 + .005*(i % 4)) * volume;
        if (i < 60) {
          // Long threads stretch as they drop. At the kerb they break up
          // into small, bouncing droplets that settle into the pool.
          sample.position.set(side * (.86 + u * (.29 + .38*volume)), .087 + .68*(1-u*u), lane);
          sample.scale.set(1.1*radius, .048 + .075*u, 1.5*radius);
          sample.rotation.z = side * (.94 - .71*u);
        } else {
          const reach = u * volume * (.4 + .17*(i%7));
          sample.position.set(side * (1.16 + reach), .072 + u*(1-u)*volume*(.29+.17*(i%8)), lane + reach*Math.cos(i*2.13));
          sample.scale.set(radius, radius*(1.2+u), radius);
          sample.rotation.z = side * (u - .5) * 3;
        }
        sample.updateMatrix();
        drops.setMatrixAt(i, sample.matrix);
      }
      drops.instanceMatrix.needsUpdate = true;
    },
    dispose() {
      group.removeFromParent();
      pool.geometry.dispose();
      pool.material.dispose();
      curtain.geometry.dispose();
      curtain.material.dispose();
      drops.dispose();
      drops.geometry.dispose();
      drops.material.dispose();
    }
  };
}
