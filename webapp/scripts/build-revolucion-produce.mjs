// Kenney Food Kit (CC0 1.0) · https://kenney.nl/assets/food-kit
// Inputs from https://github.com/shorepine/kenney/tree/3694c6879e487c108f55677be7dd2ca75b07cc3b/3d/food
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import * as THREE from 'three';
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js';

const [input, output] = process.argv.slice(2);
if (!input || !output) {
  console.error('Usage: node build-revolucion-produce.mjs <folder-with-egg-and-tomato-glbs> <output.glb>');
  process.exit(1);
}
const hashes = {
  egg: '32e20b7ed798e42e3f121bc39813cd557fe1606f6e6a943478f1fd02c8cfbec3',
  tomato: 'c2179712b2fd4f5832f79f09f7188c4bc92f05798229d0e58264e1ca2558f4cc'
};
const { sin, cos, PI, exp, hypot } = Math;
const tau = 2 * PI;

function readSource(name) {
  const bytes = readFileSync(join(input, name + '.glb'));
  if (createHash('sha256').update(bytes).digest('hex') !== hashes[name]) {
    throw new Error(`Unexpected ${name}.glb. Expected SHA-256 ${hashes[name]}`);
  }
  // Both pinned GLBs use tightly packed float positions and UVs, and byte indices.
  const size = bytes.readUInt32LE(12);
  const gltf = JSON.parse(bytes.subarray(20, 20 + size));
  const primitive = gltf.meshes[0].primitives[0];
  function buffer(index) {
    const accessor = gltf.accessors[index];
    const view = gltf.bufferViews[accessor.bufferView];
    const start = 28 + size + (view.byteOffset || 0);
    return bytes.subarray(start, start + view.byteLength);
  }
  const positions = buffer(primitive.attributes.POSITION);
  const uv = buffer(primitive.attributes.TEXCOORD_0);
  const body = new Map(), leaves = new Map();
  for (const i of buffer(primitive.indices)) {
    // Split the green region of the tomato palette before welding coincident vertices.
    const part = name === 'tomato' && uv.readFloatLE(8 * i) < .8 ? leaves : body;
    const point = [0, 4, 8].map(offset => Math.round(positions.readFloatLE(12 * i + offset) * 1e6) / 1e6);
    part.set(point.join(','), point);
  }
  return { body: [...body.values()], leaves: [...leaves.values()] };
}

// Share angle-weighted normals across UV seams and poles.
function smoothNormals(geometry, indices) {
  const pos = geometry.attributes.position;
  const vertex = i => new THREE.Vector3().fromBufferAttribute(pos, i);
  const keys = Array.from({ length: pos.count }, (_, i) =>
    vertex(i).toArray().map(x => Math.round(x * 1e8)).join(','));
  const sums = new Map();
  for (let i = 0; i < indices.length; i += 3) {
    for (let corner = 0; corner < 3; corner++) {
      const index = indices[i + corner], origin = vertex(index);
      const a = vertex(indices[i + (corner + 1) % 3]).sub(origin);
      const b = vertex(indices[i + (corner + 2) % 3]).sub(origin);
      const angle = a.angleTo(b);
      const normal = sums.get(keys[index]) || new THREE.Vector3();
      sums.set(keys[index], normal.add(a.cross(b).normalize().multiplyScalar(angle)));
    }
  }
  const normals = keys.flatMap(key => sums.get(key).normalize().toArray());
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
}

// Each surface wraps horizontally, with both ends closing into a single point.
function mesh(name, color, surfaces, dimensions) {
  const positions = [], uvs = [], indices = [];
  for (const [columns, rows, point] of surfaces) {
    const start = positions.length / 3;
    for (let j = 0; j <= rows; j++) {
      for (let i = 0; i <= columns; i++) {
        const u = i / columns, v = j / rows;
        positions.push(...point(u === 1 ? 0 : u, v));
        uvs.push(u, 1 - v);
        if (i === columns || j === rows) continue;
        const a = start + j * (columns + 1) + i, b = a + columns + 1;
        if (j > 0) indices.push(a, a + 1, b);
        if (j < rows - 1) indices.push(b, a + 1, b + 1);
      }
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  if (dimensions) {
    geometry.center();
    const size = geometry.boundingBox.getSize(new THREE.Vector3()).toArray();
    geometry.scale(...dimensions.map((d, i) => d / size[i]));
  }
  smoothNormals(geometry, indices);
  const result = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ color, roughness: .58 }));
  result.name = name;
  result.material.name = name + ' surface';
  return result;
}

