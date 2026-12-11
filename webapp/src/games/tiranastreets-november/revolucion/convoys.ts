import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

// Scenic lane in the fictional street fair. No gameplay or character bindings.
const lane = 6.25, gates = [-23, -76], sides = [-1, 1];
const chrome = 0xc5d3dc, rubber = 0x13151a, ink = 0x090f1c, gold = 0xe8ac56, red = 0xdb1332;
const half = Math.PI / 2;
type Point = [number, number, number];

function batch() {
  const parts: THREE.BufferGeometry[] = [];
  const color = new THREE.Color();
  function part(source: THREE.BufferGeometry, paint: number, x: number, y: number, z: number,
    sky?: { color: number; bottom: number; top: number }) {
    const g = source.index ? source.toNonIndexed() : source;
    g.deleteAttribute('uv');
    g.translate(x, y, z);
    const positions = g.attributes.position;
    const rgb = new Float32Array(positions.count * 3);
    const skyTint = sky && new THREE.Color(sky.color);
    const base = new THREE.Color(paint);
    for (let i = 0; i < positions.count; i++) {
      color.copy(base);
      if (sky && skyTint) color.lerp(skyTint, THREE.MathUtils.smoothstep(positions.getY(i), sky.bottom, sky.top));
      color.toArray(rgb, i * 3);
    }
    g.setAttribute('color', new THREE.BufferAttribute(rgb, 3));
    parts.push(g);
  }
  function box(paint: number, x: number, y: number, z: number, w: number, h: number, d: number, bevel = 0) {
    part(bevel ? new RoundedBoxGeometry(w, h, d, 1, bevel) : new THREE.BoxGeometry(w, h, d), paint, x, y, z);
  }
  function bar(paint: number, a: Point, b: Point, r: number) {
    const start = new THREE.Vector3(...a), delta = new THREE.Vector3(...b).sub(start);
    start.addScaledVector(delta, .5);
    const beam = new THREE.CylinderGeometry(r, r, delta.length(), 6);
    beam.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), delta.normalize()));
    part(beam, paint, start.x, start.y, start.z);
  }
  return { part, box, bar, merge: () => mergeGeometries(parts)! };
}

function wheel() {
  const { part, merge } = batch();
  const disc = (r: number, depth: number) => new THREE.CylinderGeometry(r, r, depth, 20).rotateZ(half);
  part(disc(.34, .223), rubber, 0, 0, 0);
  part(disc(.24, .237), chrome, 0, 0, 0);
  part(disc(.216, .24), 0x2c313c, 0, 0, 0);
  for (let i = 0; i < 5; i++) part(new THREE.BoxGeometry(.25, .037, .43).rotateX(i * Math.PI / 5), chrome, 0, 0, 0);
  part(disc(.072, .259), 0x636c74, 0, 0, 0);
  return merge();
}

