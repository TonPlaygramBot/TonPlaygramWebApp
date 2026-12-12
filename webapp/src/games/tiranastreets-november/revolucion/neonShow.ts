import * as THREE from 'three';
import { popTimes as beats, slingDuration, lightDuration, noteColors } from './neon.mjs';

const { sin, cos, PI, exp } = Math;
const { smoothstep, lerp } = THREE.MathUtils;
const palette = [...noteColors, 0xff4ac1, 0xffffe0].map(c => new THREE.Color(c));
const [violet, gold, cyan, pink, light] = palette;
const ink = new THREE.Color(0x321453);
const stops = [-1, -.46, -.19, -.07, .07, .19, .46, 1];
const power = [0, .17, .56, 1, 1, .56, .17, 0];

// A silver finish that also reads in the city renderer without a reflection map.
// Use the view-space normal so the sky, paving and highlights stay distinct
// as the camera turns. The coloured equator follows the musical note.
function silverNoteMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: { note: { value: new THREE.Color() }, pulse: { value: 0 } },
    toneMapped: false,
    vertexShader: `
      varying vec3 n, eye;
      varying float band;
      void main() {
        vec4 p = modelViewMatrix * vec4(position, 1.);
        eye = -p.xyz;
        n = normalMatrix * normal;
        band = normal.y;
        gl_Position = projectionMatrix * p;
      }`,
    fragmentShader: `
      varying vec3 n, eye;
      varying float band;
      uniform vec3 note;
      uniform float pulse;
      void main() {
        vec3 v = normalize(eye), m = normalize(n);
        vec3 r = reflect(-v, m);
        float edge = pow(1. - max(0., dot(m, v)), 2.);
        float y = r.y + .12 * r.x;
        vec3 sky = mix(vec3(.96,.99,1.), vec3(.132,.23,.37), smoothstep(.1,.96,y));
        vec3 road = mix(vec3(.015,.022,.042), vec3(.4,.36,.32), smoothstep(.18,.97,-y));
        vec3 metal = mix(road, sky, smoothstep(.02,.16,y));
        float window = smoothstep(.71,.8,abs(r.x)) * (1. - smoothstep(.43,.69,abs(y)));
        metal *= 1. - window * .65;
        metal += 1.4 * pow(max(0.,dot(r,normalize(vec3(-.52,.79,.37)))),22.);
        metal += vec3(.28,.39,.53) * edge;
        float inset = 1. - smoothstep(.044,.145,abs(band));
        metal = mix(metal, note, .74*inset);
        gl_FragColor = vec4(metal + note * pulse * (.18 + edge + inset),1.);
        #include <colorspace_fragment>
      }`
  });
}

