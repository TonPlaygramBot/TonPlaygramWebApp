import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

import { buildRinkSurface } from './rinkSurface.mjs';
export { rinkDecalMetrics } from './rinkSurface.mjs';

export function arenaTableMetrics(field) {
  const rail = field.w * 0.066;
  return {
    rail,
    outerWidth: field.w + 2 * rail,
    outerLength: field.h + 2 * rail,
    floorY: -field.w * 0.56
  };
}

// Longitudinal strokes in the anodized rail finish. The grain affects
// microfacet roughness, so the highlight rolls with the camera.
function brushedFinish() {
  const width = 256, height = 32;
  const pixels = new Uint8Array(width * height * 2);
  let seed = 457;
  for (let x = 0; x < width; x++) {
    seed = seed * 16807 % 2147483647;
    const value = 130 + seed % 95;
    for (let y = 0; y < height; y++) {
      seed = seed * 16807 % 2147483647;
      pixels[2 * (x + y * width) + 1] = value + seed % 31;
    }
  }
  const map = new THREE.DataTexture(pixels, width, height, THREE.RGFormat);
  map.magFilter = THREE.LinearFilter;
  map.minFilter = THREE.LinearMipmapLinearFilter;
  map.generateMipmaps = true;
  map.needsUpdate = true;
  return map;
}

