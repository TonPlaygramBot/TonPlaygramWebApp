import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { loadCrowd } from './cast';

const venues = [
  { name: 'KAFE', accent: 0x0b5661, z: -21, deputy: 6, visitor: 7 },
  { name: 'RESTORANT', accent: 0x922436, z: -36, deputy: 1, visitor: 5 },
  { name: 'PARK', accent: 0x215d3c, z: -51, deputy: 3, visitor: 4 }
];
const iron = 0x243035, wood = 0xaa663a, brass = 0xe7ad50, ivory = 0xfff2cf;

// A single vertex-coloured mesh per terrace. Each terrace can be culled
// separately as the player moves along the boulevard.
function terrace({ name, accent }: typeof venues[number]) {
  const parts: THREE.BufferGeometry[] = [];
  const tint = new THREE.Color();
  function add(shape: THREE.BufferGeometry, color: number, x: number, y: number, z: number) {
    shape.translate(x, y, z);
    const rgb = new Float32Array(shape.attributes.position.count * 3);
    tint.setHex(color);
    for (let i = 0; i < rgb.length; i += 3) tint.toArray(rgb, i);
    shape.setAttribute('color', new THREE.BufferAttribute(rgb, 3));
    parts.push(shape.index ? shape.toNonIndexed() : shape);
  }
  function box(color: number, x: number, y: number, z: number, w: number, h: number, d: number) {
    add(new THREE.BoxGeometry(w, h, d), color, x, y, z);
  }
  function round(color: number, x: number, y: number, z: number, radius: number, h: number, top = radius) {
    add(new THREE.CylinderGeometry(top, radius, h, 12), color, x, y, z);
  }
  function foliage(x: number, y: number, z: number, r: number, height: number, color: number) {
    add(new THREE.DodecahedronGeometry(r).scale(1, height, 1), color, x, y, z);
  }
  function planter(x: number, z: number) {
    round(0xa44a2b, x, .31, z, .23, .45, .34);
    round(0xe89252, x, .54, z, .37, .08);
    foliage(x, .83, z, .44, 1.14, 0x38723e);
    foliage(x + .03, 1.18, z, .34, 1.2, 0x79a947);
  }
  const park = name === 'PARK';
  box(0x897863, -7.95, .053, 0, 4.94, .075, 8.96);
  box(park ? 0x83a64d : 0xd5b894, -7.95, .094, 0, 4.91, .024, 8.93);
  box(0xeadab9, -6.56, .113, 0, 2.13, .025, 8.9);
  for (const z of [-4, -3, -2, -1, 0, 1, 2, 3, 4]) box(0xcbba9c, -6.56, .128, z, 2.13, .007, .025);
  for (const [x, z] of [[-6.1, -.6], [-7.07, .55]]) round(0x93826e, x, .134, z, .36, .008);

  if (park) {
    // Timber bench, cast-iron lantern and a spreading plane tree.
    for (const z of [-.87, .87]) {
      box(iron, -8.22, .34, z, .39, .47, .1);
      box(iron, -8.47, .81, z, .09, .73, .09);
    }
    for (let i = 0; i < 4; i++) {
      box(wood, -8.41 + .139 * i, .59, 0, .113, .09, 2.25);
      box(wood, -8.4, .72 + .128 * i, 0, .07, .102, 2.25);
    }
    round(0x704b36, -8.93, 1.71, 2.2, .26, 3.2, .14);
    foliage(-8.93, 3.95, 2.36, 1.51, 1.16, 0x398050);
    foliage(-9.18, 3.31, 1.27, 1.19, 1, 0x275f38);
    foliage(-8.42, 4.26, 2.98, 1.21, .95, 0x78a444);
    for (let i = 0; i < 9; i++) foliage(-9.64, .46, i - 4, .47, 1.1, i % 2 ? 0x68993e : 0x417437);
    round(iron, -6.22, 1.37, -3.63, .09, 2.5, .052);
    round(iron, -6.22, .42, -3.63, .16, .59, .1);
    round(ivory, -6.22, 2.82, -3.63, .13, .45, .22);
    round(iron, -6.22, 3.12, -3.63, .29, .18, .04);
    for (let i = 0; i < 20; i++) {
      const x = -8.99 + .96 * Math.sin(i * 4), z = i % 2 ? 3.76 + .37 * Math.cos(i) : -3.35 + .77 * Math.cos(i);
      foliage(x, .19, z, .125, 1.2, 0x5b8937);
      foliage(x, .33, z, .079, .77, i % 3 ? ivory : 0xffc52c);
    }
  } else {
    const cafe = name === 'KAFE';
    // Staff kiosk with lit panes, brass rails and a striped canvas awning.
    box(accent, -8.27, 1.38, -3.47, 3.81, 2.55, 1.77);
    box(0x572d24, -8.27, 1.69, -2.57, 3.51, 1.45, .04);
    for (let i = 0; i < 4; i++) {
      const x = -9.56 + .86 * i;
      box(0xffcb77, x, 1.66, -2.54, .8, 1.31, .04);
      round(iron, x, 2.1, -2.38, .015, .64);
      round(brass, x, 1.82, -2.38, .163, .18, .05);
      round(ivory, x, 1.72, -2.38, .086, .08);
    }
    box(wood, -8.27, 1.07, -2.39, 3.89, .13, .43);
    box(brass, -8.27, .44, -2.55, 3.74, .047, .08);
    for (let i = 0; i < 13; i++) {
      const x = -10.13 + .31 * i;
      const color = i % 2 ? ivory : accent;
      add(new THREE.BoxGeometry(.311, .08, 1.05).rotateX(.22), color, x, 2.51, -2.17);
      box(color, x, 2.3, -1.68, .311, .22, .06);
    }
    for (const z of [-.74, 2.45]) {
      // A pair of bistro chairs and a table set for two.
      const x = -8.83;
      round(iron, x, .46, z, .069, .72);
      round(iron, x, .167, z, .31, .095);
      round(cafe ? wood : ivory, x, .87, z, .56, cafe ? .11 : .32, .5);
      for (const side of [-1, 1]) {
        const seat = z + side * .85;
        box(wood, x, .56, seat, .47, .085, .42);
        for (const dx of [-.19, .19]) {
          box(iron, x + dx, .595, seat + side * .19, .041, .98, .041);
          box(iron, x + dx, .34, seat - side * .17, .041, .47, .041);
        }
        box(wood, x, 1.03, seat + side * .19, .47, .17, .055);
        round(cafe ? ivory : brass, x, cafe ? .946 : 1.05, z + side * .29, cafe ? .113 : .159, .037);
        round(cafe ? ivory : 0xc74730, x, cafe ? 1.01 : 1.09, z + side * .29, .065, cafe ? .1 : .052);
      }
      if (cafe) {
        round(wood, x, 1.43, z, .039, 2.59);
        const arc = Math.PI / 6;
        for (let i = 0; i < 12; i++) {
          const color = i % 2 ? ivory : 0xea5732;
          add(new THREE.CylinderGeometry(.05, 1.31, .44, 3, 1, false, arc * i, arc), color, x, 2.48, z);
          add(new THREE.CylinderGeometry(1.31, 1.31, .14, 3, 1, true, arc * i, arc), color, x, 2.19, z);
        }
        round(brass, x, 2.76, z, .073, .13);
      } else {
        round(0x438698, x, 1.17, z, .067, .28, .042);
        for (const dx of [-.084, 0, .084]) foliage(x + dx, 1.39, z, .083, 1, dx ? 0xf44858 : brass);
      }
    }
    planter(-7.31, 3.61);
    planter(-6.08, -3.48);
  }

  // Keep the lettering above the two speakers and angle it towards the march.
  const angle = .42;
  for (const side of [-1, 1]) {
    round(iron, -7.9 + side * 1.93 * Math.cos(angle), 1.72, -2.05 - side * 1.93 * Math.sin(angle), .056, 3.22);
  }
  add(new THREE.BoxGeometry(4.38, 1.16, .14).rotateY(angle), brass, -7.9, 3.31, -2.05);
  const mesh = new THREE.Mesh(mergeGeometries(parts)!, new THREE.MeshLambertMaterial({ vertexColors: true }));
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#' + accent.toString(16).padStart(6, '0');
  ctx.fillRect(0, 0, 1024, 256);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#fff5dc';
  ctx.font = '900 142px sans-serif';
  ctx.fillText(name, 512, 139, 960);
  ctx.font = 'bold 67px sans-serif';
  ctx.fillStyle = '#ffdb87';
  ctx.fillText('TAKIM ME DEPUTETË', 512, 222, 950);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(4.29, 1.07), new THREE.MeshBasicMaterial({ map, toneMapped: false }));
  sign.rotation.y = angle;
  sign.position.set(-7.9, 3.31, -2.05);
  sign.translateZ(.074);
  mesh.add(sign);
  return mesh;
}

export function createCivicVenues(crowd: Awaited<ReturnType<typeof loadCrowd>>) {
  const group = new THREE.Group();
  const meetings = venues.map(venue => {
    const setting = terrace(venue);
    setting.name = venue.name;
    setting.position.z = venue.z;
    const deputy = crowd.createPerson('deputy', venue.deputy);
    const listener = crowd.createPerson('marcher', venue.visitor);
    deputy.group.position.set(-6.1, .14, -.6);
    listener.group.position.set(-7.07, .14, .55);
    listener.group.rotation.y = -.96;
    setting.add(deputy.group, listener.group);
    group.add(setting);
    return { deputy, listener };
  });
  function update(elapsed: number, reduced: boolean) {
    const t = reduced ? 0 : elapsed;
    meetings.forEach(({ deputy, listener }, i) => {
      deputy.group.rotation.y = 2.74 + .11 * Math.sin(t * 1.2 + i);
      deputy.animate(t, 0, 0);
      listener.animate(t, 0, 0);
    });
  }
  update(0, false);
  return { group, update };
}
