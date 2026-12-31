import * as T from 'three';
import {TURI_COLLAR_PATCH} from './turiCollarPatch.mjs';

const HEAD_MATERIAL = 'Turi multi-view head';
const PORTRAIT_REPAIR_MAX_EDGE = 2048;
const keyFor = (p, i) => `${Math.round(p.getX(i) * 1e5)},${Math.round(p.getY(i) * 1e5)},${Math.round(p.getZ(i) * 1e5)}`;

/** Find the two authored UV edges representing one physical edge. A UV island
 * is not a new surface: its duplicated vertices must light and filter together.
 * Keep opposing surfaces (mouth/eyelids) and genuine creases separate. */
export function turiSurfaceSeams(geometry) {
  const position = geometry.getAttribute('position'), uv = geometry.getAttribute('uv'),
    normal = geometry.getAttribute('normal'), index = geometry.getIndex();
  if (!position || !uv || !normal) return {edges: [], groups: []};
  // Assign a representative to each rounded position. Only a split
  // position can have different UVs. Most edges need no seam bookkeeping.
  const keys = [], vertices = new Map(), edges = new Map();
  const representative = new Uint32Array(position.count);
  const split = new Uint8Array(position.count);
  for (let i = 0; i < position.count; i++) {
    const key = keyFor(position, i);
    let group = vertices.get(key);
    if (!group) {
      group = [i];
      vertices.set(key, group);
      keys[i] = key;
    } else {
      group.push(i);
      split[group[0]] = 1;
    }
    representative[i] = group[0];
  }
  const at = i => index ? index.getX(i) : i;
  const count = index?.count || position.count;
  // Store the first corner offset until a second triangle shares this
  // edge. Reconstruct in the original atlas order for identical blending.
  function side(corner) {
    const start = corner - corner % 3;
    const a = at(corner), b = at(start + (corner + 1) % 3);
    const inner = at(start + (corner + 2) % 3);
    return keys[representative[a]] < keys[representative[b]] ? {a, b, inner} : {a:b, b:a, inner};
  }
  for (let i = 0; i < count; i++) {
    const a = representative[at(i)], b = representative[at(i%3===2 ? i-2 : i+1)];
    if (a === b || !(split[a] || split[b])) continue;
    const lo = Math.min(a, b), hi = Math.max(a, b);
    const key = position.count <= 2**26 ? lo * position.count + hi : `${lo}:${hi}`;
    const seen = edges.get(key);
    if (seen === undefined) edges.set(key, i);
    else if (typeof seen === 'number') edges.set(key, [side(seen), side(i)]);
    else edges.set(key, null); // Non-manifold, as in the source mesh.
  }
  const dot = (a, b) => normal.getX(a) * normal.getX(b) + normal.getY(a) * normal.getY(b) + normal.getZ(a) * normal.getZ(b);
  const uvDistance = (a, b) => Math.hypot(uv.getX(a) - uv.getX(b), uv.getY(a) - uv.getY(b));
  const result = [];
  for (const pair of edges.values()) {
    if (!Array.isArray(pair)) continue;
    const [a, b] = pair;
    if (uvDistance(a.a, b.a) + uvDistance(a.b, b.b) < 1e-4) continue;
    if (dot(a.a, b.a) < .8 || dot(a.b, b.b) < .8) continue;
    result.push(pair);
  }
  return {edges: result, groups: [...vertices.values()].filter(group => group.length > 1 && group.every(i => dot(i, group[0]) > .8))};
}

/** Narrow, symmetric exposure correction at verified atlas seams. Samples come
 * from INSIDE each triangle, never from the black atlas background. A matching
 * gutter outside each edge protects mipmaps without blurring facial features.
 * The original pixels are read-only; only a 4-texel seam band is changed. */
