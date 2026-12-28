import * as THREE from 'three';
import { fillPoolCloth, makeRoyalYarn, YARN_SIZE } from './poolRoyaleWeave.js';

export const ROYAL_CLOTH_REPEAT = 1.52;
export const ROYAL_CLOTH_BUMP = 0.64 * 1.52 * 1.34 * 1.26 * 1.18 * 1.12;

// The Showood bed spans 8.11358 UV units over 2.03993 m. At eight
// repeats per colour tile each microtile is 20.68 mm across. Keep the
// physical size even on mobile, where Snooker scales up its colour UVs.
const yarnSources = new Map();
export function applyRoyalYarn(material, snooker = false, uvScale = 1) {
  let sources = yarnSources.get(snooker);
  if (!sources) {
    const { normal, roughness } = makeRoyalYarn(snooker);
    const source = data => new THREE.Source({ data, width: YARN_SIZE, height: YARN_SIZE });
    sources = { normal: source(normal), roughness: source(roughness) };
    yarnSources.set(snooker, sources);
  }
  function sampler(source, format) {
    const texture = new THREE.DataTexture(null, YARN_SIZE, YARN_SIZE, format);
    texture.source = source;
    texture.channel = snooker ? 1 : 0;
    texture.repeat.setScalar(ROYAL_CLOTH_REPEAT * 8 / uvScale);
    texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
    texture.anisotropy = Math.min(8, material.map?.anisotropy ?? 2);
    texture.generateMipmaps = true;
    texture.minFilter = THREE.LinearMipmapLinearFilter;
    texture.magFilter = THREE.LinearFilter;
    texture.needsUpdate = true;
    return texture;
  }
  material.bumpMap = null;
  material.normalMap = sampler(sources.normal, THREE.RGBAFormat);
  material.roughnessMap = sampler(sources.roughness, THREE.RGFormat);
  material.normalScale.setScalar(0.85);
}

const toRgb = (hex) => {
  const color = new THREE.Color(hex ?? 0xffffff);
  return {
    r: Math.round(color.r * 255),
    g: Math.round(color.g * 255),
    b: Math.round(color.b * 255)
  };
};

export function createRoyalClothMaps(preset, target, applyTextureDefaults) {
  if (typeof ImageData === 'undefined') {
    return { map: null, bump: null };
  }
  const SIZE = Math.min(target, 128);
  const palette = preset.palette;
  const shadow = toRgb(palette.shadow);
  const base = toRgb(palette.base);
  const accent = toRgb(palette.accent);
  const highlight = toRgb(palette.highlight);
  const sparkleScale = Number.isFinite(preset.sparkle) ? preset.sparkle : 1;
  const strayScale = Number.isFinite(preset.stray) ? preset.stray : 1;

  const image = new ImageData(SIZE, SIZE);
  const weave = { shadow, base, accent, highlight, sparkleScale, strayScale, yarnRelief: true };
  fillPoolCloth(image.data, SIZE, weave, target / SIZE);

  const colorMap = new THREE.CanvasTexture(image);
  // CanvasTexture defaults to a flipped image, DataTexture to unflipped.
  // Keep highlights and relief on the same fibres at every refinement.
  colorMap.flipY = false;
  colorMap.colorSpace = THREE.SRGBColorSpace;
  applyTextureDefaults(colorMap);
  colorMap.userData.weave = weave;
  colorMap.userData.tone = preset.id;

  const bumpMap = new THREE.DataTexture(image.data, SIZE, SIZE, THREE.RGBAFormat);
  applyTextureDefaults(bumpMap);

  return { map: colorMap, bump: bumpMap, mapSource: 'procedural' };
}

export function applyRoyalClothLook(mat, option) {
  if (mat.color && option?.color) mat.color.set(option.color);
  if (mat.emissive && mat.color) mat.emissive.copy(mat.color).multiplyScalar(0.045);
  if ('metalness' in mat) mat.metalness = option?.metalness ?? 0;
  if ('roughness' in mat) mat.roughness = option?.roughness ?? mat.roughness ?? 1;
  if ('envMapIntensity' in mat) mat.envMapIntensity = option?.envMapIntensity ?? 0;
}

// Keep each mesh's UV transforms, colour space and filters. WebGL textures
// cannot be resized after upload, so release their old allocation first.
function upgrade(materials, pixels, size) {
  const image = new THREE.Source(new ImageData(pixels, size, size));
  const relief = materials.some(mat => mat.bumpMap) && new THREE.Source({ data: pixels, width: size, height: size });
  for (const { map, bumpMap } of materials) {
    for (const texture of [map, bumpMap]) {
      if (!texture) continue;
      texture.dispose();
      texture.source = texture === map ? image : relief;
      texture.needsUpdate = true;
    }
  }
}

// One cancellable job queue per table. All six cushions of the same colour
// share a single weave, as does the slate when using a matching finish.
export function refinePoolCloth(root, target) {
  const presets = new Map();
  root.traverse(({ material }) => {
    const meta = material?.map?.userData;
    if (!meta?.weave || material.map.image.width >= target) return;
    if (!presets.has(meta.tone)) presets.set(meta.tone, { weave: meta.weave, materials: [] });
    presets.get(meta.tone).materials.push(material);
  });
  const jobs = [];
  for (const size of [512, target]) {
    if (size > target) continue;
    for (const preset of presets.values()) jobs.push({ ...preset, size });
    if (size === target) break;
  }
  let worker;
  let timer;
  let stopped = false;
  function stop() {
    stopped = true;
    worker?.terminate();
    worker = null;
    clearTimeout(timer);
    jobs.length = 0;
  }
  function apply(pixels) {
    if (stopped) return;
    const { materials, size } = jobs.shift();
    upgrade(materials, pixels, size);
    next();
  }
  function next() {
    if (!jobs.length) return stop();
    const { size, weave } = jobs[0];
    if (worker) {
      worker.postMessage({ size, target, weave });
      return;
    }
    // Restricted webviews can disable workers. Yield between rows there.
    const pixels = new Uint8ClampedArray(size * size * 4);
    let row = 0;
    const draw = () => {
      const end = Math.min(size, row + Math.max(1, Math.floor(4096 / size)));
      fillPoolCloth(pixels, size, weave, target / size, row, end);
      row = end;
      if (row === size) apply(pixels);
      else timer = setTimeout(draw, 0);
    };
    timer = setTimeout(draw, 0);
  }
  if (!jobs.length) return stop;
  try {
    worker = new Worker(new URL('./poolRoyaleCloth.worker.js', import.meta.url), { type: 'module' });
    worker.onmessage = ({ data }) => apply(data);
    worker.onerror = () => {
      worker?.terminate();
      worker = null;
      if (!stopped) next();
    };
  } catch {
    worker = null;
  }
  next();
  return stop;
}
