import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// Original, dimensional TonPlayGram joinery. Per-instance resources are owned
// by their returned handle; no model fetch, vendor texture or shared disposer.
function microSurface(kind) {
  const size = 64;
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const i = (y * size + x) * 4;
    const warp = 2 * Math.PI * (x + y * .01) / size;
    const weave = (x % 4 < 2 ? 10 : -10) * (y % 4 < 2 ? 1 : -1);
    const grain = 9 * Math.sin(11 * warp + .8 * Math.sin(2 * Math.PI * y / size))
      + 5 * Math.cos(17 * warp + .55 * Math.cos(2 * Math.PI * y / size));
    const sample = Math.round(223 + (kind === 'weave' ? weave : grain));
    data.set([sample, sample, sample, 255], i);
  }
  const map = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(kind === 'weave' ? 5 : 3, kind === 'weave' ? 5 : 1);
  map.generateMipmaps = true;
  map.minFilter = THREE.LinearMipmapLinearFilter;
  map.magFilter = THREE.LinearFilter;
  map.needsUpdate = true;
  return map;
}

function build(name) {
  const root = new THREE.Group();
  root.name = name;
  const batches = new Map();
  const textures = new Set();
  const materials = new Set();
  const material = (color, roughness, metalness = 0, map = null) => {
    if (map) textures.add(map);
    const m = new THREE.MeshStandardMaterial({ color, roughness, metalness, map });
    materials.add(m);
    return m;
  };
  const part = (source, mat, x, y, z, rx = 0, ry = 0, rz = 0) => {
    const geo = source.index ? source.toNonIndexed() : source;
    if (geo !== source) source.dispose();
    geo.rotateX(rx).rotateY(ry).rotateZ(rz).translate(x, y, z);
    const batch = batches.get(mat) || [];
    batch.push(geo);
    batches.set(mat, batch);
  };
  const box = (mat, w, h, d, r, x, y, z, rx = 0, ry = 0, rz = 0) =>
    part(new RoundedBoxGeometry(w, h, d, 2, r), mat, x, y, z, rx, ry, rz);
  const cylinder = (mat, top, bottom, height, y, sides = 48, x = 0, z = 0) =>
    part(new THREE.CylinderGeometry(top, bottom, height, sides), mat, x, y, z);
  function finish() {
    for (const [mat, parts] of batches) {
      const geo = mergeGeometries(parts);
      parts.forEach(part => part.dispose());
      const mesh = new THREE.Mesh(geo, mat);
      mesh.castShadow = mesh.receiveShadow = true;
      root.add(mesh);
    }
    batches.clear();
    let disposed = false;
    return { group:root, dispose() {
      if (disposed) return;
      disposed = true;
      root.removeFromParent();
      root.children.forEach(node => node.geometry.dispose());
      materials.forEach(mat => mat.dispose());
      textures.forEach(texture => texture.dispose());
      root.clear();
    }};
  }
  return { root, material, part, box, cylinder, finish };
}

/** Tournament table: veneered knife-edge apron, flush textile insert, satin
 * brass inlays and a ribbed pedestal that leaves the seats' knees unobstructed. */
