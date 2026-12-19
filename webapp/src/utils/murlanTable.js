import * as THREE from 'three';
import { mountArenaPedestal } from '../games/shared/arenaFurniture.js';
import { createPoolRoyalBrandPlateTexture } from './poolRoyalBrandPlate.js';
import { applySRGBColorSpace } from './colorSpace.js';
import { swatchThumbnail } from '../config/storeThumbnails.js';
import {
  applyWoodTextures,
  WOOD_FINISH_PRESETS,
  WOOD_GRAIN_OPTIONS,
  WOOD_GRAIN_OPTIONS_BY_ID,
  DEFAULT_WOOD_GRAIN_ID,
  disposeMaterialWithWood
} from './woodMaterials.js';

const DEFAULT_TABLE_BASE_OPTION = Object.freeze({
  id: 'obsidian',
  label: 'Obsidian Base',
  baseColor: '#141414',
  columnColor: '#0b0d10',
  trimColor: '#1f232a',
  metalness: 0.75,
  roughness: 0.35
});

const DEFAULT_TABLE_WOOD_OPTION = Object.freeze({
  id: 'peelingPaintWeathered',
  label: 'Wood Peeling Paint Weathered',
  presetId: 'oak',
  grainId: 'wood_peeling_paint_weathered'
});

export const DEFAULT_TABLE_CLOTH_OPTION = Object.freeze({
  id: 'emerald',
  label: 'Emerald Cloth',
  feltTop: '#0f6a2f',
  feltBottom: '#054d24',
  emissive: '#021a0b'
});

const POLYHAVEN_PREFERRED_SIZES = ['4k', '2k', '1k'];
const CLOTH_TEXTURE_CACHE = new Map();
const SHARED_TEXTURE_LOADER = new THREE.TextureLoader();
SHARED_TEXTURE_LOADER.setCrossOrigin?.('anonymous');
let BRAND_PLATE_TEXTURE = null;

function pickBestTextureUrls(apiJson, preferredSizes = POLYHAVEN_PREFERRED_SIZES) {
  if (!apiJson || typeof apiJson !== 'object') {
    return { diffuse: null, normal: null, roughness: null };
  }

  const urls = [];
  const walk = (value) => {
    if (!value) return;
    if (typeof value === 'string') {
      const lower = value.toLowerCase();
      if (value.startsWith('http') && (lower.includes('.jpg') || lower.includes('.png'))) {
        urls.push(value);
      }
      return;
    }
    if (Array.isArray(value)) {
      value.forEach(walk);
      return;
    }
    if (typeof value === 'object') {
      Object.values(value).forEach(walk);
    }
  };
  walk(apiJson);

  const pick = (keywords) =>
    urls
      .filter((url) => keywords.some((kw) => url.toLowerCase().includes(kw)))
      .map((url) => {
        const lower = url.toLowerCase();
        let score = 0;
        preferredSizes.forEach((size, index) => {
          if (lower.includes(size)) {
            score += (preferredSizes.length - index) * 10;
          }
        });
        if (lower.includes('jpg')) score += 6;
        if (lower.includes('png')) score += 3;
        if (lower.includes('preview') || lower.includes('thumb')) score -= 50;
        if (lower.includes('.exr')) score -= 100;
        return { url, score };
      })
      .sort((a, b) => b.score - a.score)[0]?.url;

  return {
    diffuse: pick(['diff', 'diffuse', 'albedo', 'basecolor']),
    normal: pick(['nor_gl', 'normal_gl', 'nor', 'normal']),
    roughness: pick(['rough', 'roughness'])
  };
}

async function loadPolyhavenTextureSet(assetId, textureLoader, maxAnisotropy = 1) {
  if (!assetId || !textureLoader) return null;
  const key = `${assetId.toLowerCase()}|${maxAnisotropy}`;
  if (CLOTH_TEXTURE_CACHE.has(key)) {
    return CLOTH_TEXTURE_CACHE.get(key);
  }

  const promise = (async () => {
    try {
      const response = await fetch(`https://api.polyhaven.com/files/${encodeURIComponent(assetId)}`);
      if (!response.ok) return null;
      const json = await response.json();
      const urls = pickBestTextureUrls(json, POLYHAVEN_PREFERRED_SIZES);
      if (!urls.diffuse) return null;
      const load = (url, isColor) =>
        new Promise((resolve, reject) => {
          textureLoader.load(
            url,
            (texture) => {
              if (isColor) applySRGBColorSpace(texture);
              texture.flipY = false;
              texture.anisotropy = Math.max(texture.anisotropy ?? 1, maxAnisotropy);
              texture.needsUpdate = true;
              resolve(texture);
            },
            undefined,
            () => reject(new Error('texture load failed'))
          );
        });

      const [diffuse, normal, roughness] = await Promise.all([
        load(urls.diffuse, true),
        urls.normal ? load(urls.normal, false) : null,
        urls.roughness ? load(urls.roughness, false) : null
      ]);

      const normalize = (texture) => {
        if (!texture) return;
        texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
        texture.anisotropy = Math.max(texture.anisotropy ?? 1, maxAnisotropy);
        texture.needsUpdate = true;
      };
      [diffuse, normal, roughness].forEach(normalize);

      return { diffuse, normal, roughness };
    } catch (error) {
      return null;
    }
  })();

  CLOTH_TEXTURE_CACHE.set(key, promise);
  promise.catch(() => CLOTH_TEXTURE_CACHE.delete(key));
  return promise;
}

