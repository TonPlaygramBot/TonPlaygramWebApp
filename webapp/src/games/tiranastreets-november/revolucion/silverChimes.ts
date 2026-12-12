import * as THREE from 'three';
import { noteColors, popTimes } from './neon.mjs';

const { sin, cos, PI } = Math;
const { smoothstep } = THREE.MathUtils;
const steps = 32;

// A silver finish that also reads in the city renderer without a reflection map.
// Use the view-space normal so the sky, paving and highlights stay distinct
// while the souvenir moves. The coloured equator follows the musical note.
function silver(tint: number) {
  return new THREE.ShaderMaterial({
    uniforms: { note: { value: new THREE.Color(tint) }, pulse: { value: 0 } },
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

// A woven, double-sided festival ribbon runs from the wood's lower crest
// to a separate brass tassel. The three beads always stay on this curve.
export function createSilverChimes() {
  const group = new THREE.Group();
  group.name = 'Llastiqe · Këmbanat';
  group.visible = false;
  const rows = [-1, -.75, -.57, .57, .75, 1];
  const points = new THREE.BufferAttribute(new Float32Array(3 * (steps + 1) * rows.length), 3);
  points.setUsage(THREE.DynamicDrawUsage);
  const ribbon = new THREE.PlaneGeometry(1, 1, rows.length - 1, steps);
  ribbon.setAttribute('position', points);
  const colors = new Float32Array(points.array.length);
  const dye = new THREE.Color();
  for (let i = 0; i < points.count; i++) {
    const border = Math.abs(rows[i % rows.length]);
    dye.setHex(border === 1 ? 0x732315 : border > .6 ? 0xffdd75 : 0xd82932);
    dye.multiplyScalar(Math.floor(i / rows.length) % 2 ? .77 : 1).toArray(colors, 3*i);
  }
  ribbon.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  const fabric = new THREE.Mesh(ribbon, new THREE.MeshBasicMaterial({
    vertexColors: true, side: THREE.DoubleSide, toneMapped: false
  }));
  fabric.frustumCulled = false;
  group.add(fabric);

  const sphere = new THREE.SphereGeometry(1, 32, 20);
  const beads = noteColors.map((color, i) => {
    const bead = new THREE.Mesh(sphere, silver(color));
    bead.name = 'Note ' + (i + 1);
    group.add(bead);
    return bead;
  });
  const gold = new THREE.MeshStandardMaterial({ color: 0xffbd49, metalness: .51, roughness: .27 });
  const clasp = new THREE.Mesh(new THREE.LatheGeometry([
    [0,-.064],[.015,-.062],[.019,-.057],[.019,-.051],[.014,-.048],
    [.014,.043],[.02,.047],[.02,.053],[.014,.058],[.009,.067],[0,.068]
  ].map(([x,y]) => new THREE.Vector2(x,y)), 24), gold);
  const loop = new THREE.Mesh(new THREE.TorusGeometry(.014,.004,8,28), gold);
  loop.position.y = .075;
  clasp.add(loop);
  group.add(clasp);
  const start = new THREE.Vector3(), end = new THREE.Vector3(), center = new THREE.Vector3();
  const point = new THREE.Vector3(), normal = new THREE.Vector3();
  const toward = new THREE.Vector3(0,0,1);
  const curve = new THREE.QuadraticBezierCurve3(start, center, end);
  function update(wood: THREE.Group, right: THREE.Vector3, orientation: THREE.Quaternion,
    age: number, weight: number, reduced: boolean) {
    group.visible = weight > 0;
    if (!group.visible) return;
    clasp.position.copy(right);
    clasp.quaternion.copy(orientation);
    clasp.scale.setScalar(weight);
    start.set(-.012,.076,0).multiplyScalar(wood.scale.x).applyQuaternion(wood.quaternion).add(wood.position);
    end.copy(loop.position).multiplyScalar(weight).applyQuaternion(orientation).add(right);
    const time = reduced ? 0 : Math.max(0, age - .22);
    const span = start.distanceTo(end);
    center.lerpVectors(start, end, .5);
    center.y -= weight * (.043 + .09 * span + .018 * sin(time * 13));
    center.z += weight * .024 * cos(time * 9);
    for (let i = 0; i <= steps; i++) {
      const u = i / steps;
      curve.getPoint(u, point);
      normal.subVectors(center,start).multiplyScalar(1-u);
      normal.addScaledVector(end,u).addScaledVector(center,-u);
      normal.cross(toward).normalize().multiplyScalar(.008 * weight);
      for (let j = 0; j < rows.length; j++) {
        const k = rows[j];
        points.setXYZ(i * rows.length + j, point.x + normal.x * k, point.y + normal.y * k,
          point.z + k * .004 * weight * sin(8*u + time*5));
      }
    }
    points.needsUpdate = true;
    for (const [i, bead] of beads.entries()) {
      const pulse = reduced ? 0 : 1 - smoothstep(Math.abs(age - popTimes[i]), 0, .16);
      const u = .22 + .28*i;
      curve.getPoint(u, bead.position);
      bead.rotation.z = .24 * cos(u*PI + time*7);
      bead.scale.setScalar(Math.min(.021, span*.101) * weight * (1 + .18*pulse));
      bead.material.uniforms.pulse.value = pulse;
    }
  }
  return { group, update };
}
