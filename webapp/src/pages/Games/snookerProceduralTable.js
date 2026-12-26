import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { decodeGeometry } from './shared/cueTableProfile.js';
import { TABLE_MODEL_OPENSOURCE_GLB_URL } from './snookerTableModel.js';

const directory = TABLE_MODEL_OPENSOURCE_GLB_URL.slice(0, TABLE_MODEL_OPENSOURCE_GLB_URL.lastIndexOf('/') + 1);
export const SNOOKER_PROFILE_URL = directory + 'snooker-v1.bin';

async function decodeImage(blob) {
  if (typeof createImageBitmap === 'function') {
    return createImageBitmap(blob, { colorSpaceConversion: 'none', premultiplyAlpha: 'none' });
  }
  const url = URL.createObjectURL(blob);
  try {
    return await new THREE.ImageLoader(new THREE.LoadingManager()).loadAsync(url);
  } finally {
    URL.revokeObjectURL(url);
  }
}

function createMaterial(recipe, maps) {
  const m = recipe.specularIntensity === undefined
    ? new THREE.MeshStandardMaterial()
    : new THREE.MeshPhysicalMaterial({ specularIntensity: recipe.specularIntensity });
  m.setValues({
    name: recipe.name,
    roughness: recipe.roughness,
    metalness: recipe.metalness,
    side: THREE.DoubleSide,
    transparent: recipe.transparent,
    depthWrite: !recipe.transparent,
    map: maps[recipe.albedo] ?? null,
    roughnessMap: maps[recipe.surface] ?? null,
    metalnessMap: maps[recipe.surface] ?? null,
    normalMap: maps[recipe.normal] ?? null
  });
  m.normalScale.fromArray(recipe.normalScale);
  return m;
}

// Repeat a turned wooden leg at each surveyed support row. Each pair shares
// the same span. Per-leg seam ordering and the original tiny deviations from
// the master template keep highlights, UVs and the lower-leg fitting exact.
function buildLegs(scene, support, material, slice) {
  const master = decodeGeometry(slice(support.master));
  const base = master.attributes.position;
  for (const row of support.rows) {
    for (const [side, foot] of row.legs.entries()) {
      const geometry = foot.adjustment ? decodeGeometry(slice(foot.adjustment)) : master;
      if (foot.adjustment) {
        const { position, sample } = geometry.attributes;
        const uv = master.attributes.uv.clone();
        for (let i = 0; i < position.count; i++) {
          const j = sample.getX(i);
          position.setXYZ(i, base.getX(j) + position.getX(i),
            base.getY(j) + position.getY(i), base.getZ(j) + position.getZ(i));
          uv.copyAt(i, master.attributes.uv, j);
        }
        geometry.deleteAttribute('sample');
        geometry.setAttribute('uv', uv);
      }
      const mesh = new THREE.Mesh(geometry, material);
      mesh.name = foot.name;
      mesh.matrixAutoUpdate = false;
      mesh.matrix.set(
        foot.cos, 0, foot.sin, row.x + side * support.span,
        0, 1, 0, foot.y,
        -foot.sin, 0, foot.cos, row.z,
        0, 0, 0, 1
      );
      scene.add(mesh);
    }
  }
}

function releaseModel(scene) {
  const maps = new Set();
  const materials = new Set();
  scene.traverse(mesh => {
    if (!mesh.isMesh) return;
    mesh.geometry.dispose();
    for (const m of [mesh.material].flat()) materials.add(m);
  });
  for (const material of materials) {
    for (const value of Object.values(material)) if (value?.isTexture) maps.add(value);
    material.dispose();
  }
  for (const map of maps) {
    map.dispose();
    map.image?.close?.();
  }
}

// One compact request contains all twenty-two surface profiles and a first
// mip of every map. Mesh names and transforms are used by the existing bed
// fitting and cushion contact code, including the eight adjustable feet.
function disposableBaizeImages(recipe, replaceBaize) {
  if (!replaceBaize) return new Set();
  const baize = recipe.materials.filter(m => m.name === 'Baize');
  if (baize.length !== 1) return new Set();
  const parts = recipe.parts.filter(p => p.material === 'Baize');
  if (parts.length !== 2 || !['Object_82','Object_107'].every(n => parts.some(p => p.name === n))) return new Set();
  const ids = [baize[0].albedo, baize[0].surface, baize[0].normal];
  if (new Set(ids).size !== 3 || ids.some(i => !Number.isInteger(i) || i < 0 || i >= recipe.images.length) ||
     recipe.materials.some(m => m !== baize[0] && [m.albedo,m.surface,m.normal].some(i => ids.includes(i)))) return new Set();
  return new Set(ids);
}

