import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { SNOOKER_TABLE_CLOTHS } from '../../config/snookerRoyalClothPresets.js';
import { ROYAL_CLOTH_FINISH } from '../../config/poolRoyaleClothPresets.js';
import {
  applyRoyalClothLook,
  createRoyalClothMaps,
  refinePoolCloth,
  ROYAL_CLOTH_BUMP,
  ROYAL_CLOTH_REPEAT
} from './poolRoyaleClothDetail.js';

// UV span measured along the flat top of Pool Royal's Showood slate (metres).
// The original Snooker UVs describe an atlas, including the baked-in markings.
// Leave that channel intact and project a second one before scaling to game units.
const UV_PER_METRE = 8.11358 / 2.03993;
// Unwrapped span of the straight top edge of Object_82 in the Mesxwi profile.
// The same chart wraps the rubber nose, underside and the curved pocket jaws.
const CUSHION_ATLAS_PER_METRE = 0.6242 / 1.4552;

// The nose overhangs the cloth. Bake its contact shadow just behind the
// measured outline, leaving the six pocket openings clear. A single 128 KiB
// channel covers the slate and survives colour changes and weave refinement.
function addCushionShade(mesh, material, mapping) {
  const { field, cushionHeight, segments, pockets, centerX, centerZ, scale } = mapping;
  const width = 256, height = 512;
  const texels = width / (field.maxX - field.minX + 4 * cushionHeight);
  const data = new Uint8Array(width * height).fill(255);
  function shade(start, end, radius, strength) {
    const ax = start.x * texels + width / 2 - 0.5;
    const ay = start.y * texels + height / 2 - 0.5;
    const bx = end.x * texels + width / 2 - 0.5;
    const by = end.y * texels + height / 2 - 0.5;
    const dx = bx - ax, dy = by - ay;
    const lengthSq = dx * dx + dy * dy;
    if (!lengthSq) return;
    // Visit only the strip around this edge. Take the nearest shadow at
    // curved joins so the number of jaw facets never produces dark dots.
    const r = radius * texels;
    const left = Math.max(0, Math.ceil(Math.min(ax, bx) - r));
    const right = Math.min(width - 1, Math.floor(Math.max(ax, bx) + r));
    const top = Math.max(0, Math.ceil(Math.min(ay, by) - r));
    const bottom = Math.min(height - 1, Math.floor(Math.max(ay, by) + r));
    for (let y = top; y <= bottom; y++) {
      for (let x = left; x <= right; x++) {
        const t = THREE.MathUtils.clamp(((x - ax) * dx + (y - ay) * dy) / lengthSq, 0, 1);
        const u = x - ax - dx * t, v = y - ay - dy * t;
        const weight = Math.max(0, 1 - (u * u + v * v) / (r * r));
        const index = y * width + x;
        data[index] = Math.min(data[index], Math.round(255 * (1 - strength * weight ** 3)));
      }
    }
  }
  for (const { start, end, normal } of segments) {
    const inset = -0.48 * cushionHeight;
    shade(start.clone().addScaledVector(normal, inset), end.clone().addScaledVector(normal, inset),
      1.95 * cushionHeight, 0.82);
  }
  for (const { lip } of pockets) {
    for (let i = 1; i < lip.length; i++) shade(lip[i - 1], lip[i], 0.86 * cushionHeight, 0.36);
  }

  const { position } = mesh.geometry.attributes;
  const uv = new THREE.BufferAttribute(new Float32Array(position.count * 2), 2);
  const point = new THREE.Vector3();
  for (let i = 0; i < position.count; i++) {
    point.fromBufferAttribute(position, i).applyMatrix4(mesh.matrixWorld);
    uv.setXY(i, 0.5 + (centerX - point.x) * scale * texels / width,
      0.5 + (centerZ - point.z) * scale * texels / height);
  }
  mesh.geometry.setAttribute('uv2', uv);
  const mask = new THREE.DataTexture(data, width, height, THREE.RedFormat);
  mask.channel = 2;
  mask.minFilter = mask.magFilter = THREE.LinearFilter;
  mask.needsUpdate = true;
  material.aoMap = mask;
  // The overhead lamps are directional. Reuse Three's AO sample for their
  // occluded light too, without shadow maps or another transparent pass.
  material.onBeforeCompile = shader => {
    shader.fragmentShader = shader.fragmentShader.replace('#include <aomap_fragment>', `
      #include <aomap_fragment>
      reflectedLight.directDiffuse *= ambientOcclusion;
      reflectedLight.directSpecular *= ambientOcclusion;
    `);
  };
}