function coach(escort: boolean) {
  const { part, box, bar, merge } = batch();
  const paint = escort ? 0x1a304d : 0x131824;
  const belt = escort ? 1.09 : .92, top = escort ? 1.78 : 1.48;
  const rear = escort ? -2.21 : -1.98, roofRear = escort ? -2.02 : -1.23;
  const front = 1.12, roofFront = escort ? .64 : .39;
  // A tapered upper cabin above the shoulder line. The glass narrows
  // towards the roof and the two cars have different rake and roof lines.
  box(rubber, 0, .39, 0, 1.8, .39, 4.68, .115);
  box(paint, 0, (belt + .312) / 2, 0, 1.882, belt - .312, 4.82, .122);
  const cabin = new RoundedBoxGeometry(1.808, top - belt, front - rear, 1, .085);
  const p = cabin.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const t = .5 + p.getY(i) / (top - belt);
    const z = .5 + p.getZ(i) / (front - rear);
    p.setXYZ(i, p.getX(i) * (1 - .159 * t), p.getY(i),
      THREE.MathUtils.lerp(rear + t * (roofRear - rear), front + t * (roofFront - front), z));
  }
  cabin.computeVertexNormals();
  part(cabin, 0x0c1a26, 0, (belt + top) / 2 - .025, 0, { color: 0x6292ab, bottom: belt, top });
  box(paint, 0, top - .025, (roofRear + roofFront) / 2, 1.543, .087, roofFront - roofRear + .064, .04);

  for (const s of sides) {
    for (const z of [-1.52, 1.52]) {
      // Half-round arch flares and inset wheel wells.
      part(new THREE.CylinderGeometry(.383, .383, .195, 20).rotateZ(half), rubber, s * .847, .347, z);
      part(new THREE.TorusGeometry(.397, .035, 5, 16, Math.PI).rotateY(half), paint, s * .93, .347, z);
    }
    bar(chrome, [s * .903, belt, rear], [s * .903, belt, front], .024);
    bar(paint, [s * .901, belt, front], [s * .747, top - .028, roofFront], .053);
    bar(paint, [s * .901, belt, rear], [s * .75, top - .041, roofRear], .087);
    bar(ink, [s * .897, belt, -.315], [s * .765, top - .02, -.392], .069);
    bar(chrome, [s * .877, belt, rear], [s * .754, top - .025, roofRear], .017);
    bar(chrome, [s * .753, top - .025, roofRear], [s * .753, top - .025, roofFront], .019);
    if (escort) box(chrome, s * .665, top + .052, -.705, .054, .055, 2.19);
    box(ink, s * .94, belt / 2 + .15, -.315, .009, belt - .39, .019);
    for (const z of [-1.13, -.144]) box(chrome, s * .951, belt - .132, z, .035, .034, .18);
    box(chrome, s * .932, .337, 0, .034, .027, 2.13);
    box(paint, s * 1.002, belt + .078, .825, .26, .13, .164, .045);
    box(chrome, s * 1.052, belt + .078, .908, .143, .02, .014);
    // Bumper intakes, running lights and tail strips.
    box(ink, s * .691, .442, 2.403, .363, .161, .03);
    box(chrome, s * .693, .436, 2.425, .27, .03, .023);
    box(ink, s * .657, belt - .208, 2.392, .476, .17, .063);
    box(0xe2f8ff, s * .653, belt - .174, 2.429, .413, .056, .021);
    box(0xffae27, s * .845, belt - .228, 2.427, .04, .103, .021);
    box(red, s * .584, belt - .161, -2.408, .573, .12, .038);
    bar(0x44515e, [s * .677, belt + .006, front], [s * .474, belt + .006, 2.285], .013);
  }
  box(chrome, 0, .364, 2.391, 1.76, .044, .066);
  box(chrome, 0, belt - .275, 2.415, .84, .398, .047, .023);
  box(ink, 0, belt - .275, 2.441, .785, .345, .018);
  for (let i = -5; i <= 5; i++) box(0x79858d, i * .066, belt - .271, 2.456, .026, .332, .012);
  box(0xf2f4e7, 0, .435, 2.474, .465, .104, .029);
  box(0x2568ae, -.207, .435, 2.491, .042, .104, .009);
  part(new THREE.BoxGeometry(.094, .094, .038).rotateZ(.785), gold, 0, belt - .177, 2.477);
  if (escort) {
    box(ink, 0, top + .073, .073, 1.201, .09, .276);
  } else {
    bar(chrome, [-.774, belt, 1.84], [-.774, belt + .453, 1.84], .013);
    box(red, -.774, belt + .345, 1.662, .006, .208, .359);
    // A tiny double-headed eagle in silhouette on the pennant.
    const centre = 1.662;
    part(new THREE.OctahedronGeometry(.053).scale(.32, 1.2, .63), ink, -.774, belt + .339, centre);
    for (const s of sides) {
      for (let i = 0; i < 3; i++) {
        const y = belt + .319 + i * .019;
        bar(ink, [-.774, y, centre + s * .012], [-.774, y + .039, centre + s * (.065 + i * .006)], .014);
      }
      bar(ink, [-.774, belt + .353, centre], [-.774, belt + .403, centre + s * .021], .015);
    }
  }
  return merge();
}