export function repairTuriAtlasPixels(geometry, pixels, width, height, seams = turiSurfaceSeams(geometry)) {
  const uv = geometry.getAttribute('uv'), result = new Uint8ClampedArray(pixels);
  // One small weight buffer avoids three full floating-point image copies on
  // phones. Accumulate into the result; always sample the immutable source.
  const weights = new Uint16Array(width * height);
  const point = i => [uv.getX(i) * (width - 1), uv.getY(i) * (height - 1)];
  const edgeFrame = edge => {
    const a = point(edge.a), b = point(edge.b), inside = point(edge.inner);
    const dx = b[0] - a[0], dy = b[1] - a[1], length = Math.hypot(dx, dy);
    let nx = -dy / length, ny = dx / length;
    if ((inside[0] - a[0]) * nx + (inside[1] - a[1]) * ny < 0) {nx = -nx; ny = -ny;}
    return {a, b, nx, ny, length};
  };
  const pixelAt = (x, y) => (Math.max(0, Math.min(height - 1, Math.round(y))) * width + Math.max(0, Math.min(width - 1, Math.round(x))));
  for (const pair of seams.edges) {
    const frames = pair.map(edgeFrame);
    if (frames.some(frame => !Number.isFinite(frame.length) || frame.length < .2)) continue;
    const steps = Math.min(128, Math.max(2, Math.ceil(Math.max(...frames.map(f => f.length)))));
    for (let step = 0; step <= steps; step++) {
      const t = step / steps, samples = frames.map(f => {
        const x = f.a[0] + (f.b[0] - f.a[0]) * t, y = f.a[1] + (f.b[1] - f.a[1]) * t;
        return {x, y, pixel: pixelAt(x + f.nx * 1.5, y + f.ny * 1.5)};
      });
      const a = samples[0].pixel * 4, b = samples[1].pixel * 4;
      // Discard a badly undersized UV sliver instead of dragging atlas black
      // across the face. Dark hair remains untouched by exposure correction.
      const valid = Math.min(pixels[a] + pixels[a + 1] + pixels[a + 2], pixels[b] + pixels[b + 1] + pixels[b + 2]) > 48;
      for (let side = 0; side < 2; side++) {
        const f = frames[side], sample = samples[side], source = sample.pixel * 4;
        for (let band = -3; band <= 4; band++) {
          const pixel = pixelAt(sample.x + f.nx * band, sample.y + f.ny * band), offset = pixel * 4;
          // Existing texels can belong to a tightly packed neighbouring island.
          // Extend into empty black padding only, never paint across that island.
          if (band < 0 && pixels[offset] + pixels[offset + 1] + pixels[offset + 2] > 24) continue;
          const blend = band <= 0 ? 1 : Math.max(0, 1 - band / 4);
          if (!blend) continue;
          const weight = band < 0 ? 1 : 5, previous = weights[pixel];
          for (let c = 0; c < 3; c++) {
            const average = valid ? (pixels[a + c] + pixels[b + c]) * .5 : pixels[source + c];
            const original = band < 0 ? pixels[source + c] : pixels[offset + c];
            // Limit exposure changes; retain moles, beard and original likeness.
            const correction = Math.max(-32, Math.min(32, average - pixels[source + c]));
            const value = band < 0 ? average : original + correction * blend;
            result[offset + c] = (result[offset + c] * previous + value * weight) / (previous + weight);
          }
          weights[pixel] += weight;
        }
      }
    }
  }
  return result;
}

const BODY_MATERIAL = 'model';
const BODY_VERTEX_COUNT = 46515;
const BODY_INDEX_COUNT = 244644;
const BODY_ATLAS_SIZE = 2048;
const SAMPLE_SIZE = 9;
const JPEG_TOLERANCE = 4;

/** The correction is calibrated on the original body atlas only. Confirm
 * existing source colours first: other characters, resized atlases and
 * unknown Turi revisions retain exactly their own textures. */
export function applyTuriCollarPatch(pixels, width, height) {
  if(width!==BODY_ATLAS_SIZE||height!==BODY_ATLAS_SIZE||pixels.length!==width*height*4)return 0;
  const patch=atob(TURI_COLLAR_PATCH), targets=[];
  for(let j=0;j<patch.length;j+=SAMPLE_SIZE){
    const offset=4*(patch.charCodeAt(j)|(patch.charCodeAt(j+1)<<8)|(patch.charCodeAt(j+2)<<16));
    if(offset<0||offset+3>=pixels.length||pixels[offset+3]!==255||
      [0,1,2].some(c=>Math.abs(pixels[offset+c]-patch.charCodeAt(j+3+c))>JPEG_TOLERANCE))continue;
    targets.push([j,offset]);
  }
  if(targets.length<.98*patch.length/SAMPLE_SIZE)return 0;
  for(const [j,i] of targets){
    for(let c=0;c<3;c++)pixels[i+c]+=patch.charCodeAt(j+6+c)-patch.charCodeAt(j+3+c);
  }
  return targets.length;
}

function prepareTuriCollar(mesh, canvasFactory){
  const geometry=mesh.geometry, texture=mesh.material.map, image=texture?.image;
  if(!canvasFactory||geometry.getAttribute('position')?.count!==BODY_VERTEX_COUNT||
    geometry.getIndex()?.count!==BODY_INDEX_COUNT||image?.width!==BODY_ATLAS_SIZE||image.height!==BODY_ATLAS_SIZE)return;
  try{
    const canvas=canvasFactory();canvas.width=image.width;canvas.height=image.height;
    const context=canvas.getContext('2d',{willReadFrequently:true});if(!context)return;
    context.drawImage(image,0,0);
    const data=context.getImageData(0,0,canvas.width,canvas.height);
    const changed=applyTuriCollarPatch(data.data,canvas.width,canvas.height);
    if(!changed)return;
    context.putImageData(data,0,0);
    // Already an owned texture view; preserve UV transform and PBR settings.
    texture.source=new T.Source(canvas);
    texture.userData.turiCollarTexels=changed;
    texture.needsUpdate=true;
  }catch{
    // If texture pixels cannot be read, retain the unmodified authored map.
  }
}

