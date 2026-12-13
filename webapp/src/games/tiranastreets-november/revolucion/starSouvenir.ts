import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { burstTime } from './neon.mjs';

const { PI, cos, sin } = Math;

// Original game artwork. Warp the long fibres outward on each side of the
// silhouette and around the two knots. The reverse face has its own grain.
function walnut() {
  const w = 512, h = 512;
  const data = new Uint8Array(w * h * 4);
  let seed = 27;
  const random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  for (let j = 0; j < h; j++) {
    const y = j / h;
    const bend = THREE.MathUtils.smoothstep(y, .45, .85);
    for (let i = 0; i < w; i++) {
      const x = (i / w - .5) * 2;
      const u = x - Math.sign(x) * bend * .46;
      const a = (x - .413) ** 2 + 1.7 * (y - .645) ** 2;
      const b = (x + .569) ** 2 + 2.1 * (y - .724) ** 2;
      const grain = u * 92 + sin(17 * y + 5 * u) + .57 * sin(36 * y + 11 * u)
        + 6 * Math.exp(-97 * a) - 5 * Math.exp(-150 * b) + .15 * sin(y * 87 + u * 6);
      const pore = random() - .5;
      const band = Math.max(0, sin(grain + 1.5 * sin(grain * .32)));
      const shade = 1 + .105 * sin(8 * u - 3 * y) + .055 * sin(grain * .44)
        - .22 * band ** 6 + .09 * sin(grain * 2.4) + .15 * pore
        - .44 * Math.exp(-940 * Math.min(a,b));
      const k = 4 * (j * w + i);
      data[k] = 190 * shade;
      data[k + 1] = 105 * shade ** 1.38;
      data[k + 2] = 51 * shade ** 1.55;
      data[k + 3] = 255;
    }
  }
  const map = new THREE.DataTexture(data, w, h);
  map.colorSpace = THREE.SRGBColorSpace;
  map.generateMipmaps = true;
  map.magFilter = THREE.LinearFilter;
  map.minFilter = THREE.LinearMipmapLinearFilter;
  map.anisotropy = 4;
  map.needsUpdate = true;
  return map;
}

// A continuous bevel across both faces, in the same space as Turi's palm.
function carving() {
  const outline = new THREE.Shape();
  outline.moveTo(-.009, -.061);
  outline.bezierCurveTo(-.016,-.03, -.001,.047, -.027,.076);
  outline.bezierCurveTo(-.057,.107, -.092,.121, -.084,.207);
  outline.quadraticCurveTo(-.083,.222, -.068,.214);
  outline.bezierCurveTo(-.061,.208, -.076,.148, -.032,.119);
  outline.bezierCurveTo(-.006,.099, .006,.097, .036,.121);
  outline.bezierCurveTo(.067,.146, .061,.194, .068,.211);
  outline.quadraticCurveTo(.075,.22, .085,.211);
  outline.bezierCurveTo(.087,.124, .062,.116, .031,.079);
  outline.bezierCurveTo(.003,.051, .013,-.031, .009,-.061);
  outline.quadraticCurveTo(0,-.064, -.009,-.061);
  const frame = new THREE.ExtrudeGeometry(outline, {
    depth: .014, curveSegments: 10, bevelThickness: .0065, bevelSize: .0055, bevelSegments: 4
  }).translate(0, 0, -.007);
  const { position, uv } = frame.attributes;
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i), y = position.getY(i), z = position.getZ(i);
    uv.setXY(i, .5 + x * 4.58 + z * 3.95, (y + .077 + z * .4) / .308);
  }
  const map = walnut();
  return new THREE.Mesh(frame, new THREE.MeshStandardMaterial({
    map, bumpMap: map, bumpScale: .00033, roughness: .41
  }));
}

// Group small ornaments by finish. Turi and the street pickup share the
// resulting buffers and textures, with no per-frame geometry allocation.
function details() {
  const pieces: THREE.BufferGeometry[] = [];
  function add(input: THREE.BufferGeometry, color: number) {
    const piece = input.index ? input.toNonIndexed() : input;
    if (input !== piece) input.dispose();
    const tint = new THREE.Color(color);
    const colors = new Float32Array(piece.attributes.position.count * 3);
    for (let i = 0; i < colors.length; i += 3) tint.toArray(colors, i);
    piece.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    pieces.push(piece);
  }
  function finish(metalness: number, roughness: number) {
    const batch = mergeGeometries(pieces)!;
    for (const piece of pieces) piece.dispose();
    return new THREE.Mesh(batch, new THREE.MeshStandardMaterial({vertexColors: true, metalness, roughness}));
  }
  return { add, finish };
}

