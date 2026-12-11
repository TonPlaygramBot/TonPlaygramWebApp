import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import type { GearId } from './gear.mjs';

type Point = [number, number, number];
const { sin, cos, PI } = Math;
const black = 0x101626, graphite = 0x303c50, steel = 0x889ab4, ice = 0xe6fbff;
const mint = 0x42ffcb, blue = 0x18caff, yellow = 0xffc419, violet = 0x9964ff;

function surface(columns: number, rows: number, sample: (u: number, v: number) => Point) {
  const g = new THREE.PlaneGeometry(1, 1, columns, rows);
  const { position, uv } = g.attributes;
  for (let i = 0; i < position.count; i++) position.setXYZ(i, ...sample(uv.getX(i), uv.getY(i)));
  g.computeVertexNormals();
  return g;
}

// Build in the same coordinate system as the player's upright pose. Bake
// coloured parts into one draw per collectible, then centre and convert to metres.
function model(name: string, curveTorso = false) {
  const parts: THREE.BufferGeometry[] = [];
  function add(geometry: THREE.BufferGeometry, color: number, x = 0, y = 0, z = 0, yaw = 0, roll = 0) {
    const g = geometry.index ? geometry.toNonIndexed() : geometry;
    g.deleteAttribute('uv');
    if (roll) g.rotateZ(roll);
    if (yaw) g.rotateY(yaw);
    if (x || y || z) g.translate(x, y, z);
    if (curveTorso) {
      const { position, normal } = g.attributes;
      const n = new THREE.Vector3();
      for (let i = 0; i < position.count; i++) {
        const px = position.getX(i), pz = position.getZ(i);
        const edge = Math.max(0, Math.abs(px) - 89);
        if (!edge) continue;
        const factor = 1 - .000023 * edge * edge;
        position.setZ(i, pz * factor);
        n.fromBufferAttribute(normal, i);
        n.z /= factor;
        n.x += .000046 * Math.sign(px) * edge * pz * n.z;
        n.normalize();
        normal.setXYZ(i, n.x, n.y, n.z);
      }
    }
    const tint = new THREE.Color(color);
    const colors = new Float32Array(g.attributes.position.count * 3);
    for (let i = 0; i < colors.length; i += 3) tint.toArray(colors, i);
    g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    parts.push(g);
  }
  function bar(w: number, h: number, d: number, color: number, x: number, y: number, z: number,
    yaw = 0, roll = 0, radius = 0) {
    const shape = radius ? new RoundedBoxGeometry(w, h, d, 1, radius) : new THREE.BoxGeometry(w, h, d);
    add(shape, color, x, y, z, yaw, roll);
  }
  function finish(shine: number, ...details: THREE.Mesh[]) {
    const group = new THREE.Group();
    group.name = name;
    const g = mergeGeometries(parts)!;
    const paint = new THREE.MeshPhongMaterial({
      vertexColors: true, side: THREE.DoubleSide, shininess: shine, specular: 0x363a48
    });
    const shell = new THREE.Mesh(g, paint);
    shell.name = name + ' · body';
    group.add(shell);
    for (const detail of details) group.add(detail);
    const pivot = new THREE.Box3().setFromObject(group).getCenter(new THREE.Vector3());
    for (const mesh of [shell, ...details]) {
      mesh.geometry.translate(-pivot.x, -pivot.y, -pivot.z).scale(.001, .001, .001);
    }
    return group;
  }
  return { add, bar, finish };
}

function headband(m: ReturnType<typeof model>, w: number, depth: number, h: number,
  y: number, z: number, accent: number) {
  function band(offset: number, height: number, color: number, extra: number) {
    m.add(surface(32, 1, (u, v) => {
      const t = .75 + (2 * PI - 1.5) * u;
      return [(w + extra) * sin(t), y + offset + height * (v - .5) - 5 * cos(t), z + (depth + extra) * cos(t)];
    }), color);
  }
  band(0, h, black, 0);
  for (const s of [-1, 1]) band(s * h * .36, 2.5, accent, .8);
  m.bar(40, h + 4, 7, graphite, 0, y + 5, z - depth - 1, 0, 0, 2);
  for (const s of [-1, 1]) m.bar(14, 4, 2, accent, s * 6, y + 4, z - depth - 5, 0, s * .46);
}