export async function buildSnookerProfile(bytes, decode = decodeImage, { replaceBaize = false } = {}) {
  const length = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength).getUint32(0, true);
  const recipe = JSON.parse(new TextDecoder().decode(bytes.subarray(4, 4 + length)));
  if (recipe.format !== 'snooker-v1') throw new Error('Unsupported snooker profile');
  const skipped = disposableBaizeImages(recipe, replaceBaize);
  const origin = (length + 7) & ~3;
  const slice = ([offset, size]) => bytes.subarray(origin + offset, origin + offset + size);
  const scene = new THREE.Group();
  const images = await Promise.allSettled(recipe.images.map((image, index) =>
    skipped.has(index) ? Promise.resolve(null) : decode(new Blob([slice(image.mip)], { type: 'image/webp' }))
  ));
  const failure = images.find(result => result.status === 'rejected');
  if (failure) {
    for (const result of images) result.value?.close?.();
    throw failure.reason;
  }
  const maps = images.map(({ value }, index) => {
    if (skipped.has(index)) return null;
    const texture = new THREE.Texture(value);
    texture.flipY = false;
    texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
    if (recipe.images[index].color) texture.colorSpace = THREE.SRGBColorSpace;
    texture.needsUpdate = true;
    return texture;
  });
  const materials = new Map(recipe.materials.map(m => [m.name, createMaterial(m, maps)]));
  try {
    buildLegs(scene, recipe.legSupport, materials.get('Legs'), slice);
    for (const part of recipe.parts) {
      const mesh = new THREE.Mesh(decodeGeometry(slice(part.profile)), materials.get(part.material));
      mesh.name = part.name;
      mesh.matrixAutoUpdate = false;
      mesh.matrix.fromArray(part.matrix);
      scene.add(mesh);
    }
  } catch (error) {
    for (const map of maps) map?.image?.close?.();
    throw error;
  }

  // A single native map at a time bounds decode/upload spikes. Give the cloth
  // and rail markings priority. Keep the playable mip on interrupted downloads.
  const order = recipe.images.map(({ priority, color }, index) => ({
    index, rank: Number(priority) * 2 + Number(color)
  })).sort((a, b) => b.rank - a.rank);
  async function refine(signal, request = fetch) {
    if (globalThis.navigator?.connection?.saveData) return;
    // A game can replace the starter baize before this pass. Don't download
    // or resurrect its detached 4K maps. Raw profile viewers retain all maps.
    const attached = new Set();
    scene.traverse(({ material }) => {
      if (material) for (const m of [material].flat()) for (const value of Object.values(m)) {
        if (value?.isTexture) attached.add(value);
      }
    });
    for (const { index } of order) {
      if (!attached.has(maps[index])) continue;
      if (signal.aborted) return;
      try {
        const response = await request(directory + recipe.images[index].file, { signal, priority: 'low' });
        if (!response.ok) continue;
        const image = await decode(await response.blob());
        if (signal.aborted) {
          image.close?.();
          return;
        }
        const texture = maps[index];
        const previous = texture.image;
        // Three uses immutable texStorage2D. Release the smaller GPU storage
        // before sending different dimensions through the same material slot.
        texture.dispose();
        texture.image = image;
        texture.needsUpdate = true;
        previous.close?.();
      } catch {
        // Offline or released during decode. The starter map is still valid.
      }
    }
  }
  return { scene, refine, omittedBaize: skipped.size === 3, dispose: () => releaseModel(scene) };
}

export async function loadSnookerTable(signal, options = {}) {
  try {
    const response = await fetch(SNOOKER_PROFILE_URL, { signal, priority: 'high' });
    if (!response.ok) throw new Error(`Table profile HTTP ${response.status}`);
    return await buildSnookerProfile(new Uint8Array(await response.arrayBuffer()), decodeImage, options);
  } catch (error) {
    if (signal.aborted) throw error;
    // A previously installed offline pack may contain only the original GLB.
    const { scene } = await new GLTFLoader(new THREE.LoadingManager()).loadAsync(TABLE_MODEL_OPENSOURCE_GLB_URL);
    return { scene, dispose: () => releaseModel(scene) };
  }
}