async function applyPolyhavenClothTexture(parts, clothOption, renderer) {
  const clothMat = parts?.surfaceMat;
  if (!clothMat || !clothOption?.sourceId) return;
  const maxAnisotropy = renderer?.capabilities?.getMaxAnisotropy?.() ?? 8;
  const requestId = `${clothOption.sourceId}-${Date.now()}`;
  clothMat.userData = { ...(clothMat.userData || {}), polyhavenRequestId: requestId, sourceId: clothOption.sourceId };

  const textures = await loadPolyhavenTextureSet(
    clothOption.sourceId,
    SHARED_TEXTURE_LOADER,
    maxAnisotropy
  );
  if (!textures) return;
  if (clothMat.userData?.polyhavenRequestId !== requestId) return;

  const repeat = Number.isFinite(clothOption.repeat) ? clothOption.repeat : 2.2;
  const applyRepeat = (tex) => {
    if (!tex) return;
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeat, repeat);
    tex.needsUpdate = true;
  };

  if (textures.diffuse) {
    clothMat.map = textures.diffuse;
    applyRepeat(textures.diffuse);
  }
  if (textures.normal) {
    clothMat.normalMap = textures.normal;
    applyRepeat(textures.normal);
  }
  if (textures.roughness) {
    clothMat.roughnessMap = textures.roughness;
    applyRepeat(textures.roughness);
  }

  if (clothMat.color && clothOption.baseColor) {
    clothMat.color.set(clothOption.baseColor);
  } else if (clothMat.color) {
    clothMat.color.set('#ffffff');
  }
  clothMat.needsUpdate = true;
}

export function createRegularPolygonShape(sides = 8, radius = 1) {
  const shape = new THREE.Shape();
  for (let i = 0; i < sides; i += 1) {
    const angle = (i / sides) * Math.PI * 2 - Math.PI / 2;
    const x = Math.cos(angle) * radius;
    const y = Math.sin(angle) * radius;
    if (i === 0) {
      shape.moveTo(x, y);
    } else {
      shape.lineTo(x, y);
    }
  }
  shape.closePath();
  return shape;
}

function createOvalShape(width, height, segments = 48) {
  const shape = new THREE.Shape();
  const halfSegments = Math.max(12, segments);
  for (let i = 0; i <= halfSegments; i += 1) {
    const angle = (i / halfSegments) * Math.PI * 2;
    const x = Math.cos(angle) * (width / 2);
    const y = Math.sin(angle) * (height / 2);
    if (i === 0) {
      shape.moveTo(x, y);
    } else {
      shape.lineTo(x, y);
    }
  }
  shape.closePath();
  return shape;
}

function createRoundedRectangleShape(width, height, radius, segments = 16) {
  const shape = new THREE.Shape();
  const hw = width / 2;
  const hh = height / 2;
  const cornerRadius = Math.min(radius, hw, hh);
  shape.moveTo(-hw + cornerRadius, hh);
  shape.lineTo(hw - cornerRadius, hh);
  shape.absarc(hw - cornerRadius, hh - cornerRadius, cornerRadius, Math.PI / 2, 0, true);
  shape.lineTo(hw, -hh + cornerRadius);
  shape.absarc(hw - cornerRadius, -hh + cornerRadius, cornerRadius, 0, -Math.PI / 2, true);
  shape.lineTo(-hw + cornerRadius, -hh);
  shape.absarc(-hw + cornerRadius, -hh + cornerRadius, cornerRadius, -Math.PI / 2, -Math.PI, true);
  shape.lineTo(-hw, hh - cornerRadius);
  shape.absarc(-hw + cornerRadius, hh - cornerRadius, cornerRadius, -Math.PI, -Math.PI / 2, true);
  shape.closePath();
  return shape;
}

function createDiamondShape(width, height) {
  const shape = new THREE.Shape();
  const hw = width / 2;
  const hh = height / 2;
  shape.moveTo(0, hh);
  shape.lineTo(hw, 0);
  shape.lineTo(0, -hh);
  shape.lineTo(-hw, 0);
  shape.closePath();
  return shape;
}

function scaleShape2D(shape, scaleX, scaleY, divisions = 64) {
  if (!shape) return null;
  const pointsData = shape.extractPoints(divisions);
  const transform = (point) => new THREE.Vector2(point.x * scaleX, point.y * scaleY);
  const scaledShape = new THREE.Shape(pointsData.shape.map(transform));
  pointsData.holes?.forEach((holePoints) => {
    const hole = new THREE.Path(holePoints.map(transform));
    scaledShape.holes.push(hole);
  });
  return scaledShape;
}