function maskModel() {
  const m = model('Tirana 27 · mint mask');
  headband(m, 91, 110, 19, 17, 3, mint);
  // Taper the cheek panels into a tall angular nose bridge.
  const profile = [
    [-58, 0, 89, 0], [-58, 28, 89, 26], [-51, 49, 95, 35], [-30, 65, 102, 42],
    [0, 76, 102, 47], [18, 72, 98, 48], [26, 53, 108, 37], [44, 27, 120, 22],
    [60, 12, 126, 12], [62, 0, 126, 0]
  ];
  m.add(surface(16, profile.length - 1, (u, v) => {
    const [y, w, z, depth] = profile[Math.round(v * (profile.length - 1))];
    return [-w * sin(2 * PI * u), y, z - depth * cos(2 * PI * u)];
  }), graphite);
  for (const s of [-1, 1]) {
    m.bar(14, 26, 41, black, s * 75, 11, 72, -s * .45, 0, 3);
    m.bar(4, 22, 13, mint, s * 84, 12, 67, -s * .45);
    m.bar(5, 27, 5, steel, s * 20, 35, 137, 0, s * .42, 2);
    const angle = s * .58;
    // Offset concentric, candy-striped cheek discs give the mask its silhouette.
    function disc(radius: number, length: number, offset: number, color: number) {
      const g = new THREE.CylinderGeometry(radius, radius, length, 20).rotateX(PI / 2);
      m.add(g, color, s * 56 + offset * sin(angle), -14, 124 + offset * cos(angle), angle);
    }
    disc(33, 25, 0, black);
    disc(34, 10, 7, mint);
    disc(32, 9, 16, 0x39495a);
    disc(28, 3, 21, steel);
    disc(25, 3, 23, black);
    for (let i = -2; i <= 2; i++) {
      m.bar(42 - 3.3 * i * i, 3.8, 2, i ? graphite : mint, s * 56 + 25 * sin(angle),
        -14 + i * 8, 124 + 25 * cos(angle), angle);
    }
  }
  m.bar(45, 57, 19, black, 0, -11, 143, 0, 0, 9);
  for (let i = 0; i < 4; i++) {
    for (const s of [-1, 1]) m.bar(16 - i, 4, 3, i ? 0x68849a : mint, s * 7, 5 - 10 * i, 153, 0, s * .42);
  }
  return m.finish(26);
}

// Paint a cool skyline into the lens so the reflection survives low graphics
// settings, with a separate specular highlight that moves under the street lights.
function lensFinish() {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 192;
  const c = canvas.getContext('2d')!;
  const sky = c.createLinearGradient(0, 0, 0, 192);
  for (const [t, color] of [[0, '#1042ba'], [.27, '#199dff'], [.55, '#a5ffff'],
    [.58, '#48b5ff'], [.72, '#1752cc'], [1, '#091548']] as const) sky.addColorStop(t, color);
  c.fillStyle = sky;
  c.fillRect(0, 0, 512, 192);
  c.fillStyle = '#2747ba81';
  for (let i = 0; i < 38; i++) {
    const height = 4 + i * 23 % 19 + (i % 7 === 2 ? 24 : 0);
    c.fillRect(i * 14, 119 - height, 13, height + 1);
  }
  c.transform(1, 0, -.64, 1, 0, 0);
  for (const [x, w] of [[58, 86], [161, 9], [245, 48], [301, 5], [470, 70], [550, 9]]) {
    c.fillStyle = w > 10 ? '#e1ffff55' : '#f1ffffc8';
    c.fillRect(x, 0, w, 192);
  }
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  return new THREE.MeshPhongMaterial({
    map, emissiveMap: map, emissive: 0xaaaaaa, specular: 0xefffff, shininess: 75
  });
}