/** Hija's visible portrait is its emissive color atlas. Only choose it on the
 * exact prepared canonical head; the historic diffuse-only Turi is unchanged.
 * A 2048^2 maximum also bounds the temporary RGBA/seam-weight buffers.
 * Higher-resolution atlases stay native, unmodified until offline QA. */
export function turiPortraitSeamTexture(mesh, root) {
  const material = mesh.material, geometry = mesh.geometry;
  const head = mesh.isSkinnedMesh && material?.name === HEAD_MATERIAL;
  const positions = geometry.getAttribute('position')?.count, indices = geometry.getIndex()?.count;
  const canonical = head && positions === 130154 && indices === 288306;
  // The authored optional oral slit is installed after this source repair.
  // Do not reprocess that altered lip topology if handed an installed rig.
  if (head && geometry.userData?.turiOralSlit === 'c99d2b79-oral-v1' &&
      positions === 130294 && indices === 288510 && material.emissiveMap) return undefined;
  if (!canonical || !material.emissiveMap) return material?.map;
  const texture = material.emissiveMap, image = texture.image;
  if (!material.userData?.humanSurfacePrepared || texture.colorSpace !== T.SRGBColorSpace ||
      texture.userData?.turiSeamsRepaired ||
      !Number.isInteger(image?.width) || !Number.isInteger(image?.height) ||
      image.width < 1 || image.height < 1 || image.width > PORTRAIT_REPAIR_MAX_EDGE || image.height > PORTRAIT_REPAIR_MAX_EDGE)
    return undefined;
  let shared = false;
  root.traverse(other => {
    if (other === mesh || !other.isMesh) return;
    for (const m of Array.isArray(other.material) ? other.material : [other.material])
      if (m && Object.values(m).includes(texture)) shared = true;
  });
  // Do not recolor another material slot/mesh or allocate a second atlas.
  // An emissive texture used by this head's data slots is not a color-only atlas.
  if (shared || Object.entries(material).some(([key,value]) =>
    value === texture && key !== 'map' && key !== 'emissiveMap')) return undefined;
  return texture;
}

/** Turi-only preparation, called once before skeleton cloning. Shared source
 * geometry and source images remain immutable; disposal restores live clones. */
export function prepareTuriSurfaceContinuity(root) {
  const owned = [], canvasFactory = typeof document === 'undefined' ? null : () => document.createElement('canvas');
  let hasTuriHead=false;
  const bodyMeshes=[];
  root.traverse(mesh => {
    if(mesh.isMesh&&mesh.material?.name===BODY_MATERIAL)bodyMeshes.push(mesh);
    if (!mesh.isMesh || Array.isArray(mesh.material) || mesh.material?.name !== HEAD_MATERIAL) return;
    hasTuriHead=true;
    const source = mesh.geometry, seams = turiSurfaceSeams(source);
    if (!seams.groups.length) return;
    const geometry = source.clone(), normal = geometry.getAttribute('normal');
    for (const group of seams.groups) {
      let x = 0, y = 0, z = 0;
      for (const i of group) {x += normal.getX(i); y += normal.getY(i); z += normal.getZ(i);}
      const length = Math.hypot(x, y, z); if (!length) continue;
      for (const i of group) normal.setXYZ(i, x / length, y / length, z / length);
    }
    normal.needsUpdate = true; mesh.geometry = geometry; owned.push({mesh, source, geometry});
    mesh.userData.turiSurfaceSeams = seams.edges.length;
    const texture = turiPortraitSeamTexture(mesh, root), image = texture?.image;
    if (!canvasFactory || !image || !image.width || !image.height) return;
    try {
      const canvas = canvasFactory(); canvas.width = image.width; canvas.height = image.height;
      const context = canvas.getContext('2d', {willReadFrequently: true}); if (!context) return;
      context.drawImage(image, 0, 0);
      const data = context.getImageData(0, 0, canvas.width, canvas.height);
      data.data.set(repairTuriAtlasPixels(geometry, data.data, canvas.width, canvas.height, seams));
      context.putImageData(data, 0, 0);
      // The material/texture are already owned clones from prepareHumanMaterials.
      texture.source = new T.Source(canvas); texture.needsUpdate = true;
      texture.userData.turiSeamsRepaired = true;
    } catch {
      // A non-readable external image retains its authored atlas; do not break
      // character loading. The shipped embedded GLB images are same-origin.
    }
  });
  if(hasTuriHead)for(const mesh of bodyMeshes)prepareTuriCollar(mesh,canvasFactory);
  return instances => {
    const originals = new Map(owned.map(item => [item.geometry, item.source]));
    for (const {mesh, source, geometry} of owned) if (mesh.geometry === geometry) mesh.geometry = source;
    instances?.traverse(mesh => {if (originals.has(mesh.geometry)) mesh.geometry = originals.get(mesh.geometry);});
    for (const {geometry} of owned) geometry.dispose();
    owned.length = 0;
  };
}
