import * as THREE from 'three';
import {
  HALF_LENGTH, HALF_WIDTH, TABLE_HEIGHT, NET_HEIGHT, NET_POST_OUTSIDE
} from '../../../../shared/tabletennis/rules.js';

// ITTF Laws 2.1–2.2. Read the same metres as the collision engine.
const NET_TOP = TABLE_HEIGHT + NET_HEIGHT;
const POST_OUTSIDE = HALF_WIDTH + NET_POST_OUTSIDE;
const POST_WIDTH = 0.022;
const BOARD_THICKNESS = 0.025;
const APRON_HEIGHT = 0.051;
const FOOT_HEIGHT = 0.031;
// Slightly inset the leg ends into the apron so the frame is supported,
// even when depth precision is reduced on mobile.
const LEG_TOP = TABLE_HEIGHT - BOARD_THICKNESS - APRON_HEIGHT + 0.003;
const LEG_HEIGHT = LEG_TOP - FOOT_HEIGHT;
const LINE_WIDTH = 0.02;
const CENTRE_WIDTH = 0.003;
const NET_TAPE = 0.012;
const NET_OPENING = 0.011;
const FIBRE = 0.0010;

function addWeave(group: THREE.Group, left: number, right: number) {
  const y0 = TABLE_HEIGHT + 0.0012, y1 = NET_TOP - NET_TAPE;
  const vertices: number[] = [];
  const indices: number[] = [];
  const ribbon = (xl: number, xr: number, yl: number, yr: number, z: number) => {
    const i = vertices.length / 3;
    vertices.push(xl, yl, z, xr, yl, z, xr, yr, z, xl, yr, z);
    indices.push(i, i + 1, i + 2, i, i + 2, i + 3);
  };
  const count = Math.round((right - left) / NET_OPENING);
  const rows = Math.round((y1 - y0) / NET_OPENING);
  for (let n = 1; n < count; n++) {
    const x = left + ((right - left) * n) / count;
    ribbon(x - FIBRE / 2, x + FIBRE / 2, y0, y1, -0.00025);
  }
  for (let n = 1; n < rows; n++) {
    const y = y0 + ((y1 - y0) * n) / rows;
    ribbon(left, right, y - FIBRE / 2, y + FIBRE / 2, 0.00025);
  }
  const shape = new THREE.BufferGeometry();
  shape.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
  shape.setIndex(indices);
  shape.computeVertexNormals();
  const net = new THREE.Mesh(shape, new THREE.MeshStandardMaterial({
    color: '#1b2329', roughness: 0.99, side: THREE.DoubleSide
  }));
  net.name = 'Competition net weave';
  net.receiveShadow = true;
  group.add(net);
}

export function buildCompetitionTable() {
  const group = new THREE.Group();
  group.name = 'Competition table assembly';
  const surface = new THREE.MeshStandardMaterial({
    color: '#155473', roughness: 0.97, metalness: 0
  });
  const apron = new THREE.MeshStandardMaterial({
    color: '#13212d', roughness: 0.55, metalness: 0.12
  });
  const alloy = new THREE.MeshStandardMaterial({
    color: '#667886', roughness: 0.44, metalness: 0.55
  });
  const rubber = new THREE.MeshStandardMaterial({
    color: '#192127', roughness: 0.95, metalness: 0
  });
  const marking = new THREE.MeshStandardMaterial({
    color: '#eceeea', roughness: 0.98, metalness: 0
  });
  const binding = new THREE.MeshStandardMaterial({
    color: '#f3f0e5', roughness: 0.93, metalness: 0
  });
  const box = (name: string, w: number, h: number, d: number,
    x: number, y: number, z: number, mat: THREE.MeshStandardMaterial, shadow = true) => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    mesh.name = name;
    mesh.position.set(x, y, z);
    mesh.renderOrder = y > TABLE_HEIGHT ? 0 : y > 0.72 ? -2 : y > 0.6 ? -4 : -5;
    mesh.castShadow = shadow;
    mesh.receiveShadow = true;
    group.add(mesh);
  };
  const paint = (name: string, w: number, d: number, x: number, z: number) => {
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, d), marking);
    mesh.name = name;
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(x, TABLE_HEIGHT + 0.00025, z);
    mesh.receiveShadow = true;
    mesh.renderOrder = -1;
    group.add(mesh);
  };
  box('Matte playing bed', 2 * HALF_WIDTH, BOARD_THICKNESS, 2 * HALF_LENGTH,
    0, TABLE_HEIGHT - BOARD_THICKNESS / 2, 0, surface);
  box('Inset structural apron', 2 * HALF_WIDTH - 0.026, APRON_HEIGHT, 2 * HALF_LENGTH - 0.03,
    0, TABLE_HEIGHT - BOARD_THICKNESS - APRON_HEIGHT / 2, 0, apron);
  for (const sign of [-1, 1]) {
    paint('20 mm sideline', LINE_WIDTH, 2 * HALF_LENGTH, sign * (HALF_WIDTH - LINE_WIDTH / 2), 0);
    paint('20 mm end line', 2 * (HALF_WIDTH - LINE_WIDTH), LINE_WIDTH, 0, sign * (HALF_LENGTH - LINE_WIDTH / 2));
    for (const x of [-0.57, 0.57]) {
      box('Powder-coated table leg', 0.057, LEG_HEIGHT, 0.059, x, FOOT_HEIGHT + LEG_HEIGHT / 2, sign * 0.93, apron);
      box('Rubber levelling foot', 0.091, FOOT_HEIGHT, 0.083, x, FOOT_HEIGHT / 2, sign * 0.93, rubber);
    }
    box('Cross brace', 1.16, 0.036, 0.042, 0, 0.25, sign * 0.93, alloy);
    box('Net post', POST_WIDTH, NET_HEIGHT + 0.043, 0.026,
      sign * (POST_OUTSIDE - POST_WIDTH / 2), (NET_TOP + TABLE_HEIGHT - 0.043) / 2, 0, alloy);
    const clampEnd = HALF_WIDTH - 0.033;
    box('Net clamp arm', POST_OUTSIDE - clampEnd, 0.018, 0.049,
      sign * (POST_OUTSIDE + clampEnd) / 2, TABLE_HEIGHT - 0.041, 0, alloy);
    box('Net clamp rubber pad', 0.045, 0.004, 0.042,
      sign * (HALF_WIDTH - 0.014), TABLE_HEIGHT + 0.002, 0, rubber, false);
    box('Net clamp upper jaw', 0.045, 0.006, 0.042,
      sign * (HALF_WIDTH - 0.014), TABLE_HEIGHT + 0.007, 0, alloy);
    const screw = new THREE.Mesh(new THREE.CylinderGeometry(0.0085, 0.0085, 0.031, 10), rubber);
    screw.name = 'Clamp adjustment knob';
    screw.position.set(sign * (HALF_WIDTH - 0.012), TABLE_HEIGHT - 0.064, 0);
    screw.castShadow = true;
    group.add(screw);
  }
  paint('3 mm doubles centre line', CENTRE_WIDTH, 2 * (HALF_LENGTH - LINE_WIDTH), 0, 0);
  const edge = POST_OUTSIDE - POST_WIDTH;
  addWeave(group, -edge, edge);
  box('Net top binding', 2 * edge, NET_TAPE, 0.004,
    0, NET_TOP - NET_TAPE / 2, 0, binding, false);
  box('Net bottom binding', 2 * edge, 0.003, 0.003,
    0, TABLE_HEIGHT + 0.0027, 0, rubber, false);
  return group;
}
