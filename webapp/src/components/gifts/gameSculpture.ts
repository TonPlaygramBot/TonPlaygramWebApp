import * as T from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { gearFor } from './gameGear.js';

type Palette = { id: string; color: string; accent: string };
type Finish = T.MeshStandardMaterial;
const pi = Math.PI;
const circle = (n: number, draw: (angle: number, index: number) => void) => {
  for (let i = 0; i < n; i++) draw((i * 2 * pi) / n, i);
};

// A single mobile draw per finish. Bake the local matrices once and release
// the construction geometry before the first frame of the inspection.
function batch(root: T.Group) {
  const byFinish = new Map<Finish, T.BufferGeometry[]>();
  root.updateMatrixWorld(true);
  root.traverse((obj) => {
    if (!(obj instanceof T.Mesh)) return;
    const source: T.BufferGeometry = obj.geometry;
    const geometry = source.index ? source.toNonIndexed() : source;
    if (source !== geometry) source.dispose();
    geometry.applyMatrix4(obj.matrixWorld);
    geometry.deleteAttribute('uv');
    if (!byFinish.has(obj.material)) byFinish.set(obj.material, []);
    byFinish.get(obj.material)!.push(geometry);
  });
  root.clear();
  for (const [finish, parts] of byFinish) {
    const merged = mergeGeometries(parts);
    for (const part of parts) part.dispose();
    if (!merged) throw new Error('Gift mesh could not be assembled');
    root.add(new T.Mesh(merged, finish));
  }
}