function gogglesModel() {
  const m = model('Tirana 27 · ice goggles');
  headband(m, 102, 127, 39, 2, -9, blue);
  for (const s of [-1, 1]) {
    m.bar(22, 53, 38, graphite, s * 97, 2, 55, -s * .28, 0, 6);
    m.bar(6, 43, 19, blue, s * 107, 2, 55, -s * .28, 0, 3);
    m.bar(3, 34, 7, ice, s * 103, 2, 9, 0, .32);
  }
  // Wrap the continuous lens around the temples. The lower edge sweeps up
  // across the bridge while the top follows a much gentler brow line.
  function visor(w: number, h: number, z: number) {
    return surface(32, 8, (u, v) => {
      const x = 2 * u - 1;
      const bottom = -h + 9 * x ** 2 + 19 * Math.exp(-56 * x * x);
      const top = h - 7 * x ** 2;
      const px = x * (w - 9 * (2 * v - 1) ** 4), py = bottom + v * (top - bottom);
      return [px, py, z - 64 * (px / 102) ** 2 - .003 * py * py];
    });
  }
  m.add(visor(104, 37, 140), black);
  m.add(visor(101, 34, 142), blue);
  m.add(visor(98, 32, 144), graphite);
  const mirror = visor(94, 28, 146);
  const { position, uv } = mirror.attributes;
  for (let i = 0; i < uv.count; i++) uv.setY(i, .5 + position.getY(i) / 56);
  const lens = new THREE.Mesh(mirror, lensFinish());
  lens.name = 'Skyline mirror';
  return m.finish(28, lens);
}

function helmetModel() {
  const m = model('Tirana 27 · golden hard hat');
  const amber = 0xe9890b;
  m.add(surface(40, 12, (u, v) => {
    const t = 2 * PI * u, angle = v * PI / 2;
    return [110 * sin(t) * cos(angle), -50 + 114 * sin(angle), 127 * cos(t) * cos(angle) - 17];
  }), yellow);
  // The brim projects further over the brow and rolls down toward the peak.
  const rim = [[108, -31], [112, -37], [112, -49], [123, -55], [123, -61], [108, -61]];
  m.add(surface(48, rim.length - 1, (u, v) => {
    const t = u * PI * 2, peak = Math.max(0, cos(t)) ** 3;
    const [r, y] = rim[Math.round(v * (rim.length - 1))];
    const lip = r > 120 ? peak : 0;
    return [r * sin(t), y - 11 * lip, r * cos(t) - 10 + 42 * lip - 18 * Math.max(0, -cos(t))];
  }), 0xffb80b);
  m.add(surface(48, 1, (u, v) => [108 * sin(u * PI * 2), -66 + 8 * v,
    129 * cos(u * PI * 2) - 16]), amber);
  for (const i of [-1, 0, 1]) {
    m.add(surface(4, 18, (u, v) => {
      const t = PI * (.052 + .895 * v);
      const x = 49 * i + (u - .5) * (i ? 14 : 38);
      const r = Math.sqrt(1 - (x / 110) ** 2) + (i ? .063 : .091) * (1 - (2 * u - 1) ** 4);
      return [x, -50 + 114 * r * sin(t), 127 * r * cos(t) - 17];
    }), i ? yellow : 0xffd335);
  }
  for (const s of [-1, 1]) {
    m.add(surface(15, 1, (u, v) => {
      const t = s * (.59 + 1.96 * u), y = -24 + 13 * v;
      const r = Math.sqrt(1 - ((y + 50) / 114) ** 2);
      return [(110 * r + 1) * sin(t), y, (127 * r + 1) * cos(t) - 17];
    }), ice);
    m.bar(13, 19, 50, amber, 111 * s, -42, -10, 0, 0, 4);
    m.bar(7, 13, 36, yellow, 116 * s, -39, -10, 0, 0, 2);
    for (let i = -1; i <= 1; i++) m.bar(4, 7, 7, graphite, 119 * s, -38, i * 10 - 10);
  }
  return m.finish(56);
}