// Batch the gradients behind the notes so the lights need no bloom pass.
export function createNeonShow() {
  const group = new THREE.Group();
  group.visible = false;
  const geometry = new THREE.BufferGeometry();
  const xyz = new THREE.BufferAttribute(new Float32Array(4096 * 3), 3);
  const rgba = new THREE.BufferAttribute(new Float32Array(4096 * 4), 4);
  const indices = new THREE.BufferAttribute(new Uint16Array(16384), 1);
  for (const attr of [xyz, rgba, indices]) attr.setUsage(THREE.DynamicDrawUsage);
  geometry.setAttribute('position', xyz);
  geometry.setAttribute('color', rgba);
  geometry.setIndex(indices);
  const material = new THREE.MeshBasicMaterial({
    transparent: true, vertexColors: true, depthWrite: false, side: THREE.DoubleSide,
    toneMapped: false, fog: false
  });
  material.forceSinglePass = true;
  const mesh = new THREE.Mesh(geometry, material);
  mesh.frustumCulled = false;
  mesh.renderOrder = 8;
  group.add(mesh);

  // The same silver note takes the place of one musical star at a time.
  const orb = new THREE.Mesh(new THREE.SphereGeometry(1, 36, 24), silverNoteMaterial());
  orb.name = 'Nota e argjendtë';
  orb.visible = false;
  group.add(orb);

  let count = 0, elements = 0;
  function vertex(x: number, y: number, z: number, color: THREE.Color, opacity: number) {
    xyz.setXYZ(count, x, y, z);
    rgba.setXYZW(count, color.r, color.g, color.b, opacity);
    return count++;
  }
  function face(a: number, b: number, c: number) {
    indices.setXYZ(elements, a, b, c);
    elements += 3;
  }
  function quad(a: number, b: number, c: number, d: number) {
    face(a, b, c);
    face(c, d, a);
  }
  function disc(x: number, y: number, z: number, radius: number, tint: THREE.Color,
    alpha: number, edge = 0) {
    const start = vertex(x, y, z, tint, alpha);
    for (let i = 0; i < 16; i++) {
      const a = i * PI / 8;
      vertex(x + radius * cos(a), y + radius * sin(a), z, tint, edge);
      face(start, start + i + 1, start + 1 + ((i + 1) % 16));
    }
  }
  function sparkle(x: number, y: number, z: number, radius: number, tint: THREE.Color, alpha: number) {
    const k = vertex(x, y, z, light, alpha);
    for (let i = 0; i < 8; i++) {
      const r = radius * (i % 2 ? .23 : 1);
      vertex(x + r * cos(i * PI / 4), y + 1.32 * r * sin(i * PI / 4), z, tint, alpha);
      face(k, k + 1 + i, k + 1 + (i + 1) % 8);
    }
  }

  function fan(t: number, alpha: number) {
    for (let i = -4; i <= 4; i++) {
      const color = [cyan, violet, pink, cyan, gold][Math.abs(i)];
      const x = .57 * i + .33 * sin(2.8 * t + i * .48);
      const y = 4.59 - .11 * Math.abs(i) + .13 * sin(5.8 * t + i);
      for (const h of [0, .11, .64, .89, 1]) {
        const fade = alpha * smoothstep(h, 0, .11) * (1 - smoothstep(h, .59, 1));
        for (let j = 0; j < stops.length; j++) {
          const k = vertex(lerp(i * .065, x, h) + stops[j] * (.052 + .26 * h),
            lerp(2.27, y, h), -.31 - h * (.6 + .17 * cos(i + t * 3)),
            j === 3 || j === 4 ? light : color, fade * power[j]);
          if (h && j) quad(k - 9, k - 8, k, k - 1);
        }
      }
    }
    for (let i = 0; i < 19; i++) {
      const h = (i * .618 + t * .52) % 1;
      sparkle(sin(9 * i + t) * (1.15 + 1.25 * h), 2.48 + h * 2, -.39,
        .041 + .046 * h, palette[i % 5], alpha * sin(PI * h));
    }
  }

  // Two waves of glints meet over the final chord of a linked show.
  function finale(t: number) {
    for (let i = -12; i <= 12; i++) {
      const x = i / 12;
      const age = t - (1 - Math.abs(x)) * .29;
      const fade = smoothstep(age, 0, .08) * (1 - smoothstep(age, .12, .5));
      if (fade > 0) sparkle(2.46 * x, 4.94 - 1.48 * x * x - .15 * age, .48,
        (i === 0 ? .245 : i % 3 ? .078 : .143) * fade, i % 3 ? cyan : gold, fade);
    }
  }

  // Faceted jewels with a raised music note on the face.
  function star(x: number, y: number, tint: THREE.Color, size: number, roll: number,
    turn: number, alpha: number) {
    const point = (u: number, v: number, depth: number, c: THREE.Color) => {
      const px = size * (cos(turn) * u + sin(turn) * depth);
      return vertex(x + cos(roll) * px - sin(roll) * v * size,
        y + sin(roll) * px + cos(roll) * v * size, size * (depth * cos(turn) - u * sin(turn)), c, alpha);
    };
    disc(x, y, -.23, size * 1.55, tint, alpha * .76);
    const center = point(0, 0, .38, light);
    for (let i = 0; i < 10; i++) {
      const r = i % 2 ? .53 : 1;
      const u = r * sin(i * PI / 5), v = r * cos(i * PI / 5);
      const k = point(u * 1.09, v * 1.09, -.08, ink);
      point(u, v, .06, light);
      point(u * .91, v * .91, .14, tint);
      point(u * .66, v * .66, .3, i % 2 ? tint : light);
      const next = center + 1 + 4 * ((i + 1) % 10);
      for (let j = 0; j < 3; j++) quad(k + j, next + j, next + j + 1, k + j + 1);
      face(k + 3, next + 3, center);
    }
    const head = point(-.104, -.138, .4, ink);
    for (let i = 0; i < 12; i++) {
      point(-.104 + .146 * cos(i * PI / 6), -.138 + .114 * sin(i * PI / 6), .4, ink);
      face(head, head + i + 1, head + 1 + ((i + 1) % 12));
    }
    quad(point(-.056, -.13, .4, ink), point(.043, -.13, .4, ink),
      point(.043, .29, .4, ink), point(-.056, .29, .4, ink));
    quad(point(.04, .29, .4, ink), point(.244, .18, .4, ink),
      point(.244, .04, .4, ink), point(.04, .135, .4, ink));
  }

  // Seed once, so pausing and replaying a beat gives the same paper shapes.
  let seed = 27;
  const random = () => ((seed = Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  const pieces = Array.from({ length: 3 * 60 }, () => ({
    a: random() * 2 * PI, reach: .32 + .89 * random(), depth: random() - .5,
    spin: 5 + 12 * random(), tint: palette[Math.floor(random() * palette.length)]
  }));
  function pop(n: number, x: number, y: number, elapsed: number, linked: boolean, still: boolean) {
    const age = still ? .28 : elapsed;
    const opacity = smoothstep(elapsed, 0, still ? .18 : .034) *
      (1 - smoothstep(elapsed, .4, .81));
    if (opacity <= 0) return;
    const reach = (1 - exp(-4.7 * age)) * (linked ? 1.28 : 1);
    if (!still) {
      disc(x, y, .12, .77, light, opacity * (1 - smoothstep(age, 0, .24)));
      sparkle(x, y, .15, .51, palette[n], opacity * (1 - smoothstep(age, 0, .34)));
    }
    for (let i = 0; i < (still ? 13 : linked ? 60 : 32); i++) {
      const p = pieces[n * 60 + i];
      const phase = age * p.spin + p.a;
      const r = p.reach * reach;
      const px = x + cos(p.a) * r + .078 * sin(phase);
      const py = y + sin(p.a) * r * .79 + age * (.68 - 2.09 * age);
      const pz = .15 + p.depth * reach;
      if (i % 5 === 0) {
        sparkle(px, py, pz, .081 + .027 * sin(phase), p.tint, opacity);
      } else {
        const u = .068 * cos(phase), v = .068 * sin(phase), twist = .54 * cos(phase * 1.38);
        const a = v * twist, b = -u * twist;
        quad(vertex(px + u + a, py + v + b, pz, p.tint, opacity),
          vertex(px - u + a, py - v + b, pz, p.tint, opacity),
          vertex(px - u - a, py - v - b, pz, p.tint, opacity),
          vertex(px + u - a, py + v - b, pz, p.tint, opacity));
      }
    }
  }

  return {
    group,
    update(age: number, slingAge: number, linked: boolean, reduced: boolean, tall: boolean) {
      const sling = slingAge >= 0 && slingAge < slingDuration;
      const laser = sling ? linked : age >= 0 && age < lightDuration;
      group.visible = laser || sling;
      orb.visible = false;
      if (!group.visible) return;
      count = elements = 0;
      const t = reduced ? 0 : Math.max(0, age);
      const fade = sling ? 1 - smoothstep(slingAge, 1.38, slingDuration) : 1 - smoothstep(age, 3.73, lightDuration);
      const alpha = fade * smoothstep(sling && !linked ? slingAge : Math.max(0, age), 0, .19);
      mesh.scale.x = tall ? .78 : 1;
      if (laser) fan(t, .92 * alpha);
      const current = sling ? beats.findIndex(at => slingAge < at) : -1;
      for (let i = 0; i < beats.length; i++) {
        const x = (i - 1) * 1.18;
        const elapsed = sling ? slingAge - beats[i] : -2;
        const clock = Math.max(0, t - Math.max(0, elapsed));
        const y = (i === 1 ? 3.90 : 3.50) + .1 * sin(4.5 * clock + i);
        const size = i === 1 ? .475 : .422;
        if (i === current && alpha > 0) {
          const pulse = reduced ? 0 : smoothstep(elapsed, -.15, 0);
          const radius = size * (.79 + .09 * pulse) * alpha;
          orb.visible = true;
          orb.position.set(x * mesh.scale.x, y, .09);
          orb.scale.setScalar(radius);
          orb.rotation.z = reduced ? 0 : .24 * cos(7 * elapsed);
          orb.material.uniforms.note.value.copy(palette[i]);
          orb.material.uniforms.pulse.value = pulse;
          disc(x, y, -.23, size * 1.92, palette[i], alpha * .91);
          sparkle(x - radius * .59, y + radius * .6, .53, radius * .27, light, alpha);
        } else if (elapsed < 0) {
          star(x, y, palette[i], size, .18 * sin(t * 3.4 + i), .46 * sin(4 * t + i), alpha);
        } else {
          pop(i, x, y, elapsed, linked, reduced);
        }
      }
      if (sling && linked && !reduced) finale(slingAge - beats[2]);
      geometry.setDrawRange(0, elements);
      for (const attr of [xyz, rgba, indices]) {
        attr.clearUpdateRanges();
        attr.addUpdateRange(0, attr === indices ? elements : attr.itemSize * count);
        attr.needsUpdate = true;
      }
    },
    dispose() {
      group.removeFromParent();
      group.clear();
      orb.geometry.dispose();
      orb.material.dispose();
      geometry.dispose();
      material.dispose();
    }
  };
}