export function createArenaTable({
  radius, surfaceY, finish = '#4c3025', base = '#211a25', accent = '#b89458', clothColor = '#243b3d',
  brandPlateTexture = null, signatureId = null
}) {
  const b = build('tonplaygram-arena-table');
  const r = radius, h = surfaceY;
  const wood = b.material(finish, .42, 0, microSurface('grain'));
  const dark = b.material(base, .47, .1);
  const brass = b.material(accent, .39, .61);
  const cloth = b.material(clothColor, .87, 0, microSurface('weave'));
  b.cylinder(wood, r, r * .947, h * .084, h * .944);
  b.cylinder(wood, r * .985, r, h * .014, h * .989);
  b.part(new THREE.RingGeometry(r * .888, r * .985, 64), wood, 0, h, 0, -Math.PI / 2);
  // Inner textile is visually flush; the top edge never crosses the board plane.
  b.cylinder(cloth, r * .887, r * .887, h * .007, h * .9965, 64);
  b.cylinder(dark, r * .962, r * .937, h * .09, h * .857);
  b.cylinder(brass, r * .982, r * .974, h * .009, h * .905);
  b.cylinder(brass, r * .944, r * .934, h * .006, h * .816);
  b.cylinder(dark, r * .16, r * .258, h * .697, h * .419, 16);
  b.cylinder(wood, r * .22, r * .25, h * .094, h * .119, 16);
  b.cylinder(dark, r * .31, r * .37, h * .051, h * .0255, 24);
  b.cylinder(brass, r * .307, r * .318, h * .016, h * .055, 24);
  for (let i = 0; i < 12; i++) {
    const a = i * Math.PI / 6;
    b.box(wood, r * .026, h * .622, r * .024, r * .008,
      Math.sin(a) * r * .205, h * .432, Math.cos(a) * r * .205, .1 * Math.cos(a),
      a, -.1 * Math.sin(a));
  }
  const plaque = brandPlateTexture && b.material(0xffffff, .45, .12, brandPlateTexture);
  if (plaque) {
    // Inside the unchanged outer bounds and beneath the vertical game board.
    // The original rail logo faces the player from an angled apron, not the playfield.
    const angle = .43;
    const width = Math.min(r * .35, h * .192);
    const radius = r * .968;
    b.part(new THREE.PlaneGeometry(width, width * .25), plaque,
      Math.sin(angle) * radius, h * .856, Math.cos(angle) * radius, 0, angle);
  }
  const furniture = b.finish();
  if (signatureId) furniture.group.userData.arenaSignature = signatureId;
  if (plaque) {
    const badge = furniture.group.children.find(mesh => mesh.material === plaque);
    badge.name = 'TonPlayGram Pool Royal plaque';
    badge.userData.brandPlateStyle = 'pool-royal';
    badge.raycast = () => {}; // Decorative only, never a picker/collision candidate.
  }
  return { ...furniture, setFinish(value) { wood.color.set(value); } };
}

/** Curved, piped upholstery over a restrained metal underframe. Local +Z is
 * towards the table, matching the existing chair-group lookAt convention. */
export function createArenaArmchair({
  width: w, depth: d, height: h, seatY: s, upholstery = '#315067', frame = '#242732', accent = '#b89458'
}) {
  const b = build('tonplaygram-arena-armchair');
  const textile = microSurface('weave');
  const seat = b.material(upholstery, .78, 0, textile);
  const dark = b.material(new THREE.Color(upholstery).multiplyScalar(.58), .72, 0, textile);
  const piping = b.material(new THREE.Color(upholstery).multiplyScalar(1.42), .64);
  const metal = b.material(frame, .47, .38);
  const brass = b.material(accent, .34, .66);
  const cushion = h * .14;
  b.root.userData.seatTop = s;
  b.box(dark, w * .96, h * .12, d * .91, h * .042, 0, s - cushion - h * .032, 0);
  b.box(piping, w * .845, h * .019, d * .714, h * .008, 0, s - h * .088, d * .044);
  b.box(seat, w * .817, cushion, d * .69, h * .051, 0, s - cushion / 2, d * .046);
  const backHeight = h - s + h * .12;
  b.box(dark, w * .963, backHeight, d * .224, h * .064,
    0, h - backHeight / 2 - h * .01, -d * .366, -.09);
  b.box(seat, w * .842, backHeight * .88, d * .17, h * .057,
    0, h - backHeight / 2 - h * .006, -d * .284, -.09);
  for (const side of [-1, 1]) {
    b.box(dark, w * .182, h * .231, d * .70, h * .052,
      side * w * .403, s + h * .062, d * .023, 0, side * -.06);
    b.box(seat, w * .197, h * .104, d * .735, h * .042,
      side * w * .401, s + h * .163, d * .021, 0, side * -.06);
    b.box(piping, w * .018, h * .017, d * .58, h * .006,
      side * w * .454, s + h * .177, d * .036, 0, side * -.06);
    for (const end of [-1, 1]) {
      const leg = s - cushion - h * .065;
      b.box(metal, w * .062, leg, d * .060, w * .012,
        side * w * .342, leg / 2 + h * .017, end * d * .302, end * -.10, 0, side * .11);
      b.cylinder(brass, w * .038, w * .044, h * .034, h * .017, 16,
        side * w * .36, end * d * .316);
    }
  }
  return b.finish();
}
