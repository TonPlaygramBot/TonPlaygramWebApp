import { Source } from 'three';
import { fillPoolCloth } from './poolRoyaleWeave.js';

// Keep each mesh's UV transforms, colour space and filters. WebGL textures
// cannot be resized after upload, so release their old allocation first.
function upgrade(materials, pixels, size) {
  const image = new Source(new ImageData(pixels, size, size));
  const relief = new Source({ data: pixels, width: size, height: size });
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