// Recover radius by height and subdivide the profile with a uniform cubic B-spline.
// Mirrored end rings give the profile a horizontal tangent at each pole.
function fruit(points, egg) {
  const byHeight = new Map();
  for (const [x, y, z] of points) byHeight.set(y, Math.max(byHeight.get(y) || 0, hypot(x, z)));
  const rings = [...byHeight].sort((a, b) => a[0] - b[0]);
  if (!egg) rings.push([rings.at(-1)[0] + .001, .018]);
  const [base, bottomRadius] = rings[0], [top, topRadius] = rings.at(-1);
  const control = [
    [base, -bottomRadius], [base - .012, 0], ...rings,
    [top + (egg ? .017 : .001), 0], [top, -topRadius]
  ];
  const segments = control.length - 3;
  function point(u, v) {
    const i = Math.min(segments - 1, Math.floor(v * segments)), t = v * segments - i;
    const weights = [(1 - t) ** 3, 4 - 6 * t * t + 3 * t ** 3, 1 + 3 * t + 3 * t * t - 3 * t ** 3, t ** 3];
    let [y, r] = [0, 1].map(k => weights.reduce((sum, w, j) => sum + control[i + j][k] * w / 6, 0));
    const angle = u * tau;
    if (egg) {
      r *= 1 + .036 * cos(PI * v) - .019 * cos(tau * v);
      y += .0006 * sin(angle) * sin(v * PI) ** 2;
    } else {
      // Five slightly irregular lobes and the depression beneath the stem.
      const pole = sin(PI * v), lobe = cos(5 * angle + .8 * v + .25 * sin(3 * angle));
      r *= 1 + .034 * lobe * (.45 + Math.abs(v - .5)) + .016 * sin(3 * angle + v) + .065 * (v - .5);
      y += .0024 * lobe * pole ** .8 + .0011 * cos(3 * angle) * pole ** 2;
      y += v < .5 ? .0018 * exp(-((r / .012) ** 2)) : -.012 * exp(-((r / .020) ** 2));
    }
    return [r * sin(angle), y, r * cos(angle)];
  }
  return egg ? mesh('Egg', 0xe0ba8d, [[32, 25, point]], [.066, .092, .066])
    : mesh('Tomato', 0xd5281c, [[48, 35, point]], [.12, .105, .12]);
}

function calyx(points) {
  // Preserve the directions of the four source sepals and curl their tips.
  const tips = points.filter(([x, , z]) => hypot(x, z) > .04);
  const leaves = tips.map(([x, , z], k) => [12, 16, (u, v) => {
    const a = Math.atan2(x, z) + .2 * sin(v * 3 + k * .8) * v;
    const r = .0014 + hypot(x, z) * (.84 + .08 * sin(k * 5)) * v;
    const width = .0094 * sin(PI * v) ** .8 * (1.5 - v);
    const h = .044 + .010 * sin(v * PI) - .0015 * v + .010 * v ** 6 + .002 * v * sin(k);
    const side = width * cos(tau * u);
    const y = h + width * (.20 * sin(tau * u) - .15 * cos(tau * u) ** 2);
    return [sin(a) * r + cos(a) * side, y, cos(a) * r - sin(a) * side];
  }]);
  const length = points.find(([x, y, z]) => hypot(x, z) < .008 && y > .13)[1] - .121604;
  const stem = (u, v) => {
    const r = v === 0 || v === 1 ? 0 : .0045 * (1 - .46 * v);
    return [r * sin(tau * u) + .004 * v * v, .042 + length * 1.34 * v, r * cos(tau * u) - .002 * v];
  };
  return mesh('Calyx', 0x508136, [...leaves, [12, 12, stem]]);
}

const egg = readSource('egg'), tomato = readSource('tomato');
const scene = new THREE.Scene();
scene.add(fruit(egg.body, true), fruit(tomato.body, false), calyx(tomato.leaves));
scene.userData = {
  source: 'Kenney Food Kit, CC0 1.0 https://kenney.nl/assets/food-kit',
  changes: 'Contour subdivision, reshaped and scaled fruit, curled sepals, new UVs and materials'
};

// Three's binary exporter uses the browser FileReader API to read its own Blobs.
globalThis.FileReader ??= class {
  async readAsArrayBuffer(blob) {
    this.result = await blob.arrayBuffer();
    this.onloadend();
  }
};
const glb = await new GLTFExporter().parseAsync(scene, { binary: true, trs: false });
writeFileSync(output, new Uint8Array(glb));