function motorbikeModel() {
  const m = model('Tirana 27 · racing helmet');
  // A swept chin, high rear opening and rounded crown. Each section gives
  // height, transverse and longitudinal radii, forward shift and nape lift.
  const sections = [
    [-175, 77, 100, 46, 79], [-170, 87, 110, 42, 79], [-157, 94, 121, 36, 74],
    [-139, 100, 133, 29, 64], [-110, 107, 144, 18, 53], [-83, 116, 149, 7, 36],
    [-58, 121, 151, -2, 20], [-24, 125, 152, -7, 8], [12, 126, 153, -10, 0],
    [49, 125, 149, -12, 0], [78, 120, 143, -12, 0], [104, 111, 132, -12, 0],
    [128, 97, 114, -11, 0], [147, 80, 93, -11, 0], [162, 56, 65, -10, 0],
    [172, 29, 34, -10, 0], [175, 0, 0, -10, 0]
  ];
  function section(a: number, row: number, offset = 0): Point {
    const i = Math.min(15, Math.floor(row)), f = row - i;
    const [y, w, d, z, lift] = sections[i].map((n, k) => THREE.MathUtils.lerp(n, sections[i + 1][k], f));
    return [(w + offset) * sin(a), y + lift * (.5 - .5 * cos(a)), z + (d + offset) * cos(a)];
  }

  // Paint continuous stripes and a number panel on the shell. The seam sits
  // under the left hinge, keeping the artwork intact in the follow camera.
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 512;
  const c = canvas.getContext('2d')!;
  c.scale(.5, .5);
  const dark = '#101323', coral = '#ff360e', amber = '#ff8d17', pearl = '#fff5dc';
  const finish = c.createLinearGradient(0, 0, 0, 1024);
  finish.addColorStop(0, '#810617');
  finish.addColorStop(.32, coral);
  finish.addColorStop(.76, '#ea160b');
  finish.addColorStop(1, '#92111c');
  c.fillStyle = finish;
  c.fillRect(0, 0, 2048, 1024);
  function panel(color: string, ...points: number[]) {
    c.fillStyle = color;
    c.beginPath();
    for (let i = 0; i < points.length; i += 2) c.lineTo(points[i], points[i + 1]);
    c.closePath();
    c.fill();
  }
  for (const center of [512, 1536]) {
    const rear = center === 1536;
    c.save();
    c.translate(center, 0);
    for (const side of [-1, 1]) {
      c.save();
      c.scale(side, 1);
      panel(dark, -1, 0, 512, 0, 512, 134, 228, 267, 78, rear ? 484 : 333, -1, rear ? 478 : 330);
      panel(amber, 12, 0, 512, 0, 512, 100, 206, 230, 46, rear ? 370 : 288);
      panel(pearl, 50, 0, 512, 0, 512, 36, 164, 181);
      panel(dark, 118, 331, 391, 171, 512, 161, 512, 249, 353, 261);
      panel(pearl, 160, 351, 417, 249, 512, 249, 512, 265, 418, 265);
      panel(dark, 0, 865, 221, 727, 69, 726, 439, 534, 512, 525, 512, 925, 0, 977);
      panel(amber, 66, 882, 371, 665, 256, 688, 454, 572, 512, 557, 512, 670);
      panel(coral, 190, 848, 512, 684, 512, 762);
      panel(pearl, 203, 878, 512, 779, 512, 793);
      for (let j = 0; j < 3; j++) {
        const x = 217 + j * 45;
        panel(dark, x, 408, x + 17, 392, x + 85, 284, x + 58, 289);
      }
      c.restore();
    }
    if (rear) {
      panel(dark, -229, 362, 229, 362, 158, 606, 0, 683, -158, 606);
      c.fillStyle = pearl;
      c.font = 'italic 900 210px sans-serif';
      c.textAlign = 'center';
      c.scale(1.22, 1);
      c.fillText('27', 0, 567, 240);
      c.scale(1 / 1.22, 1);
      for (let i = 0; i < 3; i++) {
        const y = 766 + 46 * i;
        panel(i === 2 ? pearl : dark, -148, y, 0, y + 49, 148, y, 0, y + 77);
      }
    }
    c.restore();
  }
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  const body = new THREE.Mesh(surface(48, 16, (u, v) => section((2 * u - .5) * PI, 16 * v)),
    new THREE.MeshPhongMaterial({ map, shininess: 72, specular: 0x575e6d, side: THREE.DoubleSide }));
  body.name = 'Pearl racing shell';

  // The visor wraps past the temples before tapering into the hinge discs.
  function visor(border: number, extra: number) {
    return surface(36, 8, (u, v) => {
      const x = 2 * u - 1;
      const a = x * (1.29 + border * .026 - .085 * (2 * v - 1) ** 4);
      const bottom = 6.08 + 1.26 * x ** 4 - border * .16;
      const top = 9.84 - .93 * x ** 4 + border * .16;
      return section(a, THREE.MathUtils.lerp(bottom, top, v), 5 + extra + 6 * sin(v * PI) * cos(a));
    });
  }
  m.add(visor(2, -1), black);
  m.add(visor(1, 1), steel);
  const lens = new THREE.Mesh(visor(0, 3), lensFinish());
  lens.name = 'Panoramic ice mirror';
  for (const side of [-1, 1]) {
    const a = side * 1.34;
    const [x, y, z] = section(a, 8.04, 0);
    for (const [r, h, tint] of [[25, 0, black], [19, 3, steel], [15, 5, graphite], [7, 6, black]]) {
      m.add(new THREE.CylinderGeometry(r, r, 5, 20).rotateX(PI / 2), tint,
        x + h * sin(a), y, z + h * cos(a), a);
    }
    m.bar(8, 2, 3, steel, x + 9 * sin(a), y, z + 9 * cos(a), a, .42);
  }
  // Rear spoiler, chin louvres and a dark padded opening beneath the shell.
  m.add(surface(28, 4, (u, v) => {
    const a = PI + 1.72 * (u - .5), peaking = sin(PI * u);
    return section(a, 10.1 + .85 * v - .4 * peaking, 2 + 14 * peaking * sin(v * PI));
  }), black);
  for (let i = 0; i < 3; i++) {
    m.add(surface(14, 1, (u, v) => {
      const x = u * 2 - 1;
      return section(x * (.42 - .054 * i), 4.86 - i * .48 + v * .29 + .33 * Math.abs(x), 3 + 2 * v);
    }), black);
  }
  m.add(surface(48, 3, (u, v) => {
    const [x, y, z] = section(2 * PI * u, 0, 3);
    const f = Math.min(1, v * 3);
    return [x * (1 - .19 * f), y + v ** 2 * 61, z * (1 - .22 * f)];
  }), graphite);
  m.add(surface(48, 1, (u, v) => {
    const [x, y, z] = section(2 * PI * u, 0, 3);
    return [x * .81 * v, (y + 61) * v - 42 * (1 - v), z * .78 * v];
  }), black);
  m.add(surface(48, 2, (u, v) => section(2 * PI * u, v * .84, 3)), black);
  m.add(surface(48, 1, (u, v) => section(2 * PI * u, .91 + .11 * v, 2)), steel);
  const group = m.finish(38, body, lens);
  const size = new THREE.Box3().setFromObject(group).getSize(new THREE.Vector3());
  for (const mesh of group.children as THREE.Mesh[]) mesh.geometry.scale(.267 / size.x, .35 / size.y, .33 / size.z);
  return group;
}