// Authored TonPlayGram geometry. The deck is Y=0; rail and goal interior
// faces are aligned to the exact lines the fixed-step simulation uses.
export function buildAirHockeyArenaTable(field, goalMaterial, contacts) {
  const group = new THREE.Group();
  group.name = 'air-hockey-tonplaygram-table';
  const { w, h, goalW } = field;
  const { rail, outerWidth, outerLength, floorY } = arenaTableMetrics(field);
  const grain = brushedFinish();
  const carbon = new THREE.MeshStandardMaterial({ color: 0x102034, roughness: 0.31, metalness: 0.42 });
  const frame = new THREE.MeshStandardMaterial({ color: 0x26455f, roughness: .46, roughnessMap: grain, metalness: .72 });
  const bumper = new THREE.MeshStandardMaterial({ color: 0x151c28, roughness: 0.72 });
  const trim = new THREE.MeshStandardMaterial({ color: 0xedd1a5, roughness: .34, roughnessMap: grain, metalness: .78 });
  const shadow = new THREE.MeshStandardMaterial({ color: 0x03050a, roughness: .96 });
  const north = new THREE.MeshStandardMaterial({ color: 0x27b0f1, emissive: 0x0274ee, emissiveIntensity: 1.2 });
  const south = new THREE.MeshStandardMaterial({ color: 0xff604e, emissive: 0xf91709, emissiveIntensity: 1.1 });
  const rink = buildRinkSurface(field, contacts);
  const ownedMaterials = [carbon, frame, bumper, trim, shadow, north, south, rink];
  const boxes = new Map();
  const batches = new Map();
  function box(name, width, height, length, radius, x, y, z, material, tilt = 0) {
    const bevel = Math.max(0, Math.min(radius, width * 0.45, height * 0.45, length * 0.45));
    const key = [width, height, length, bevel].join(',');
    if (!boxes.has(key)) boxes.set(key, bevel
      ? new RoundedBoxGeometry(width, height, length, 2, bevel)
      : new THREE.BoxGeometry(width, height, length));
    // All these pieces are rigid. Keep the two ends' emissive colours and
    // the live goal theme separate, even when they share the same bevel.
    const geometry = boxes.get(key);
    const batchKey = [name, geometry.id, material.id].join(':');
    if (!batches.has(batchKey)) batches.set(batchKey, { name, geometry, material, points: [] });
    batches.get(batchKey).points.push([x, y, z, tilt]);
  }
  const transform = new THREE.Matrix4();
  function addParts(name, geometry, material, points) {
    let parts;
    if (points.length === 1) {
      const [x, y, z, tilt] = points[0];
      parts = new THREE.Mesh(geometry, material);
      parts.position.set(x, y, z);
      parts.rotation.z = tilt;
    } else {
      parts = new THREE.InstancedMesh(geometry, material, points.length);
      points.forEach(([x, y, z, tilt = 0], index) => {
        parts.setMatrixAt(index, transform.makeRotationZ(tilt).setPosition(x, y, z));
      });
    }
    parts.name = name;
    group.add(parts);
  }
  const screws = [], vents = [];
  const deck = new THREE.Mesh(new THREE.PlaneGeometry(w, h), rink);
  deck.name = 'air-hockey-playing-plane';
  deck.rotation.x = -Math.PI / 2;
  group.add(deck);
  box('rounded main chassis', outerWidth, 6.4, outerLength, 1.45, 0, -3.32, 0, carbon);
  box('cabinet waist trim', outerWidth + .06, .26, outerLength + .06, .12, 0, -1.68, 0, trim);
  box('lower chassis', outerWidth - 1.6, 2.8, outerLength - 2.3, 1.15, 0, -7.15, 0, shadow);
  for (const side of [-1, 1]) {
    const x = side * (w / 2 + rail / 2);
    // Set the metal back from the rubber contact face to avoid coplanar surfaces.
    box('outer side rail', rail - .24, 2.8, h, .52, x + side * .12, 1.12, 0, frame);
    box('inner side bumper', 0.42, 1.2, h, 0.04, side * (w / 2 + 0.21), 0.59, 0, bumper);
    box('side satin inlay', .32, .14, h - 1, .065, x - side * rail * .31, 2.56, 0, trim);
    box('recessed light channel', .79, .12, h * .95, .055, x + side * rail * .24, 2.54, 0, shadow);
    for (let i = -4; i <= 4; i++) screws.push([x - side * .22, 2.55, i * h * .116]);
    for (const end of [-1, 1]) {
      const zone = end < 0 ? north : south;
      box('side light diffuser', .42, .13, h * .442, .06,
        x + side * rail * .24, 2.6, end * h * .246, zone);
      const stop = (outerWidth - goalW) / 2;
      const stopX = side * (goalW / 2 + stop / 2);
      const stopZ = end * (h / 2 + rail / 2);
      box('goal shoulder', stop, 2.8, rail - .24, 0.63, stopX, 1.12, stopZ + end * .12, frame);
      box('inner end bumper', (w - goalW) / 2, 1.2, 0.42, 0.04,
        side * (w + goalW) / 4, 0.59, end * (h / 2 + 0.21), bumper);
      box('color-coded end cap', stop * .70, .14, .62, .05, stopX, 2.56, stopZ, zone);
      box('end inlay', stop * .70, .14, .22, .05, stopX, 2.56, stopZ + end * .71, trim);
      for (const offset of [-.39, .39]) screws.push([stopX + stop * offset, 2.55, stopZ]);
      for (let i = 0; i < 13; i++) {
        vents.push([side * (w * .27 + i * .91), -3.94, end * outerLength / 2]);
      }
      box('goal collar', 0.85, 2.88, rail + 0.14, 0.34, side * (goalW / 2 + 0.425), 1.15, stopZ, trim);
      const legZ = end * h * 0.322;
      const legX = side * w * 0.33;
      box('angled cabinet support', w * 0.105, -floorY - 7.4, rail * 2.1, 1.1,
        legX, (floorY - 7.4) / 2 + 0.5, legZ, frame, side * -0.09);
      box('rubber foot', w * 0.19, 1.5, rail * 2.9, 0.62, legX, floorY + 0.75, legZ, bumper);
      box('cabinet side light', 0.45, 0.54, h * 0.32, 0.19,
        side * (outerWidth / 2 - 0.06), -3.6, end * h * 0.25, zone);
    }
  }
  addParts('flush bolt heads', new THREE.CylinderGeometry(.34, .37, .11, 16), trim, screws);
  addParts('hex sockets', new THREE.CylinderGeometry(.17, .17, .05, 6), shadow,
    screws.map(([x, y, z]) => [x, y + .055, z]));
  addParts('blower intake vents', new THREE.BoxGeometry(.45, 2.22, .1), shadow, vents);
  for (const end of [-1, 1]) {
    const zone = end < 0 ? north : south;
    box('dark goal return bed', goalW, 0.3, rail * 0.92, 0.09, 0, 0.06, end * (h / 2 + rail * .46), shadow);
    box('dark goal return back', goalW, 1.26, rail * 0.36, 0.16, 0, 0.28, end * (h / 2 + rail * .86), shadow);
    box('goal target strip', goalW * .87, 0.17, 0.47, 0.06, 0, 0.2, end * (h / 2 + rail * .61), goalMaterial);
    box('goal apron', goalW * 1.42, 3.55, .8, .34, 0, -3.92, end * outerLength / 2, frame);
    box('return slot', goalW * 1.23, 2.45, .72, .33, 0, -3.92, end * (outerLength / 2 + .24), shadow);
    box('return lip', goalW * 1.19, .46, 1.2, .18, 0, -5.04, end * (outerLength / 2 + .56), bumper);
    box('goal apron light', goalW * .72, .26, .28, .08, 0, -2.81, end * (outerLength / 2 + .6), zone);
  }
  for (const { name, geometry, material, points } of batches.values()) {
    addParts(name, geometry, material, points);
  }
  const ownedGeometry = new Set(group.children.map(part => part.geometry));
  return {
    group, floorY, outerWidth, outerLength,
    dispose() {
      for (const geometry of ownedGeometry) geometry.dispose();
      for (const material of ownedMaterials) material.dispose();
      for (const part of group.children) if (part.isInstancedMesh) part.dispose();
      grain.dispose();
      rink.map?.dispose();
      group.removeFromParent();
    }
  };
}