function rotateShape2D(shape, angle = 0, divisions = 96) {
  if (!shape || !Number.isFinite(angle) || Math.abs(angle) < 1e-6) return shape;
  const pointsData = shape.extractPoints(divisions);
  const cosA = Math.cos(angle);
  const sinA = Math.sin(angle);
  const rotatePoint = (point) =>
    new THREE.Vector2(
      point.x * cosA - point.y * sinA,
      point.x * sinA + point.y * cosA
    );
  const rotatedShape = new THREE.Shape(pointsData.shape.map(rotatePoint));
  pointsData.holes?.forEach((holePoints) => {
    const hole = new THREE.Path(holePoints.map(rotatePoint));
    rotatedShape.holes.push(hole);
  });
  return rotatedShape;
}

function getShapeOutlinePoints(shape, divisions = 128) {
  if (!shape?.extractPoints) return [];
  const pointsData = shape.extractPoints(divisions);
  const outline = pointsData?.shape ?? [];
  // Extrusion rotates -π/2 about X. Local shape Y therefore maps to -Z.
  return outline.map((pt) => new THREE.Vector2(pt.x, -pt.y));
}

function createDirectionalRadiusSampler(points, fallbackRadius) {
  const usablePoints = Array.isArray(points) && points.length > 0 ? points : null;
  return (direction) => {
    const dir = direction instanceof THREE.Vector3
      ? new THREE.Vector2(direction.x, direction.z)
      : direction instanceof THREE.Vector2
        ? direction.clone()
        : new THREE.Vector2(direction?.x ?? 0, direction?.y ?? 0);
    if (dir.lengthSq() === 0) {
      return fallbackRadius;
    }
    dir.normalize();
    let max = -Infinity;
    usablePoints?.forEach((pt) => {
      const projection = pt.dot(dir);
      if (projection > max) {
        max = projection;
      }
    });
    if (!Number.isFinite(max) || max <= 0) {
      return fallbackRadius;
    }
    return max;
  };
}

export const TABLE_SHAPE_OPTIONS = Object.freeze([
  {
    id: 'classicOctagon',
    label: 'Oktagon Klasik',
    preview: {
      clipPath:
        'polygon(50% 0%, 80% 10%, 100% 40%, 100% 60%, 80% 90%, 50% 100%, 20% 90%, 0% 60%, 0% 40%, 20% 10%)'
    },
    thumbnail: swatchThumbnail(['#0f172a', '#1f2937', '#38bdf8']),
    createShapes: ({ radius }) => {
      const sideStretch = 1.06;
      const topShape = rotateShape2D(
        scaleShape2D(createRegularPolygonShape(8, radius), sideStretch, 1),
        Math.PI / 8
      );
      const feltShape = rotateShape2D(
        scaleShape2D(createRegularPolygonShape(8, radius * 0.8), sideStretch, 1),
        Math.PI / 8
      );
      const rimInnerShape = scaleShape2D(feltShape, 0.96, 0.96);
      return { topShape, feltShape, rimInnerShape };
    }
  },
  {
    id: 'grandOval',
    label: 'Oval Grand',
    preview: {
      borderRadius: '50% / 35%'
    },
    thumbnail: swatchThumbnail(['#0b1220', '#111827', '#f97316']),
    createShapes: ({ radius }) => {
      const octagonHalfWidth = radius * 1.06;
      const octagonHalfHeight = radius;
      const width = octagonHalfWidth * 2;
      const height = octagonHalfHeight * 2;
      const topShape = createOvalShape(width, height, 64);
      const feltShape = createOvalShape(width * 0.82, height * 0.82, 64);
      const rimInnerShape = scaleShape2D(feltShape, 0.97, 0.97);
      return { topShape, feltShape, rimInnerShape };
    }
  },
  {
    id: 'diamondEdge',
    label: 'Diamant Edge',
    preview: {
      borderRadius: '18%'
    },
    thumbnail: swatchThumbnail(['#1f2937', '#0f172a', '#a855f7']),
    createShapes: ({ radius, scaleFactor }) => {
      const factor = Number.isFinite(scaleFactor) && scaleFactor > 0 ? scaleFactor : radius / 0.9 || 1;
      const octagonHalfWidth = radius * 1.06;
      const octagonHalfHeight = radius;
      const outerWidth = octagonHalfWidth * 2;
      const outerHeight = octagonHalfHeight * 2;
      const feltWidth = outerWidth * 0.8;
      const feltHeight = outerHeight * 0.8;
      const innerWidth = feltWidth * 1.04;
      const innerHeight = feltHeight * 1.04;
      const topShape = createRoundedRectangleShape(outerWidth, outerHeight, 0.12 * factor);
      const feltShape = createRoundedRectangleShape(feltWidth, feltHeight, 0.08 * factor);
      const rimInnerShape = createRoundedRectangleShape(innerWidth, innerHeight, 0.1 * factor);
      return { topShape, feltShape, rimInnerShape, feltRadius: Math.max(feltWidth, feltHeight) * 0.5 };
    }
  },
  {
    id: 'hexagonTable',
    label: 'Hexagon Table',
    preview: {
      clipPath: 'polygon(50% 0%, 90% 25%, 90% 75%, 50% 100%, 10% 75%, 10% 25%)'
    },
    thumbnail: swatchThumbnail(['#0f172a', '#111827', '#22d3ee']),
    createShapes: ({ radius }) => {
      const sideStretch = 1.06;
      const topShape = rotateShape2D(
        scaleShape2D(createRegularPolygonShape(6, radius), sideStretch, 1),
        Math.PI / 6
      );
      const feltShape = rotateShape2D(
        scaleShape2D(createRegularPolygonShape(6, radius * 0.8), sideStretch, 1),
        Math.PI / 6
      );
      const rimInnerShape = scaleShape2D(feltShape, 0.96, 0.96);
      return { topShape, feltShape, rimInnerShape };
    }
  }
]);

