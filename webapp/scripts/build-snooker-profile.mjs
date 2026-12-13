// Rebuild with node webapp/scripts/build-snooker-profile.mjs after importing the
// authored table. Source, attribution and licence are in mesxwi/NOTICE.md.
import { readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import sharp from 'sharp';
import { BufferAttribute, Texture } from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { encodeGeometry } from './cueTableProfile.mjs';

const root = new URL('../public/assets/snooker-royal/mesxwi/', import.meta.url);
const source = await readFile(new URL('snooker-table.glb', root));
const description = JSON.parse(source.subarray(20, 20 + source.readUInt32LE(12)));
const loader = new GLTFLoader();
loader.register(() => ({
  name: 'SnookerMapIds',
  async loadTexture(index) {
    const texture = new Texture();
    texture.userData.image = description.textures[index].source;
    return texture;
  }
}));
const { scene } = await loader.parseAsync(
  source.buffer.slice(source.byteOffset, source.byteOffset + source.length), ''
);
scene.updateMatrixWorld(true);

// Keep the position profiles, UV seams and tangent frames lossless. Store the
// local-to-table matrix once per part instead of shipping the export hierarchy.
const blobs = [];
let offset = 0;
function append(bytes) {
  const slice = [offset, bytes.length];
  const padding = (-bytes.length) & 3;
  blobs.push(bytes, Buffer.alloc(padding));
  offset += bytes.length + padding;
  return slice;
}
// Eight individually rotated legs use one turned profile. The exporter split
// each UV seam in a different vertex order. Match by UV then position and
// retain the sub-millimetre offsets for exact contact with the floor.
const leg = scene.getObjectByName('Object_95').geometry;
const legSupport = { rows: [], master: append(encodeGeometry(leg)) };
function makeLegVariant(input) {
  const shape = input.clone();
  const { position, uv } = shape.attributes;
  const reference = leg.attributes.position;
  const seams = leg.attributes.uv;
  const samples = new Float32Array(position.count);
  for (let i = 0; i < position.count; i++) {
    let distance = 1e-5;
    let source = -1;
    for (let j = 0; j < seams.count; j++) {
      if (seams.getX(j) !== uv.getX(i) || seams.getY(j) !== uv.getY(i)) continue;
      const gap = Math.hypot(position.getX(i) - reference.getX(j),
        position.getY(i) - reference.getY(j), position.getZ(i) - reference.getZ(j));
      if (gap < distance) {
        source = j;
        distance = gap;
      }
    }
    if (source < 0) throw new Error('Changed foot geometry requires a new profile');
    samples[i] = source;
    position.setXYZ(i, position.getX(i) - reference.getX(source),
      position.getY(i) - reference.getY(source), position.getZ(i) - reference.getZ(source));
  }
  shape.deleteAttribute('uv');
  shape.setAttribute('sample', new BufferAttribute(samples, 1));
  return append(encodeGeometry(shape));
}

const catalog = new Map();
const parts = [];
scene.traverse(node => {
  if (!node.isMesh) return;
  const m = node.material;
  if (!catalog.has(m)) {
    catalog.set(m, {
      name: m.name,
      metalness: m.metalness,
      roughness: m.roughness,
      specularIntensity: m.specularIntensity,
      transparent: m.transparent,
      normalScale: m.normalScale.toArray(),
      albedo: m.map?.userData.image,
      surface: m.roughnessMap?.userData.image,
      normal: m.normalMap?.userData.image
    });
  }
  const matrix = node.matrixWorld.toArray();
  if (/^Object_(67|93|95|97|99|101|103|105)$/.test(node.name)) {
    const { rows } = legSupport;
    const [x, y, z] = matrix.slice(12);
    if (rows.at(-1)?.z !== z) rows.push({ x, z, legs: [] });
    const row = rows.at(-1);
    if (row.legs.length) {
      legSupport.span ??= x - row.x;
      if (row.x + legSupport.span !== x) throw new Error('Leg span changed');
    }
    row.legs.push({
      name: node.name, y, cos: matrix[0], sin: matrix[8],
      adjustment: node.geometry === leg ? null : makeLegVariant(node.geometry)
    });
  } else {
    parts.push({ name: node.name, material: m.name, matrix, profile: append(encodeGeometry(node.geometry)) });
  }
});

// The first frame uses mips of every actual map, including both alpha masks.
// Native files remain untouched and can stream once the table is playable.
const materials = Array.from(catalog.values());
const images = [];
for (const [index, image] of description.images.entries()) {
  const material = materials.find(m => [m.albedo, m.surface, m.normal].includes(index));
  const color = material.albedo === index;
  const priority = ['Baize', 'cushion'].includes(material.name);
  const width = color ? (priority ? 1024 : 512) : (priority ? 512 : 256);
  const original = await readFile(new URL(image.uri, root));
  const mip = await sharp(original).resize(width).webp({ quality: color ? 91 : 88 }).toBuffer();
  images.push({ file: image.uri, mip: append(mip), color, priority });
}
const recipe = {
  format: 'snooker-v1', source: createHash('sha256').update(source).digest('hex'),
  materials, parts, images, legSupport
};
const metadata = Buffer.from(JSON.stringify(recipe));
const header = Buffer.alloc(4);
header.writeUInt32LE(metadata.length);
const payload = Buffer.concat([header, metadata, Buffer.alloc((-metadata.length) & 3), ...blobs]);
await writeFile(new URL('snooker-v1.bin', root), payload);
console.log(`Built ${parts.length} tabletop components and ${legSupport.rows.length} pairs of feet and ${images.length} starting mips in ${payload.length} bytes`);