// Join two strips in a single draw, leaving out the faces between them.
// Both meshes use the same angular samples so their shared edges meet exactly.
function puckBands(radius, outside, inside) {
  const profile = [...outside, ...inside];
  const segments = 24;
  const geometry = new THREE.LatheGeometry(
    profile.map(([x, y]) => new THREE.Vector2(x * radius, y * radius)), segments
  );
  const stride = (profile.length - 1) * 6;
  const gap = (outside.length - 1) * 6;
  geometry.setIndex(new THREE.BufferAttribute(geometry.index.array.filter((_, i) => {
    const offset = i % stride;
    return offset < gap || offset >= gap + 6;
  }), 1));
  return geometry;
}

export function buildAirHockeyArenaPieces(malletRadius, puckRadius, player, opponent, puckMaterial) {
  const gripHeight = malletRadius * 0.94;
  const knobRadius = malletRadius * 0.45;
  const r = malletRadius;
  const profile = (points, radius) => new THREE.LatheGeometry(
    points.map(([x, y]) => new THREE.Vector2(x * radius, y * radius)), 64
  );
  const malletGeometry = profile([
    [0, 0], [.91, 0], [.97, .016], [.995, .043], [1, .064], [1, .104],
    [.99, .139], [.967, .16], [.923, .179], [.852, .189], [.818, .185],
    [.78, .18], [.665, .187], [.566, .209], [.468, .244], [.39, .31],
    [.346, .392], [.314, .5], [.324, .626], [.38, .7], [.438, .743],
    [.45, .785], [.45, .862], [.428, .912], [.392, .94], [0, .94]
  ], r);
  const stripe = new THREE.MeshStandardMaterial({ color: 0xf3d3a1, roughness: .23, metalness: .69 });
  const rubber = new THREE.MeshStandardMaterial({ color: 0x081321, roughness: .71 });
  const accent = new THREE.TorusGeometry(r * .85, r * .022, 8, 48);
  const grip = profile([
    [.345, .4], [.352, .412], [.322, .51], [.335, .62], [.345, .65], [.341, .653]
  ], r);
  const sole = profile([[.99, .014], [.999, .024], [.999, .044], [.995, .05]], r);
  for (const [group, material] of [player, opponent]) {
    group.add(new THREE.Mesh(malletGeometry, material), new THREE.Mesh(grip, rubber), new THREE.Mesh(sole, rubber));
    const ring = new THREE.Mesh(accent, stripe);
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = r * .19;
    group.add(ring);
  }
  // The ink replaces the lid between two shared radii. No second cap
  // underneath it, even when a phone has a low precision depth buffer.
  const rim = [.918, .312], seam = [.72, .312], hub = [.38, .312];
  const puckGeometry = puckBands(puckRadius, [
    [0, 0], [.895, 0], [.974, .035], [1, .08], [1, .249], [.966, .29], rim
  ], [hub, [.34, .29], [0, .29]]);
  const puck = new THREE.Mesh(puckGeometry, puckMaterial);
  // A matte graphite band against the bright deck and a warm inner band
  // against the dark centre badge. Separate vertices keep the print edge crisp.
  const ink = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .72, metalness: .025 });
  const inset = puckBands(puckRadius, [rim, seam], [seam, hub]);
  const graphite = new THREE.Color(0x08131d);
  const bands = [graphite, graphite, new THREE.Color(0xfff4de), new THREE.Color(0x686662)];
  const tint = [];
  for (let i = 0; i < inset.attributes.position.count; i++) {
    const color = bands[i % bands.length];
    tint.push(color.r, color.g, color.b);
  }
  inset.setAttribute('color', new THREE.Float32BufferAttribute(tint, 3));
  const top = new THREE.Mesh(inset, ink);
  const puckGroup = new THREE.Group();
  puckGroup.add(puck, top);
  return {
    puckGroup, knobRadius, gripHeight,
    dispose() {
      for (const resource of [malletGeometry, grip, sole, accent, puckGeometry, top.geometry, ink, stripe, rubber]) {
        resource.dispose();
      }
    }
  };
}