function vestModel(originalTuri: boolean) {
  const m = model('Tirana 27 · violet vest', true);
  const navy = 0x202d54, fabric = 0x38446d, lavender = 0xc2b0ff;
  // The shoulder loops and the two broad side bands carry the accent all
  // around the silhouette, including the rear view of the playable character.
  for (const s of [-1, 1]) {
    function shoulder(width: number, r: number, tint: number) {
      m.add(surface(2, 22, (u, v) => {
        const t = PI * v;
        // The original Turi rig leans further into turns. Arc the straps out
        // over his shoulders while keeping both ends fixed to the panels.
        const shoulderArc = originalTuri ? 42 * sin(t) ** 2 : 0;
        return [s * (108 + shoulderArc + (u - .5) * width), 62 + (161 + r) * sin(t), (173 + r) * cos(t)];
      }), tint);
    }
    shoulder(73, 0, black);
    shoulder(61, 2, fabric);
    shoulder(13, 3, violet);
    for (let i = -1; i <= 1; i++) {
      const y = -97 + 63 * i;
      m.add(surface(10, 1, (u, v) => [s * (138 + 65 * sin(PI * u)), y + 63 * (v - .5), 157 * cos(PI * u)]),
        i ? navy : graphite);
      m.bar(14, 49, 92, black, s * 200, y, 0, 0, 0, 6);
      m.bar(8, 29, 70, i ? fabric : violet, s * 207, y, 0, 0, 0, 3);
    }
  }
  for (const side of [-1, 1]) {
    function panel(w: number, h: number, depth: number, z: number, color: number) {
      const shape = new THREE.Shape();
      shape.moveTo(-w, -h + 20);
      shape.lineTo(-w + 20, -h);
      shape.lineTo(w - 20, -h);
      shape.lineTo(w, -h + 20);
      shape.lineTo(w, h - 77);
      shape.lineTo(w - 36, h);
      shape.lineTo(66, h);
      shape.lineTo(46, h - 22);
      shape.lineTo(-46, h - 22);
      shape.lineTo(-66, h);
      shape.lineTo(-w + 36, h);
      shape.lineTo(-w, h - 77);
      shape.closePath();
      const g = new THREE.ExtrudeGeometry(shape, { depth, bevelSize: 6, bevelThickness: 5, bevelSegments: 2 });
      m.add(g, color, 0, -47, side * z - depth / 2);
    }
    panel(173, 158, 31, 157, black);
    panel(165, 149, 14, 175, navy);
    const at = (w: number, h: number, d: number, color: number, x: number, y: number, z: number,
      angle = 0, radius = 0) => m.bar(w, h, d, color, x, y, side * z, 0, angle, radius);
    for (const s of [-1, 1]) {
      at(72, 76, 22, graphite, s * 108, 86, 172, 0, 7);
      at(54, 51, 12, black, s * 108, 86, 185, 0, 4);
      at(43, 33, 10, violet, s * 108, 86, 190, 0, 3);
      at(49, 10, 8, lavender, s * 108, 88, 194);
      at(12, 108, 7, violet, s * 157, -62, 186);
    }
    at(254, 97, 19, fabric, 0, 0, 192, 0, 8);
    at(222, 73, 11, black, 0, 0, 201, 0, 5);
    for (const s of [-1, 1]) {
      for (let i = 0; i < 2; i++) at(74, 13, 5, i ? violet : lavender, s * 33, 8 - i * 21, 207, s * .32);
      at(19, 42, 6, violet, s * 93, 0, 207, -.25);
    }
    for (let i = -1; i <= 1; i++) {
      at(94, 108, 28, graphite, 101 * i, -118, 197, 0, 7);
      at(90, 42, 13, fabric, 101 * i, -86, 214, 0, 5);
      at(20, 69, 7, black, 101 * i, -111, 221, 0, 3);
      at(28, 18, 8, i ? steel : violet, 101 * i, -125, 225, 0, 3);
    }
  }
  return m.finish(10);
}

export function createGearModels(originalTuri = false): Record<GearId, THREE.Group> {
  return { mask: maskModel(), goggles: gogglesModel(), helmet: helmetModel(), motorbike: motorbikeModel(), vest: vestModel(originalTuri) };
}