function adjustHexColor(hex, amount) {
  const base = new THREE.Color(hex);
  const target = amount >= 0 ? new THREE.Color(0xffffff) : new THREE.Color(0x000000);
  base.lerp(target, Math.min(Math.abs(amount), 1));
  return `#${base.getHexString()}`;
}

export function makeRoughClothTexture(size, topHex, bottomHex, anisotropy = 8) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d');

  const gradient = ctx.createLinearGradient(0, 0, 0, size);
  gradient.addColorStop(0, topHex);
  gradient.addColorStop(1, bottomHex ?? topHex);
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, size, size);

  const highlight = adjustHexColor(topHex, 0.12);
  const shadow = adjustHexColor(bottomHex ?? topHex, -0.12);

  for (let y = 0; y < size; y += 2) {
    for (let x = 0; x < size; x += 2) {
      ctx.globalAlpha = 0.04 + Math.random() * 0.04;
      ctx.fillStyle = Math.random() > 0.5 ? highlight : shadow;
      ctx.fillRect(x, y, 1, 1);
    }
  }

  const centerGradient = ctx.createRadialGradient(size / 2, size / 2, size * 0.05, size / 2, size / 2, size * 0.6);
  centerGradient.addColorStop(0, 'rgba(255, 255, 255, 0.06)');
  centerGradient.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.globalAlpha = 1;
  ctx.fillStyle = centerGradient;
  ctx.fillRect(0, 0, size, size);

  ctx.fillStyle = 'rgba(0, 0, 0, 0.08)';
  ctx.fillRect(0, 0, size, size);

  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  const baseRepeat = 12;
  const scaledRepeat = baseRepeat * 30 * 6 * 4;
  texture.repeat.set(scaledRepeat, scaledRepeat);
  texture.anisotropy = anisotropy;
  applySRGBColorSpace(texture);
  texture.needsUpdate = true;
  return texture;
}

function resolveWoodComponents(option) {
  const fallbackPreset = WOOD_FINISH_PRESETS.find((preset) => preset.id === 'walnut') || WOOD_FINISH_PRESETS[0];
  const preset = (option?.presetId && WOOD_FINISH_PRESETS.find((p) => p.id === option.presetId)) || fallbackPreset;
  const fallbackGrain =
    WOOD_GRAIN_OPTIONS_BY_ID?.[DEFAULT_WOOD_GRAIN_ID] || WOOD_GRAIN_OPTIONS?.[0];
  const grain = (option?.grainId && WOOD_GRAIN_OPTIONS_BY_ID?.[option.grainId]) || fallbackGrain;
  return { preset, grain };
}

function applyWoodSelectionToMaterials(topMat, rimMat, option) {
  if (option?.source === 'arena-signature') {
    for (const mat of [topMat, rimMat]) {
      if (!mat) continue;
      applyWoodTextures(mat, {
        hue: 29, sat: .12, light: .76, contrast: .34,
        textureSize: 256, roughnessSize: 128, roughnessBase: .46,
        roughnessVariance: .2, repeat: mat === topMat ? { x: 1, y: 1 } : { x: 2.1, y: 1 },
        sharedKey: 'arena-signature-owned-veneer'
      });
      mat.color.set(option.color);
      mat.needsUpdate = true;
    }
    return;
  }
  for (const mat of [topMat, rimMat]) mat?.color?.set?.('#ffffff');
  const { preset, grain } = resolveWoodComponents(option);
  const sharedOptions = {
    hue: preset.hue,
    sat: preset.sat,
    light: preset.light,
    contrast: preset.contrast,
    roughnessBase: 0.16,
    roughnessVariance: 0.28
  };
  const sharedKey = `murlan-wood-${option?.id ?? preset.id}`;
  if (topMat) {
    const frameTexture = grain?.frame ?? {};
    applyWoodTextures(topMat, {
      ...sharedOptions,
      repeat: frameTexture.repeat ?? grain?.rail?.repeat ?? { x: 0.24, y: 0.38 },
      rotation: frameTexture.rotation ?? 0,
      textureSize: frameTexture.textureSize,
      mapUrl: frameTexture.mapUrl,
      roughnessMapUrl: frameTexture.roughnessMapUrl,
      normalMapUrl: frameTexture.normalMapUrl,
      sharedKey
    });
  }
  if (rimMat) {
    const railTexture = grain?.rail ?? {};
    applyWoodTextures(rimMat, {
      ...sharedOptions,
      repeat: railTexture.repeat ?? grain?.frame?.repeat ?? { x: 0.12, y: 0.62 },
      rotation: railTexture.rotation ?? 0,
      textureSize: railTexture.textureSize,
      mapUrl: railTexture.mapUrl,
      roughnessMapUrl: railTexture.roughnessMapUrl,
      normalMapUrl: railTexture.normalMapUrl,
      sharedKey
    });
  }
}