function addWeaveUV(mesh, mapping, target) {
  // The weave pitch is in pixels. Tile smaller mobile maps more often to
  // retain the same thread size as the standard 2K Pool surface.
  const density = UV_PER_METRE * Math.max(1, 2048 / target);
  const { position, uv: atlas } = mesh.geometry.attributes;
  if (mesh.name === 'Object_82') {
    // Projecting X+Y and Z+Y folds steep faces underneath opposite rails.
    // Keep the artist's unwrap and only rescale its physical thread pitch.
    const scale = density / CUSHION_ATLAS_PER_METRE;
    const layer = atlas.clone();
    for (let i = 0; i < atlas.count; i++) {
      layer.setXY(i, (atlas.getX(i) - 0.5) * scale, (atlas.getY(i) - 0.5) * scale);
    }
    mesh.geometry.setAttribute('uv1', layer);
    return;
  }
  const point = new THREE.Vector3();
  const uv = new THREE.BufferAttribute(new Float32Array(position.count * 2), 2);
  for (let i = 0; i < position.count; i++) {
    point.fromBufferAttribute(position, i).applyMatrix4(mesh.matrixWorld);
    const x = point.x - mapping.centerX;
    const z = point.z - mapping.centerZ;
    // Continue across the slate bevel where the baked UVs change islands.
    const h = point.y - mapping.clothSourceY;
    uv.setXY(i, 0.5 + (x + h) * density, 0.5 + (z + h) * density);
  }
  mesh.geometry.setAttribute('uv1', uv);
}

// One draw call for all the chalk. Use the same local coordinates as ball
// placement, including the slight off-centre location of the brown spot.
function createMarkings({ spots, field, ballRadius }) {
  const [x, z] = spots.brown;
  const radius = Math.abs(spots.green[0] - x);
  const start = z < spots.blue[1] ? Math.PI : 0;
  const width = ballRadius * 0.12;
  // Reserve a small feather around each stroke. Pass the signed distance to
  // the centreline and the physical half width in game units as the UV pair.
  const pad = ballRadius * 0.6;
  function stroke(part, halfWidth, arcRadius) {
    const { position, uv } = part.attributes;
    for (let i = 0; i < position.count; i++) {
      const y = position.getY(i);
      const distance = arcRadius == null ? y : Math.hypot(position.getX(i), y) - arcRadius;
      uv.setXY(i, distance, halfWidth);
    }
    return part;
  }
  const parts = [
    stroke(new THREE.PlaneGeometry(field.maxX - field.minX, 2 * pad), width / 2)
      .translate((field.minX + field.maxX) / 2, z, 0),
    stroke(new THREE.RingGeometry(radius - pad, radius + pad, 96, 2, start, Math.PI), width / 2, radius)
      .translate(x, z, 0),
    ...Object.values(spots).map(([sx, sz]) =>
      stroke(new THREE.CircleGeometry(pad, 20), width * 1.35, 0).translate(sx, sz, 0))
  ];
  const geometry = mergeGeometries(parts).rotateX(Math.PI / 2);
  parts.forEach(part => part.dispose());
  // A 3 mm line can fall entirely between samples on a phone. Filter only
  // the chalk at grazing angles, without enlarging the D or moving its spots.
  const mesh = new THREE.Mesh(geometry, new THREE.ShaderMaterial({
    side: THREE.DoubleSide, forceSinglePass: true, transparent: true,
    depthWrite: false, polygonOffset: true,
    polygonOffsetFactor: -1, polygonOffsetUnits: -1, toneMapped: false,
    uniforms: { ink: { value: new THREE.Color() }, pad: { value: pad } },
    vertexShader: `
      varying vec2 stroke;
      void main() {
        stroke = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform vec3 ink;
      uniform float pad;
      varying vec2 stroke;
      void main() {
        float pixel = clamp(fwidth(stroke.x), 0.00001, pad);
        float halfWidth = max(stroke.y, 0.46 * pixel);
        float coverage = clamp(0.5 + (halfWidth - abs(stroke.x)) / pixel, 0.0, 1.0);
        gl_FragColor = vec4(ink, coverage);
        #include <colorspace_fragment>
      }
    `
  }));
  mesh.name = 'snooker-baulk-D-spots';
  return mesh;
}