export function buildGameSculpture(gift: Palette) {
  const profile = gearFor(gift.id);
  if (!profile) throw new Error('Missing game gift');
  const type = profile.model;
  const finishes: Finish[] = [];
  const paint = (color: string, metalness = 0.08, roughness = 0.31) => {
    const material = new T.MeshStandardMaterial({ color, metalness, roughness });
    finishes.push(material);
    return material;
  };
  const lacquer = paint(gift.color, 0.27, 0.23),
    trim = paint(gift.accent, 0.72, 0.23),
    ink = paint('#161b2b', 0.12, 0.39),
    white = paint('#fff7de', 0.05, 0.3),
    silver = paint('#ccd6de', 0.85, 0.22),
    red = paint('#d82341', 0.14, 0.25);
  const body = new T.Group();
  let parent: T.Group = body;
  function group(x = 0, y = 0, z = 0) {
    const g = new T.Group();
    g.position.set(x, y, z);
    body.add(g);
    parent = g;
    return g;
  }
  const add = (geo: T.BufferGeometry, finish: Finish, x = 0, y = 0, z = 0) => {
    const m = new T.Mesh(geo, finish);
    m.position.set(x, y, z);
    parent.add(m);
    return m;
  };
  const box = (w: number, h: number, d: number, m: Finish, x = 0, y = 0, z = 0, r = 0.035) =>
    add(r ? new RoundedBoxGeometry(w, h, d, 1, r) : new T.BoxGeometry(w, h, d), m, x, y, z);
  const ball = (r: number, m: Finish, x = 0, y = 0, z = 0, n = 16) =>
    add(new T.SphereGeometry(r, n, Math.ceil(n * 0.7)), m, x, y, z);
  const disk = (r: number, h: number, m: Finish, x = 0, y = 0, z = 0, top = r) =>
    add(new T.CylinderGeometry(top, r, h, 48), m, x, y, z);
  const coin = (r: number, h: number, m: Finish, x = 0, y = 0, z = 0) => {
    const mesh = disk(r, h, m, x, y, z);
    mesh.rotation.x = pi / 2;
    return mesh;
  };
  const ring = (r: number, t: number, m: Finish, x = 0, y = 0, z = 0) =>
    add(new T.TorusGeometry(r, t, 8, 48), m, x, y, z);
  const line = (p: number[][], r: number, m: Finish, closed = false) => {
    const curve = new T.CatmullRomCurve3(
      p.map(([x, y, z]) => new T.Vector3(x, y, z)),
      closed
    );
    return add(new T.TubeGeometry(curve, Math.max(20, p.length * 3), r, 8, closed), m);
  };
  const cut = (shape: T.Shape, depth: number, finish: Finish, bevel = 0.012) => {
    const mesh = add(
      new T.ExtrudeGeometry(shape, {
        depth,
        bevelEnabled: !!bevel,
        bevelSize: bevel,
        bevelThickness: bevel,
        bevelSegments: 2,
        curveSegments: 10
      }),
      finish
    );
    mesh.position.z = -depth / 2;
    return mesh;
  };
  const pip = (n: number, x: number, y: number, z: number, gap: number, m: Finish) => {
    for (let i = -1; i < 2; i++)
      for (let j = -1; j < 2; j++) {
        if (
          (n % 2 && !i && !j) ||
          (n >= 2 && i * j === 1) ||
          (n >= 4 && i * j === -1) ||
          (n === 6 && i && !j)
        )
          ball(gap * 0.29, m, x + i * gap, y + j * gap, z, 10).scale.z = 0.29;
      }
  };
  const heart = new T.Shape();
  heart.moveTo(0, -0.38);
  heart.bezierCurveTo(-0.8, 0.22, -0.23, 0.56, 0, 0.24);
  heart.bezierCurveTo(0.23, 0.56, 0.8, 0.22, 0, -0.38);
  switch (type) {
    case 'die': {
      box(1.6, 1.6, 1.6, lacquer, 0, 0, 0, 0.175);
      const inset = new T.Color(gift.color).getHSL({ h: 0, s: 0, l: 0 }).l > 0.52 ? ink : white;
      for (const [n, a, b] of [
        [5, 0, 0],
        [2, 0, pi],
        [6, 0, pi / 2],
        [1, 0, -pi / 2],
        [3, -pi / 2, 0],
        [4, pi / 2, 0]
      ]) {
        group().rotation.set(a, b, 0);
        pip(n, 0, 0, 0.802, 0.39, inset);
      }
      break;
    }
    case 'wheel': {
      const rubber = paint('#181a22', 0, 0.72);
      coin(0.99, 0.48, rubber);
      ring(0.836, 0.167, rubber, 0, 0, 0.132);
      ring(0.836, 0.167, rubber, 0, 0, -0.132);
      circle(44, (a) => {
        for (const sign of [-1, 1]) {
          const block = box(
            0.103,
            0.055,
            0.24,
            rubber,
            0.982 * Math.sin(a),
            0.982 * Math.cos(a),
            0.13 * sign,
            0
          );
          block.rotation.set(0, 0.14 * sign, -a, 'ZYX');
        }
      });
      for (const side of [1, -1]) {
        group().rotation.y = side === 1 ? 0 : pi;
        coin(0.72, 0.05, ink, 0, 0, 0.242);
        ring(0.676, 0.036, silver, 0, 0, 0.28);
        ring(0.789, 0.012, lacquer, 0, 0, 0.297);
        coin(0.48, 0.016, silver, 0, 0, 0.268);
        box(0.13, 0.38, 0.09, red, 0.415, 0, 0.29);
        circle(6, (a) => {
          box(
            0.095,
            0.56,
            0.086,
            lacquer,
            0.402 * Math.sin(a),
            0.402 * Math.cos(a),
            0.324,
            0.021
          ).rotation.z = -a + 0.13;
          ball(0.032, silver, 0.12 * Math.sin(a), 0.12 * Math.cos(a), 0.39, 8);
        });
        coin(0.175, 0.1, ink, 0, 0, 0.33);
        coin(0.069, 0.025, trim, 0, 0, 0.39);
      }
      break;
    }
    case 'skyline': {
      // Miniature skyline motif from the Tirana token, independent of the city map.
      box(2, 0.14, 1.2, ink, 0, -0.69);
      box(1.97, 0.05, 1.18, trim, 0, -0.62);
      for (const [x, h, w] of [
        [-0.72, 1.04, 0.36],
        [-0.24, 1.6, 0.48],
        [0.21, 1.1, 0.3],
        [0.61, 1.32, 0.39]
      ]) {
        const tower = group(x, -0.59, 0.0);
        tower.position.z = -0.22;
        box(w, h, 0.48, lacquer, 0, h / 2);
        box(w * 0.84, 0.06, 0.4, silver, 0, h);
        for (let k = 1; k < h / 0.13 - 1; k++) {
          box(w * 0.82, 0.066, 0.012, k % 4 ? ink : trim, 0, k * 0.13, 0.241, 0);
          box(0.013, 0.066, 0.39, ink, w * 0.5, k * 0.13, 0, 0);
        }
      }
      group(0, -0.59, 0.245);
      for (let k = 0; k < 11; k++)
        box(1.27 - k * 0.084, 0.048, 0.59 - k * 0.027, k % 3 ? white : silver, 0, 0.024 + k * 0.048, 0, 0);
      break;
    }
    case 'chip': {
      coin(1, 0.23, lacquer);
      circle(16, (a, i) => {
        box(
          0.166,
          0.205,
          0.236,
          i % 2 ? white : trim,
          0.887 * Math.sin(a),
          0.887 * Math.cos(a),
          0,
          0.01
        ).rotation.z = -a;
      });
      for (const side of [-1, 1]) {
        group().rotation.y = side < 0 ? pi : 0;
        ring(0.725, 0.017, trim, 0, 0, 0.121);
        coin(0.66, 0.014, ink, 0, 0, 0.119);
        ring(0.598, 0.01, silver, 0, 0, 0.128);
        const ace = cut(heart, 0.026, trim);
        ace.rotation.z = pi;
        ace.position.set(0, 0.063, 0.141);
        add(new T.ConeGeometry(0.155, 0.28, 3), trim, 0, -0.275, 0.151).scale.z = 0.18;
      }
      break;
    }
    case 'tiles': {
      for (const side of [-1, 1]) {
        group(0.42 * side, 0, side * 0.165).rotation.z = side * -0.257;
        box(0.9, 1.8, 0.28, side < 0 ? lacquer : white, 0, 0, 0, 0.065);
        box(0.79, 0.02, 0.016, silver, 0, 0, 0.14, 0);
        ball(0.045, trim, 0, 0, 0.148);
        pip(side < 0 ? 6 : 5, 0, 0.451, 0.144, 0.252, ink);
        pip(side < 0 ? 1 : 4, 0, -0.451, 0.144, 0.252, ink);
        box(0.74, 1.58, 0.018, trim, 0, 0, -0.139);
      }
      break;
    }
    case 'cards': {
      for (const side of [-1, 1]) {
        group(0.34 * side, 0, side * 0.066).rotation.z = side * -0.245;
        box(1.13, 1.64, 0.092, white);
        box(1.02, 1.53, 0.012, lacquer, 0, 0, -0.048);
        for (const direction of [-1, 1]) {
          box(.013,1.47,.016,trim,.476*direction,0,-.055,0);
          box(.95,.013,.016,trim,0,.733*direction,-.055,0);
          const suit=side>0?red:ink;
          // Opposing corner indices are solid strokes at the same depth as the suit.
          for(const leg of [-1,1]){
            box(.023,.135,.014,suit,-.414*direction+.026*leg,.665*direction,.055,0).rotation.z=leg*direction*.37;
          }
          box(.073,.018,.014,suit,-.414*direction,.65*direction,.055,0);
        }
        for (const at of [-1, 0, 1]) {
          const sign = side > 0 ? cut(heart, 0.012, red) : box(0.45, 0.45, 0.022, ink);
          const k = at ? 0.205 : 1;
          sign.scale.set(k, k, 1);
          sign.position.set(-0.414 * at, 0.475 * at, 0.062);
          sign.rotation.z = side > 0 ? (at < 0 ? pi : 0) : pi / 4;
        }
      }
      break;
    }
    case 'eight': {
      ball(1, ink, 0, 0, 0, 48);
      for (const side of [1, -1]) {
        group().rotation.y = side > 0 ? 0 : pi;
        ball(0.456, white, 0, 0, 0.884, 36).scale.z = 0.274;
        ring(0.455, 0.017, lacquer, 0, 0, 0.891);
        for (const y of [0.135, -0.135]) {
          ring(0.112, 0.041, ink, 0, y, 0.992).rotation.x = -y;
        }
      }

      break;
    }
    case 'rack': {
      const felt = paint('#145443', 0, 0.81);
      const rack = new T.Shape();
      rack.moveTo(0, 1.18);
      rack.lineTo(1.17, -0.84);
      rack.lineTo(-1.17, -0.84);
      rack.closePath();
      cut(rack, 0.12, trim);
      const lining = cut(rack, 0.06, felt);
      lining.scale.set(0.93, 0.93, 1);
      lining.position.z = 0.08;
      for (let j = 0; j < 4; j++)
        for (let i = 0; i <= j; i++)
          ball(
            0.202,
            j === 0 ? lacquer : j === 2 && i === 1 ? ink : red,
            (i - j / 2) * 0.424,
            0.58 - j * 0.366,
            0.288,
            24
          );
      break;
    }
    case 'ball': {
      const felt = paint('#b0ce27', 0, 0.88);
      ball(1, felt, 0, 0, 0, 48);
      const seam: number[][] = [];
      circle(44, (a) => {
        const h = 0.58 * Math.cos(2 * a + 0.43);
        seam.push([Math.sin(a) * Math.cos(h), Math.cos(a) * Math.cos(h), Math.sin(h)]);
      });
      line(seam, 0.042, white, true);
      for (const sign of [-1, 1]) {
        group().rotation.y = sign > 0 ? 0 : pi;
        for (const i of [-1, 0, 1])
          box(0.059, 0.21 + 0.053 * i, 0.018, lacquer, i * 0.104, 0, 0.987).rotation.z = -0.42;
      }
      break;
    }
    case 'paddle': {
      group(-0.13, 0.105, 0).rotation.z = -0.46;
      const maple = paint('#e2ad70', 0.03, 0.49);
      coin(0.655, 0.13, maple, 0, 0.264).scale.y = 1.08;
      for (const sign of [-1, 1]) {
        coin(0.65, 0.035, sign > 0 ? red : ink, 0, 0.264, 0.081 * sign).scale.y = 1.08;
        box(0.22, 0.78, 0.15, maple, 0, -0.648, 0.066 * sign, 0.04);
        box(0.117, 0.73, 0.065, lacquer, 0, -0.65, 0.119 * sign);
      }
      ball(0.223, white, 0.756, 0.047, 0.21, 32);
      break;
    }
    case 'puck': {
      group(-0.256, 0, 0.01);
      disk(0.805, 0.24, lacquer, 0, -0.4);
      disk(0.83, 0.082, ink, 0, -0.54);
      disk(0.713, 0.106, trim, 0, -0.266, 0, 0.62);
      disk(0.45, 0.41, lacquer, 0, -0.04, 0, 0.29);
      ball(0.38, lacquer, 0, 0.295, 0, 32);
      ring(0.38, 0.017, trim, 0, 0.295).rotation.x = pi / 2;
      group(0.743, 0, 0.587);
      disk(0.439, 0.135, ink, 0, -0.507);
      ring(0.354, 0.016, white, 0, -0.435).rotation.x = pi / 2;
      break;
    }
    case 'ladder': {
      for (const x of [-0.54, 0.54]) box(0.121, 2.08, 0.12, trim, x);
      for (let j = -3; j <= 3; j++) box(1.04, 0.08, 0.1, white, 0, j * 0.278);
      line(
        [
          [-0.84, -0.9, 0.12],
          [-0.12, -0.72, 0.13],
          [0.38, -0.406, 0.17],
          [-0.32, 0.043, 0.18],
          [-0.22, 0.358, 0.17],
          [0.46, 0.59, 0.16],
          [0.532, 0.82, 0.18]
        ],
        0.112,
        lacquer
      );
      ball(0.2, lacquer, 0.506, 0.84, 0.184).scale.x = 1.21;
      for (const x of [0.39, 0.618]) ball(0.04, ink, x, 0.896, 0.349);
      break;
    }
    case 'knight': {
      const base = new T.LatheGeometry(
        [
          [0, -1],
          [0.64, -1],
          [0.66, -0.91],
          [0.596, -0.84],
          [0.541, -0.82],
          [0.41, -0.63],
          [0.47, -0.578],
          [0.46, -0.53],
          [0, -0.51]
        ].map(([x, y]) => new T.Vector2(x, y)),
        48
      );
      add(base, lacquer);
      ring(0.622, 0.026, trim, 0, -0.875).rotation.x = pi / 2;
      const horse = new T.Shape();
      horse.moveTo(-0.41, -0.55);
      horse.bezierCurveTo(-0.34, -0.137, 0.036, 0.006, 0.024, 0.238);
      horse.lineTo(-0.15, 0.186);
      horse.lineTo(-0.45, -0.066);
      horse.lineTo(-0.69, 0.083);
      horse.lineTo(-0.608, 0.393);
      horse.lineTo(-0.237, 0.83);
      horse.lineTo(-0.197, 1.078);
      horse.lineTo(0.009, 0.942);
      horse.bezierCurveTo(0.559, 0.854, 0.603, 0.141, 0.371, -0.545);
      horse.closePath();
      cut(horse, 0.341, lacquer, 0.072);
      for (const side of [-1, 1]) {
        ball(0.054, ink, -0.149, 0.59, side * 0.245);
        ball(0.035, trim, -0.54, 0.199, side * 0.245);
        for (let i = 0; i < 6; i++)
          box(
            0.22,
            0.033,
            0.027,
            trim,
            0.24 + 0.17 * Math.sin(i * 0.445),
            0.788 - 0.166 * i,
            0.239 * side,
            0.009
          ).rotation.z = -0.49;
      }
      break;
    }
    case 'crown': {
      for (const i of [-1, 0, 1]) {
        coin(0.91, 0.212, i === 0 ? ink : lacquer, i * 0.048, 0, i * 0.236);
        ring(0.858, 0.028, trim, i * 0.048, 0, i * 0.236 + 0.104);
      }
      coin(0.736, 0.036, ink, 0.048, 0, 0.35);
      const crown = new T.Shape();
      crown.moveTo(-0.42, -0.23);
      crown.lineTo(-0.53, 0.31);
      crown.lineTo(-0.219, 0.045);
      crown.lineTo(0, 0.438);
      crown.lineTo(0.219, 0.045);
      crown.lineTo(0.53, 0.31);
      crown.lineTo(0.42, -0.23);
      crown.closePath();
      cut(crown, 0.047, trim).position.set(0.048, 0, 0.392);
      box(0.863, 0.066, 0.034, trim, 0.048, -0.337, 0.409);
      break;
    }
    case 'four': {
      const plate = new T.Shape();
      plate.moveTo(-1, -0.757);
      plate.lineTo(1, -0.757);
      plate.lineTo(1, 0.757);
      plate.lineTo(-1, 0.757);
      plate.closePath();
      for (let j = 0; j < 3; j++)
        for (let i = 0; i < 4; i++) {
          const x = (i - 1.5) * 0.473,
            y = (j - 1) * 0.473;
          const hole = new T.Path();
          hole.absarc(x, y, 0.182, 0, pi * 2, true);
          plate.holes.push(hole);
          if (!j || (j === 1 && i !== 2) || (j === 2 && i === 1))
            coin(0.181, 0.174, !j ? red : (i + j) % 2 ? silver : trim, x, y, 0);
        }
      cut(plate, 0.141, lacquer);
      for (const x of [-0.943, 0.943]) box(0.203, 0.103, 0.59, trim, x, -0.829);
      break;
    }
    case 'target': {
      for (let j = 0; j < 6; j++)
        coin(1 - j * 0.168, 0.187, j === 5 ? trim : j % 2 ? white : red, 0, 0, 0.019 * j);
      group().rotation.set(-0.4, 0.79, 0);
      coin(0.035, 1.1, silver, 0, 0, 0.8);
      for (const a of [0, pi / 2]) box(0.292, 0.03, 0.377, lacquer, 0, 0, 1.32).rotation.z = a;
      break;
    }
    default:
      throw new Error('Unknown game sculpture');
  }
  batch(body);
  const used = new Set(body.children.map((mesh) => (mesh as T.Mesh).material));
  finishes.forEach((m) => {
    if (!used.has(m)) m.dispose();
  });
  const bounds = new T.Box3().setFromObject(body);
  const center = bounds.getCenter(new T.Vector3());
  const size = bounds.getSize(new T.Vector3());
  const span = Math.max(size.x, size.y, size.z);
  body.scale.setScalar(2.4 / span);
  body.position.copy(center).multiplyScalar(-body.scale.x);
  const root = new T.Group();
  root.name = profile.title;
  root.add(body);
  return root;
}