function makeBrandPlateTexture() {
  if (BRAND_PLATE_TEXTURE) return BRAND_PLATE_TEXTURE;
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  const pattern = document.createElement('canvas');
  pattern.width = 64;
  pattern.height = 64;
  const pctx = pattern.getContext('2d');
  pctx.fillStyle = '#0d1117';
  pctx.fillRect(0, 0, 64, 64);
  pctx.fillStyle = '#141a22';
  pctx.fillRect(0, 0, 32, 32);
  pctx.fillRect(32, 32, 32, 32);
  pctx.strokeStyle = 'rgba(255,255,255,0.06)';
  pctx.lineWidth = 2;
  pctx.beginPath();
  pctx.moveTo(0, 32);
  pctx.lineTo(32, 0);
  pctx.lineTo(64, 32);
  pctx.lineTo(32, 64);
  pctx.closePath();
  pctx.stroke();
  const bgPattern = ctx.createPattern(pattern, 'repeat');
  ctx.fillStyle = bgPattern || '#111827';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  const goldFill = '#e6c56a';
  const goldStroke = '#f2d783';
  const frameX = 12;
  const frameY = 12;
  const frameW = canvas.width - 24;
  const frameH = canvas.height - 24;
  const radius = 24;
  ctx.strokeStyle = goldStroke;
  ctx.lineWidth = 7;
  ctx.beginPath();
  ctx.moveTo(frameX + radius, frameY);
  ctx.lineTo(frameX + frameW - radius, frameY);
  ctx.quadraticCurveTo(frameX + frameW, frameY, frameX + frameW, frameY + radius);
  ctx.lineTo(frameX + frameW, frameY + frameH - radius);
  ctx.quadraticCurveTo(frameX + frameW, frameY + frameH, frameX + frameW - radius, frameY + frameH);
  ctx.lineTo(frameX + radius, frameY + frameH);
  ctx.quadraticCurveTo(frameX, frameY + frameH, frameX, frameY + frameH - radius);
  ctx.lineTo(frameX, frameY + radius);
  ctx.quadraticCurveTo(frameX, frameY, frameX + radius, frameY);
  ctx.closePath();
  ctx.stroke();

  const dotRadius = 8;
  const dotOffset = 34;
  [
    [frameX + dotOffset, frameY + dotOffset],
    [frameX + frameW - dotOffset, frameY + dotOffset],
    [frameX + dotOffset, frameY + frameH - dotOffset],
    [frameX + frameW - dotOffset, frameY + frameH - dotOffset]
  ].forEach(([x, y]) => {
    ctx.fillStyle = goldFill;
    ctx.beginPath();
    ctx.arc(x, y, dotRadius, 0, Math.PI * 2);
    ctx.fill();
  });

  ctx.fillStyle = goldFill;
  ctx.font = '700 96px "Inter", "Segoe UI", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('TonPlaygram', canvas.width / 2, canvas.height / 2);
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = texture.wrapT = THREE.ClampToEdgeWrapping;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.generateMipmaps = true;
  applySRGBColorSpace(texture);
  texture.needsUpdate = true;
  BRAND_PLATE_TEXTURE = texture;
  return texture;
}

export function applyTableMaterials(parts, { woodOption, clothOption, baseOption }, renderer) {
  if (!parts) return;

  if (baseOption) {
    if (parts.baseMat?.color) {
      parts.baseMat.color.set(baseOption.baseColor);
      if ('metalness' in parts.baseMat && Number.isFinite(baseOption.metalness)) {
        parts.baseMat.metalness = baseOption.metalness;
      }
      if ('roughness' in parts.baseMat && Number.isFinite(baseOption.roughness)) {
        parts.baseMat.roughness = baseOption.roughness;
      }
      parts.baseMat.needsUpdate = true;
    }
    if (parts.trimMat?.color) {
      parts.trimMat.color.set(baseOption.trimColor ?? baseOption.baseColor);
      if ('metalness' in parts.trimMat && Number.isFinite(baseOption.metalness)) {
        parts.trimMat.metalness = Math.min(1, (baseOption.metalness ?? 0.74) + 0.08);
      }
      if ('roughness' in parts.trimMat && Number.isFinite(baseOption.roughness)) {
        parts.trimMat.roughness = Math.max(0.2, (baseOption.roughness ?? 0.34) - 0.1);
      }
      if ('clearcoat' in parts.trimMat) {
        parts.trimMat.clearcoat = 0.58;
      }
      if ('clearcoatRoughness' in parts.trimMat) {
        parts.trimMat.clearcoatRoughness = 0.18;
      }
      parts.trimMat.needsUpdate = true;
    }
  }

  if (woodOption) applyWoodSelectionToMaterials(parts.topWoodMat, parts.rimWoodMat, woodOption);

  if (parts.surfaceMat && clothOption) {
    parts.velvetTexture?.dispose?.();
    const tex = makeRoughClothTexture(
      1024,
      clothOption.feltTop,
      clothOption.feltBottom,
      renderer?.capabilities?.getMaxAnisotropy?.() ?? 8
    );
    parts.surfaceMat.map = tex;
    parts.surfaceMat.color?.set?.('#ffffff');
    if (typeof clothOption.roughness === 'number') {
      parts.surfaceMat.roughness = clothOption.roughness;
    }
    if (typeof clothOption.metalness === 'number') {
      parts.surfaceMat.metalness = clothOption.metalness;
    }
    if ('emissive' in parts.surfaceMat) {
      const emissive = clothOption.emissive ?? '#000000';
      parts.surfaceMat.emissive?.set?.(emissive);
    }
    if ('emissiveIntensity' in parts.surfaceMat) {
      const intensity = Number.isFinite(clothOption.emissiveIntensity)
        ? clothOption.emissiveIntensity
        : 0.08;
      parts.surfaceMat.emissiveIntensity = intensity;
    }
    parts.surfaceMat.needsUpdate = true;
    parts.velvetTexture = tex;

    if (clothOption.sourceId) {
      void applyPolyhavenClothTexture(parts, clothOption, renderer);
    }
  }
}