export function bindSnookerCloth(model, mapping, clothMat, cushionMat, quality, capabilities) {
  const target = Math.min(
    globalThis.navigator?.connection?.saveData ? 512 : 4096,
    quality.textureSize, capabilities?.maxTextureSize ?? 4096
  );
  const anisotropy = Math.max(1, Math.min(12, capabilities?.getMaxAnisotropy?.() ?? 1));
  const markings = createMarkings(mapping);
  const replaced = new Set();
  model.updateMatrixWorld(true);
  for (const [name, material] of [['Object_107', clothMat], ['Object_82', cushionMat]]) {
    const mesh = model.getObjectByName(name);
    addWeaveUV(mesh, mapping, target);
    if (material === clothMat) addCushionShade(mesh, material, mapping);
    replaced.add(mesh.material);
    material.name = mesh.material.name;
    material.side = THREE.DoubleSide;
    mesh.material = material;
  }
  // The bed and cushion shared one Baize material, and its packed surface
  // map was used by two slots. Release each native map exactly once.
  for (const material of replaced) {
    for (const value of new Set(Object.values(material))) {
      if (!value?.isTexture) continue;
      value.dispose();
      value.image?.close?.();
    }
    material.dispose();
  }

  function configure(texture) {
    texture.channel = 1;
    texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
    texture.repeat.set(ROYAL_CLOTH_REPEAT, ROYAL_CLOTH_REPEAT);
    texture.anisotropy = anisotropy;
    texture.generateMipmaps = true;
    texture.minFilter = THREE.LinearMipmapLinearFilter;
    texture.magFilter = THREE.LinearFilter;
    texture.needsUpdate = true;
  }

  let stop;
  let current;
  function setFinish(finish) {
    const preset = SNOOKER_TABLE_CLOTHS.find(item => item.id === finish?.clothTextureKey)
      ?? SNOOKER_TABLE_CLOTHS[0];
    if (current === preset) return;
    stop?.();
    const { map, bump } = createRoyalClothMaps(preset, target, configure);
    for (const material of [clothMat, cushionMat]) {
      material.map?.dispose();
      material.bumpMap?.dispose();
      // Clone the sampler, sharing the same pixel sources for both surfaces.
      material.map = material === clothMat ? map : map?.clone() ?? null;
      material.bumpMap = material === clothMat ? bump : bump?.clone() ?? null;
      applyRoyalClothLook(material, { ...ROYAL_CLOTH_FINISH, color: preset.baseColor });
      material.emissiveIntensity = preset.detail?.emissiveIntensity ?? 0.24;
      material.bumpScale = ROYAL_CLOTH_BUMP * 0.48 * quality.bumpScaleMultiplier *
        (preset.detail?.bumpMultiplier ?? 1);
      material.needsUpdate = true;
    }
    const { r, g, b } = clothMat.color;
    markings.material.uniforms.ink.value.setHex(0.2126 * r + 0.7152 * g + 0.0722 * b > 0.58 ? 0x17242a : 0xf2f5ec);
    current = preset;
    stop = refinePoolCloth(model, target);
  }
  return {
    markings, setFinish,
    dispose() {
      stop?.();
      markings.removeFromParent();
      markings.geometry.dispose();
      markings.material.dispose();
      // The table's releaseModel owns the active materials and maps.
    }
  };
}