function colonnade(group: THREE.Group) {
  const { box, part, bar, merge } = batch();
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 512;
  const c = canvas.getContext('2d')!;
  const plaques = gates.map((z, index) => {
    const first = index === 0;
    const stone = first ? 0xe4d6bb : 0xc99673, trim = first ? 0xa68a6a : 0x8b5743;
    const head = first ? 0x690f24 : 0x092339;
    // Recess the opening so each new car appears inside the arcade.
    box(ink, lane, 1.58, z - 7.12, 3.88, 3.16, .23);
    box(0x29313d, lane, .024, z - 3.47, 3.73, .044, 7.38);
    for (const side of sides) {
      const x = lane + side * 1.694;
      box(stone, x, 1.612, z - 3.528, .555, 3.224, 7.24);
      box(0x28303d, x - side * .283, 1.53, z - 3.59, .021, 3.07, 7.125);
      for (let i = 0; i < 4; i++) {
        const depth = z - i * 1.98;
        box(trim, x + side * .283, 1.606, depth - .178, .069, 3.001, .29);
        box(stone, x + side * .301, 1.606, depth - .178, .061, 2.615, .243);
        if (first) part(new THREE.CylinderGeometry(.222, .274, 2.65, 12), stone, x, 1.61, depth + .21);
        else box(stone, x, 1.605, depth + .18, .449, 2.661, .392);
        for (const h of [.245, 2.96]) box(trim, x, h, depth + .13, .604, .317, .685);
      }
      box(head, x, 1.699, z + .465, .276, 2.22, .061);
      box(gold, x, .629, z + .503, .277, .081, .024);
      box(gold, x, 2.581, z + .509, .106, .228, .022);
      if (first) {
        bar(stone, [lane, 5.52, z], [lane + side * 1.936, 4.79, z], .105);
      } else {
        box(stone, x, 4.849, z - 3.36, .61, .675, 7.13);
        box(trim, x, 5.176, z - 3.36, .675, .115, 7.234);
      }
    }
    box(stone, lane, 3.962, z - 3.355, 3.94, 1.643, 7.521);
    for (const y of [3.199, 4.694]) box(trim, lane, y, z - 3.28, 4.066, .212, 7.716);
    box(gold, lane, 3.947, z + .443, 3.958, 1.055, .108);
    box(head, lane, 3.947, z + .467, 3.896, .98, .099);
    c.save();
    c.translate(0, index * 256);
    c.fillStyle = first ? '#661025' : '#11233c';
    c.fillRect(0, 0, 1024, 256);
    c.fillStyle = '#fff7db';
    c.font = '900 176px sans-serif';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText(first ? 'KUVENDI' : 'KRYEMINISTRIA', 512, 137, 992);
    c.restore();
    const plaque = new THREE.PlaneGeometry(3.855, .93).translate(lane, 3.947, z + .522);
    const uv = plaque.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setY(i, (uv.getY(i) + 1 - index) * .5);
    return plaque;
  });
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  group.add(new THREE.Mesh(mergeGeometries(plaques)!, new THREE.MeshBasicMaterial({ map, toneMapped: false })));

  // Repeating red cord and polished posts along the edge of the exhibition.
  box(0x464953, lane, .016, -35, 3.82, .024, 90);
  for (const s of sides) box(0xdccaad, lane + s * 1.695, .035, -35, .068, .01, 90);
  const edge = 4.358;
  for (let z = 8; z >= -76; z -= 3) {
    if (z < -23 && z > -31) continue;
    box(ink, edge, .059, z, .228, .114, .228);
    box(gold, edge, .461, z, .061, .815, .061);
    part(new THREE.SphereGeometry(.083, 7, 5), gold, edge, .899, z);
    if (z === -22 || z === -76) continue;
    bar(red, [edge, .795, z], [edge, .619, z - 1.5], .034);
    bar(red, [edge, .619, z - 1.5], [edge, .795, z - 3], .034);
  }
  group.add(new THREE.Mesh(merge(), new THREE.MeshPhongMaterial({ vertexColors: true })));
}

export function createConvoys() {
  const group = new THREE.Group();
  group.name = 'Tirana 27 · ceremonial avenue';
  colonnade(group);
  const paint = new THREE.MeshPhongMaterial({ vertexColors: true, shininess: 68, specular: 0x646677 });
  function instances(geometry: THREE.BufferGeometry, count: number, material: THREE.Material) {
    const mesh = new THREE.InstancedMesh(geometry, material, count);
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.frustumCulled = false;
    group.add(mesh);
    return mesh;
  }
  const escorts = instances(coach(true), 4, paint);
  const saloons = instances(coach(false), 2, paint);
  const wheels = instances(wheel(), 24, paint);
  const blue = new THREE.MeshBasicMaterial({ color: 0x328dff, toneMapped: false });
  const lights = instances(new THREE.BoxGeometry(1.11, .096, .203).translate(0, 1.94, .076), 4, blue);
  const shadow = instances(new THREE.PlaneGeometry(2.084, 5.014).rotateX(-half).translate(0, .067, 0), 6,
    new THREE.MeshBasicMaterial({ color: 0x101117, transparent: true, depthWrite: false, opacity: .55 }));
  const meshes = [escorts, saloons, wheels, lights, shadow];
  const m = new THREE.Matrix4();
  function update(elapsed: number, secondAge: number, reduced: boolean) {
    for (const mesh of meshes) mesh.count = 0;
    blue.color.setRGB(.04, reduced ? .39 : .38 + .28 * Math.sin(elapsed * 5), 1);
    for (const [index, gate] of gates.entries()) {
      // The first procession exits behind the camera before it repeats.
      // The second glides to a stop well before the first arcade.
      const t = index ? Math.max(0, secondAge) : (elapsed + 2.4) % 19 - 2.4;
      const travel = index ? 37 * (1 - Math.exp(-t * .104)) : 3.2 + 3.37 * t;
      for (let i = 0; i < 3; i++) {
        const d = travel - i * 7.31;
        if (d < -4.43 || d > 43) continue;
        const z = gate + d;
        const body = i === 1 ? saloons : escorts;
        m.makeTranslation(lane, 0, z);
        body.setMatrixAt(body.count++, m);
        shadow.setMatrixAt(shadow.count++, m);
        if (body === escorts) lights.setMatrixAt(lights.count++, m);
        m.makeRotationX(d / .34);
        for (const side of sides) for (const axle of sides) {
          m.setPosition(lane + side * .873, .345, z + axle * 1.52);
          wheels.setMatrixAt(wheels.count++, m);
        }
      }
    }
    for (const mesh of meshes) mesh.instanceMatrix.needsUpdate = true;
  }
  update(0, -1, false);
  return { group, update };
}