// The badge and the original amber ribbon share a pivot. Only their local
// transforms change, so the cloned street collectible stays still.
export function createStarSouvenir() {
  const group = new THREE.Group();
  group.name = 'Llastiqe · Tirana 27';
  group.add(carving());
  const leather = details(), brass = details();
  const rim = 0xffcb6b;
  function collar(x: number, y: number, radius: number, height: number, color: number, gilt = false) {
    const shape = new THREE.CylinderGeometry(radius, radius, height, 24)
      .scale(1, 1, .91).translate(x, y, 0);
    (gilt ? brass : leather).add(shape, color);
  }
  collar(0, -.006, .018, .098, 0x391a15);
  // Overlapping strips and small brass trim break up the smooth grip.
  for (let i = 0; i < 8; i++) {
    const y = -.047 + i * .0119;
    leather.add(new THREE.CylinderGeometry(.0183, .0194, .0115, 24)
      .scale(1, 1, .91).rotateZ(-.095).translate(0, y, 0), i % 2 ? 0x833424 : 0x752d21);
    brass.add(new THREE.TorusGeometry(.0187, .00061, 5, 24)
      .rotateX(PI / 2).scale(1,1,.92).rotateZ(-.095).translate(0,y - .004,0), 0xc1804a);
  }
  for (const y of [-.055, .044]) {
    collar(0, y, .0198, .006, 0x56191b);
    collar(0, y + .003, .0201, .0023, rim, true);
  }
  for (const side of [-1, 1]) {
    const x = side * .0755;
    collar(x, .193, .0208, .022, 0x6e131e);
    for (let i = -2; i <= 2; i++) {
      collar(x, .193 + .004 * i, .0214, .0036, i % 2 ? 0xc22b24 : 0x961a1a);
    }
    for (const y of [.1815, .2045]) collar(x, y, .0217, .0026, rim, true);
    // The two faces share the inset on the carved crest.
    brass.add(new THREE.TorusGeometry(.011, .0019, 7, 24).translate(0,.076,side*.014), rim);
    leather.add(new THREE.CylinderGeometry(.0106, .0106, .002, 24)
      .rotateX(PI / 2).translate(0,.076,side*.014),0x4b1612);
    for (const x of [-.042, .042]) brass.add(new THREE.SphereGeometry(.0021, 8, 6)
      .translate(x,.108,side*.0137), rim);
  }
  // Amber festival ribbon with a contrasting rolled edge.
  const ribbon = new THREE.QuadraticBezierCurve3(new THREE.Vector3(-.07,0,0),
    new THREE.Vector3(0,-.06,.013), new THREE.Vector3(.07,0,0));
  const braid = details();
  braid.add(new THREE.TubeGeometry(ribbon, 24, .0063, 10, false).scale(1,1,.63), 0xe98d2c);
  for (const y of [-.0048,.0048]) {
    braid.add(new THREE.TubeGeometry(ribbon, 24, .0015, 5, false).translate(0,y,0), rim);
  }
  const medallion = new THREE.CylinderGeometry(.022,.022,.009,32).rotateX(PI / 2);
  const {position,uv} = medallion.attributes;
  for(let i=0;i<position.count;i++) {
    uv.setXY(i,.5+Math.sign(position.getZ(i))*position.getX(i)/.045,.5+position.getY(i)/.045);
  }
  brass.add(medallion.clone().scale(.36,.36,3.7).translate(0,.076,0), rim);
  const enamel = new THREE.MeshStandardMaterial({
    color: 0x960506, roughness: .38, metalness: .08, emissive: 0xf8cba5, emissiveIntensity: .24
  });
  if (typeof document !== 'undefined') {
    // One sRGB texture shared by the swinging badge and the stationary pickup.
    const emblem = new THREE.TextureLoader().load('/assets/tirana-streets/revolucion/crest.svg');
    emblem.colorSpace = THREE.SRGBColorSpace;
    enamel.map = enamel.emissiveMap = emblem;
    enamel.color.setHex(0xffffff);
  }
  const pendant = new THREE.Mesh(medallion,enamel);
  pendant.name = 'Stema';
  const band = braid.finish(.14,.5);
  band.name = 'Shiriti';
  band.position.y = .192;
  const trim = brass.finish(.53, .32);
  trim.add(band);
  group.add(leather.finish(.04, .7), trim, pendant);
  pendant.position.set(0,.162,.005);
  return {
    group, pendant,
    update(age: number, reduced: boolean) {
      const beat = reduced ? 0 : 1 - THREE.MathUtils.smoothstep(Math.abs(age - burstTime), 0, .14);
      enamel.emissiveIntensity = .24 + 1.48 * beat;
      band.scale.y = 1 + .33 * beat;
      pendant.position.y = band.position.y - .03 * band.scale.y;
      pendant.rotation.z = -.11 * beat;
      return beat;
    }
  };
}