export function createMurlanStyleTable({
  THREE: ThreeNamespace = THREE,
  arena,
  renderer,
  tableRadius = 2.55,
  tableHeight = 0.81,
  pedestalHeightScale = 1.14,
  pedestalStyle,
  brandPlateStyle,
  arenaSignatureId,
  floorY = 0,
  woodOption = DEFAULT_TABLE_WOOD_OPTION,
  clothOption = DEFAULT_TABLE_CLOTH_OPTION,
  baseOption = DEFAULT_TABLE_BASE_OPTION,
  includeBase = true,
  flushPlayingSurface = false,
  topThicknessScale = 1,
  textures = true,
  shapeOption = TABLE_SHAPE_OPTIONS[0],
  rotationY = 0
} = {}) {
  if (!arena) throw new Error('createMurlanStyleTable requires an arena group.');

  const scaleFactor = tableRadius / 0.9;
  const topScale = Number.isFinite(topThicknessScale) ? THREE.MathUtils.clamp(topThicknessScale, 0.25, 1) : 1;
  const woodDepth = 0.04 * scaleFactor * topScale;
  const rimDepth = 0.06 * scaleFactor * topScale;
  const clothRise = 0.07 * scaleFactor * topScale;
  const tableY = tableHeight - clothRise;

  const baseMat = includeBase
    ? new ThreeNamespace.MeshPhysicalMaterial({
        color: new ThreeNamespace.Color(baseOption.baseColor),
        metalness: baseOption.metalness ?? 0.74,
        roughness: baseOption.roughness ?? 0.34,
        clearcoat: 0.62,
        clearcoatRoughness: 0.22
      })
    : null;
  const trimMat = includeBase
    ? new ThreeNamespace.MeshPhysicalMaterial({
        color: new ThreeNamespace.Color(baseOption.trimColor ?? baseOption.baseColor),
        metalness: Math.min(1, (baseOption.metalness ?? 0.74) + 0.08),
        roughness: Math.max(0.2, (baseOption.roughness ?? 0.34) - 0.1),
        clearcoat: 0.58,
        clearcoatRoughness: 0.18
      })
    : null;
  const topWoodMat = new ThreeNamespace.MeshPhysicalMaterial({
    color: 0xffffff,
    roughness: 0.42,
    metalness: 0.32,
    clearcoat: 0.68,
    clearcoatRoughness: 0.22,
    sheen: 0.18,
    sheenRoughness: 0.48
  });
  const rimWoodMat = new ThreeNamespace.MeshPhysicalMaterial({
    color: 0xffffff,
    roughness: 0.45,
    metalness: 0.28,
    clearcoat: 0.64,
    clearcoatRoughness: 0.24,
    sheen: 0.16,
    sheenRoughness: 0.5
  });
  const surfaceMat = new ThreeNamespace.MeshStandardMaterial({
    roughness: 0.82,
    metalness: 0.04,
    color: '#ffffff',
    emissive: '#000000',
    emissiveIntensity: 0.08
  });

  const shapeData = shapeOption?.createShapes?.({
    radius: tableRadius,
    height: tableHeight,
    ThreeNamespace,
    scaleFactor
  });
  const topShape = shapeData?.topShape ?? createRegularPolygonShape(8, tableRadius);
  const feltShape = shapeData?.feltShape ?? createRegularPolygonShape(8, tableRadius * 0.8);
  const rimInnerShape = shapeData?.rimInnerShape ?? scaleShape2D(feltShape, 0.97, 0.97);
  const feltRadius = shapeData?.feltRadius ?? tableRadius * (0.72 / 0.9);
  const curveSegments = Math.max(1, Math.round((shapeOption?.curveSegments ?? 32) / 4));

  const outerOutline = getShapeOutlinePoints(topShape, curveSegments * 8);
  const innerOutline = getShapeOutlinePoints(rimInnerShape, curveSegments * 8);
  const outerRadiusSampler = createDirectionalRadiusSampler(outerOutline, tableRadius);
  const innerRadiusSampler = createDirectionalRadiusSampler(innerOutline, feltRadius);

  const tableGroup = new ThreeNamespace.Group();
  if (arenaSignatureId) tableGroup.userData.arenaSignature = arenaSignatureId;
  const topGeometry = new ThreeNamespace.ExtrudeGeometry(topShape, {
    depth: woodDepth,
    bevelEnabled: true,
    bevelThickness: woodDepth * 0.45,
    bevelSize: woodDepth * 0.45,
    bevelSegments: 2,
    curveSegments
  });
  topGeometry.rotateX(-Math.PI / 2);
  const topMesh = new ThreeNamespace.Mesh(topGeometry, topWoodMat);
  topMesh.position.y = tableY;
  topMesh.castShadow = true;
  topMesh.receiveShadow = true;
  tableGroup.add(topMesh);

  const feltGeometry = new ThreeNamespace.ShapeGeometry(feltShape, curveSegments * 4);
  feltGeometry.rotateX(-Math.PI / 2);
  const feltMesh = new ThreeNamespace.Mesh(feltGeometry, surfaceMat);
  feltMesh.position.y = tableY + clothRise;
  feltMesh.receiveShadow = true;
  tableGroup.add(feltMesh);

  const rimOuter = topShape.clone();
  const rimInner = rimInnerShape.clone();
  rimOuter.holes = [rimInner];
  const rimGeometry = new ThreeNamespace.ExtrudeGeometry(rimOuter, {
    depth: rimDepth,
    bevelEnabled: true,
    bevelThickness: rimDepth * 0.32,
    bevelSize: rimDepth * 0.32,
    bevelSegments: 2,
    curveSegments
  });
  rimGeometry.rotateX(-Math.PI / 2);
  const rimMesh = new ThreeNamespace.Mesh(rimGeometry, rimWoodMat);
  // Bias the rail at the seam only in the depth buffer. Keep the actual
  // cloth and rail coplanar for physical pieces and picking.
  if (flushPlayingSurface) {
    rimWoodMat.polygonOffset = true;
    rimWoodMat.polygonOffsetFactor = 1;
    rimWoodMat.polygonOffsetUnits = 1;
  }
  // Snake uses one level playing surface so dice and parked models can cross
  // the cloth/wood boundary without floating over the cloth or sinking in the rim.
  rimMesh.position.y = flushPlayingSurface
    ? tableHeight - rimDepth - rimDepth * 0.32
    : tableY + clothRise * 0.36;
  rimMesh.castShadow = true;
  rimMesh.receiveShadow = true;
  tableGroup.add(rimMesh);

  const rimSize = shapeOption?.id === 'grandOval' ? { width: tableRadius * 0.7, depth: tableRadius * 0.16 } : { width: tableRadius * 0.62, depth: tableRadius * 0.14 };
  const brandPlateSize = {
    // Slightly smaller footprint for a cleaner front rail read on portrait screens.
    width: rimSize.width * 0.8 * topScale,
    depth: Math.min(rimSize.depth * 0.78 * topScale, flushPlayingSurface ? (clothRise + woodDepth * 0.45) * 0.65 : Infinity),
    // Make the branding plate a bit thinner.
    thickness: 0.0054 * scaleFactor
  };
  const brandPlateGeometry = new ThreeNamespace.BoxGeometry(
    brandPlateSize.width,
    brandPlateSize.thickness,
    brandPlateSize.depth
  );
  const poolPlate = brandPlateStyle === 'pool-royal';
  const poolPlateMap = poolPlate && textures
    ? createPoolRoyalBrandPlateTexture({
      resolveTextureAnisotropy: floor => Math.max(floor, renderer?.capabilities?.getMaxAnisotropy?.() ?? 1)
    })
    : null;
  const brandPlateMaterialTop = poolPlate
    ? new ThreeNamespace.MeshPhysicalMaterial({
      color: poolPlateMap ? 0xffffff : 0xd9c489, map: poolPlateMap, metalness: 0.52,
      roughness: 0.3, clearcoat: 0.48, clearcoatRoughness: 0.2, sheen: 0.28,
      sheenRoughness: 0.5, emissive: new ThreeNamespace.Color(0x0d1018), emissiveIntensity: 0.14
    })
    : new ThreeNamespace.MeshStandardMaterial({
      map: textures ? makeBrandPlateTexture() : null, color: '#ffffff', roughness: 0.35, metalness: 0.28
    });
  const brandPlateMaterialSide = new ThreeNamespace.MeshStandardMaterial({
    color: '#0f172a',
    roughness: 0.42,
    metalness: 0.66
  });
  const brandPlate = new ThreeNamespace.Mesh(brandPlateGeometry, [
    brandPlateMaterialSide,
    brandPlateMaterialSide,
    brandPlateMaterialTop,
    brandPlateMaterialSide,
    brandPlateMaterialSide,
    brandPlateMaterialSide
  ]);
  const frontRadius = outerRadiusSampler(new ThreeNamespace.Vector2(0, 1));
  brandPlate.position.set(
    0,
    tableY + clothRise * 1.56,
    frontRadius - brandPlateSize.depth * 1.08
  );
  brandPlate.rotation.x = THREE.MathUtils.degToRad(-1.4);
  if (flushPlayingSurface) {
    brandPlate.rotation.x = Math.PI / 2;
    brandPlate.position.set(0, tableHeight - (clothRise + woodDepth * 0.45) / 2, frontRadius + woodDepth * 0.45);
  }
  if (poolPlate) {
    brandPlate.name = 'Pool Royale · TonPlaygram plaque';
    brandPlate.userData.brandPlateStyle = 'pool-royal';
  }
  brandPlate.castShadow = true;
  brandPlate.receiveShadow = true;
  tableGroup.add(brandPlate);

  if (includeBase) {
    mountArenaPedestal(ThreeNamespace, {
      group: tableGroup, shape: topShape, shapeId: shapeOption?.id, style: pedestalStyle,
      radius: tableRadius, floorY, underside: tableY - woodDepth * .28,
      pedestalHeightScale: Number.isFinite(pedestalHeightScale) ? pedestalHeightScale : 1,
      baseMat, trimMat
    });
  }
  // Retain only the builder's meshes. Some hosts reparent a live board
  // here and its geometry must survive changing the furniture.
  const owned = tableGroup.children.slice();

  const normalizedRotation = Number.isFinite(rotationY) ? rotationY : 0;
  tableGroup.position.y = 0;
  if (normalizedRotation !== 0) {
    tableGroup.rotation.y = normalizedRotation;
  }
  arena.add(tableGroup);

  const upAxis = new ThreeNamespace.Vector3(0, 1, 0);
  const inverseRotationQuat = new ThreeNamespace.Quaternion().setFromAxisAngle(upAxis, -normalizedRotation);
  const toLocalDirection = (direction) => {
    if (direction instanceof ThreeNamespace.Vector3) {
      const clone = direction.clone();
      if (clone.lengthSq() === 0) {
        return new ThreeNamespace.Vector2(0, 1);
      }
      clone.applyQuaternion(inverseRotationQuat);
      return new ThreeNamespace.Vector2(clone.x, clone.z);
    }
    if (direction instanceof ThreeNamespace.Vector2) {
      const vec3 = new ThreeNamespace.Vector3(direction.x, 0, direction.y).applyQuaternion(inverseRotationQuat);
      return new ThreeNamespace.Vector2(vec3.x, vec3.z);
    }
    const x = Number(direction?.x) || 0;
    const y = Number(direction?.y) || 0;
    if (x === 0 && y === 0) {
      return new ThreeNamespace.Vector2(0, 1);
    }
    return new ThreeNamespace.Vector2(x, y);
  };

  const tableParts = {
    baseMat,
    trimMat,
    surfaceMat,
    velvetTexture: null,
    topWoodMat,
    rimWoodMat,
    group: tableGroup,
    brandPlateMaterials: [brandPlateMaterialTop, brandPlateMaterialSide]
  };

  if (textures) applyTableMaterials(tableParts, { woodOption, clothOption, baseOption }, renderer);
  else {
    surfaceMat.color.set(clothOption.feltTop);
    if (woodOption?.source === 'arena-signature') {
      topWoodMat.color.set(woodOption.color);
      rimWoodMat.color.set(woodOption.color);
    }
  }

  let disposed = false;
  const dispose = () => {
    if (disposed) return;
    disposed = true;
    for (const mesh of owned) mesh.geometry?.dispose();
    if (tableParts.surfaceMat?.map !== tableParts.velvetTexture) tableParts.velvetTexture?.dispose?.();
    disposeMaterialWithWood(tableParts.topWoodMat);
    disposeMaterialWithWood(tableParts.rimWoodMat);
    tableParts.baseMat?.dispose?.();
    tableParts.trimMat?.dispose?.();
    tableParts.surfaceMat?.map?.dispose?.();
    tableParts.surfaceMat?.dispose?.();
    poolPlateMap?.dispose();
    tableParts.brandPlateMaterials?.forEach((material) => material?.dispose?.());
    if (tableGroup.parent) {
      tableGroup.parent.remove(tableGroup);
    }
  };

  return {
    group: tableGroup,
    surfaceY: tableY + clothRise,
    tableHeight,
    radius: tableRadius,
    feltRadius,
    dispose,
    materials: tableParts,
    shapeId: shapeOption?.id || 'classicOctagon',
    rotationY: Number.isFinite(rotationY) ? rotationY : 0,
    getOuterRadius: (direction) => {
      const local = toLocalDirection(direction);
      return outerRadiusSampler(local);
    },
    getInnerRadius: (direction) => {
      const local = toLocalDirection(direction);
      const outer = outerRadiusSampler(local);
      const inner = innerRadiusSampler(local);
      if (!Number.isFinite(inner) || inner <= 0) {
        return outer * 0.85;
      }
      if (inner >= outer) {
        return outer * 0.85;
      }
      return inner;
    }
  };
}

export const DEFAULT_MURLAN_TABLE_OPTIONS = Object.freeze({
  wood: DEFAULT_TABLE_WOOD_OPTION,
  cloth: DEFAULT_TABLE_CLOTH_OPTION,
  base: DEFAULT_TABLE_BASE_OPTION,
  shape: TABLE_SHAPE_OPTIONS[0]
});
