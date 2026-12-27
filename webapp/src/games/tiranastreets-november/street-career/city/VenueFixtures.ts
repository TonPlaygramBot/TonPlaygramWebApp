import * as T from 'three';
import { Parts } from '../../../tirana-environment/parkEquipment';
import { courtKit } from '../../../tirana-environment/courtEquipment';
import { courtTexture } from '../../../tirana-environment/courtPaint';
import type { VenueSite } from './venueSites.mjs';

const iron = 0x233b46, ivory = 0xfff4dc, wood = 0xae6437;

// Use the same markings, sagging net and white tape as Tirana's mapped courts.
export function tennisCourt(width: number, depth: number, clay = false) {
  const court = new T.Group();
  const map = courtTexture(clay ? 'redTennis' : 'tennis');
  const floor = new T.Mesh(
    new T.BoxGeometry(width, .08, depth),
    new T.MeshStandardMaterial({ map, color: map ? 0xffffff : 0x497862, roughness: .95 })
  );
  floor.position.y = -.04;
  floor.receiveShadow = true;
  const net = new T.Mesh(courtKit('tennis'), new T.MeshStandardMaterial({ vertexColors: true }));
  net.scale.set(width * .085, width < 10 ? .84 : 1, 1);
  net.name = 'Tennis net';
  court.add(floor, net);
  return court;
}

function parkTable(parts: Parts, domino: boolean) {
  parts.rod([0, .04, 0], [0, .75, 0], .17, iron);
  parts.rod([0, 0, 0], [0, .06, 0], .4, iron);
  parts.box([0, .74, 0], [1.3, .1, 1.3], wood);
  parts.box([0, .79, 0], [1.18, .02, 1.18], domino ? 0x25495c : 0x14654f);
  for (const side of [-1, 1]) {
    for (const axis of [0, 1]) {
      const x = axis ? side : 0, z = axis ? 0 : side;
      parts.rod([x, 0, z], [x, .43, z], .09, iron);
      for (let i = -1; i <= 1; i++) {
        parts.box([x * (1 + i * .14), .44, z * (1 + i * .14)],
          axis ? [.13, .065, .55] : [.55, .065, .13], wood);
      }
    }
  }
  if (domino) {
    for (let i = 0; i < 6; i++) {
      const x = (i - 2.5) * .116;
      parts.box([x, .815, 0], [.11, .03, .054], ivory);
      parts.box([x, .831, 0], [.002, .002, .052], iron);
      for (const side of [-1, 1]) {
        const n = side < 0 ? i : i + 1;
        const pip = (a: number, b: number) => {
          const u = x + side * .0275 + a * .014;
          parts.rod([u, .83, b * .014], [u, .832, b * .014], .004, iron);
        };
        if (n % 2) pip(0, 0);
        for (const t of [-1, 1]) {
          if (n >= 2) pip(t, t);
          if (n >= 4) pip(t, -t);
          if (n === 6) pip(t, 0);
        }
      }
    }
  } else {
    for (const side of [-1, 1]) {
      for (let i = -2; i <= 2; i++) {
        parts.box([i * .108, .802, side * .36], [.1, .004, .146], ivory);
        parts.box([i * .108, .805, side * .36], [.087, .002, .132], 0x8e2d3b);
      }
    }
    for (let i = -1; i <= 1; i++) {
      parts.box([i * .126, .802, 0], [.112, .004, .16], ivory);
      for (const sign of [-1, 1])
        parts.box([i * .126, .805, sign * .033], [.031, .002, .031], i ? 0xbb1726 : iron);
    }
  }
}

function pingPong(parts: Parts) {
  parts.box([0, .73, 0], [1.525, .06, 2.74], 0x18528b);
  for (const side of [-1, 1]) {
    for (const end of [-1, 1]) parts.box([side * .63, .35, end * 1.12], [.065, .7, .065], iron);
    parts.box([0, .761, side * 1.36], [1.525, .002, .02], ivory);
    parts.box([side * .752, .761, 0], [.02, .002, 2.74], ivory);
    parts.box([side * .78, .834, 0], [.025, .18, .035], iron);
    parts.rod([side * .37, .764, side * .91], [side * .37, .783, side * .91], .09,
      side > 0 ? 0xca293b : 0x161c25, 16);
    parts.box([side * .37, .775, side * 1.05], [.036, .026, .14], wood);
  }
  parts.box([0, .761, 0], [.008, .002, 2.74], ivory);
  parts.box([0, .84, 0], [1.56, .15, .009], 0x1d2e44);
  parts.box([0, .918, 0], [1.56, .008, .011], ivory);
}

function racingFlag(parts: Parts) {
  parts.box([0, .07, 0], [.52, .14, .52], iron);
  parts.rod([0, .14, 0], [0, 2.67, 0], .035, iron);
  parts.box([0, 1.5, 0], [.7, .13, .055], 0xf34d24);
  for (let x = 0; x < 4; x++) for (let y = 0; y < 6; y++)
    parts.box([(x - 1.5) * .175, 1.65 + y * .175, 0], [.175, .175, .05], (x + y) % 2 ? 0x101621 : ivory);
}

export function streetFixture(site: VenueSite) {
  const group = new T.Group();
  group.name = 'TPG · ' + site.id + ' · ' + site.slug;
  if (site.slug === 'tennisroyal') {
    group.add(tennisCourt(site.w, site.d));
  } else {
    const parts = new Parts();
    if (site.slug === 'tabletennisroyal') pingPong(parts);
    else if (site.slug === 'kartroyale') racingFlag(parts);
    else parkTable(parts, site.slug === 'domino-royal');
    const mesh = new T.Mesh(parts.finish(), new T.MeshStandardMaterial({ vertexColors: true, roughness: .6 }));
    mesh.receiveShadow = true;
    group.add(mesh);
  }
  group.rotation.y = site.yaw;
  return group;
}

// A small backdrop for paused game previews. In free roam the surrounding
// landscape, walking paths and vegetation are already part of the city.
export function outdoorSetting() {
  const group = new T.Group();
  const parts = new Parts();
  parts.box([0, -.11, 0], [60, .16, 60], 0x598055);
  for (let x = -3; x <= 3; x++) for (let z = -3; z <= 3; z++) {
    parts.box([x * .7, -.015, z * .7], [.694, .03, .694], (x+z)%2 ? 0xb9ada1 : 0xb5a697);
  }
  for (let i = -3; i <= 3; i++) {
    const x = i * 2.1;
    parts.box([x, .18, -3.15], [2.06, .38, .78], 0x958574);
    parts.box([x, .52, -3.15], [2, .36, .74], 0x336643);
    parts.rod([x, 0, -5], [x, 3, -5], .1, 0x684331);
  }
  group.add(new T.Mesh(parts.finish(), new T.MeshStandardMaterial({ vertexColors: true })));
  const leaves = new T.IcosahedronGeometry(1.6, 1);
  const crowns = new T.InstancedMesh(leaves, new T.MeshStandardMaterial({flatShading:true}), 7);
  for (let i = 0; i < 7; i++) {
    crowns.setMatrixAt(i, new T.Matrix4().makeTranslation((i-3) * 2.1, 3 + (i%3)*.3, -5));
    crowns.setColorAt(i, new T.Color(i % 2 ? 0x527939 : 0x416837));
  }
  group.add(crowns);
  return group;
}
