import * as THREE from 'three';
import { applySRGBColorSpace } from './colorSpace.js';

// Pool Royale generates up to 15 numbered + striped textures when players pick the
// Solids & Stripes skin for 8Ball. At 4096px this was exhausting mobile GPUs
// and crashing the session, so dial the texture size back to keep memory in check.
const BALL_TEXTURE_SIZE = 1024;
const BALL_TEXTURE_CACHE = new Map();
const BALL_MATERIAL_CACHE = new Map();
const MAX_BALL_CACHE_ENTRIES = 48;
const CUE_TIP_RADIUS_RATIO = 0.155;
let ballTextureAnisotropy = 8;

function touchCacheEntry(cache, key, value) {
  cache.delete(key);
  cache.set(key, value);
}

function clampBallCache(cache, maxEntries, disposeValue) {
  while (cache.size > maxEntries) {
    const oldestKey = cache.keys().next().value;
    if (oldestKey === undefined) break;
    const oldestValue = cache.get(oldestKey);
    cache.delete(oldestKey);
    disposeValue?.(oldestValue);
  }
}

function clamp01(value) {
  return Math.min(1, Math.max(0, value));
}

function toHexString(input) {
  const color = new THREE.Color(input);
  return `#${color.getHexString()}`;
}

function mixHex(a, b, t) {
  const colorA = new THREE.Color(a);
  const colorB = new THREE.Color(b);
  colorA.lerp(colorB, clamp01(t));
  return `#${colorA.getHexString()}`;
}

function lighten(hex, amount) {
  return mixHex(hex, 0xffffff, amount);
}

function darken(hex, amount) {
  return mixHex(hex, 0x000000, amount);
}

function addNoise(ctx, size, strength = 0.02, samples = 3600) {
  ctx.save();
  ctx.globalAlpha = strength;
  for (let i = 0; i < samples; i++) {
    ctx.fillStyle = Math.random() > 0.5
      ? 'rgba(255,255,255,0.9)'
      : 'rgba(0,0,0,0.9)';
    ctx.fillRect(Math.random() * size, Math.random() * size, 1, 1);
  }
  ctx.restore();
}

function drawNumberBadge(ctx, size, number) {
  const radius = size * 0.132;
  const cx = size * 0.5;
  const cy = size * 0.55;

  ctx.save();
  const badgeGrad = ctx.createRadialGradient(
    cx,
    cy - radius * 0.35,
    radius * 0.25,
    cx,
    cy,
    radius
  );
  badgeGrad.addColorStop(0, 'rgba(255,255,255,1)');
  badgeGrad.addColorStop(1, 'rgba(222,222,222,1)');
  ctx.fillStyle = badgeGrad;
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, Math.PI * 2);
  ctx.closePath();
  ctx.fill();

  ctx.lineWidth = size * 0.008;
  ctx.strokeStyle = 'rgba(0,0,0,0.16)';
  ctx.stroke();

  const fontSize = size * 0.164;
  ctx.fillStyle = '#121212';
  ctx.font = `600 ${fontSize}px "Arial"`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(number), cx, cy + size * 0.005);
  ctx.restore();
}

function drawPoolNumberBadge(ctx, size, number, u) {
  const radius = size * 0.08;
  const digits = String(number);
  const underline = number === 6 || number === 9;
  ctx.save();
  ctx.translate(size * u, size * 0.5);
  // Longitude spans twice the angle of latitude across a square map.
  ctx.scale(1, 2);
  ctx.beginPath();
  ctx.arc(0, 0, radius, 0, Math.PI * 2);
  ctx.fillStyle = '#fffef9';
  ctx.fill();
  ctx.lineWidth = size * 0.004;
  ctx.strokeStyle = '#171514';
  ctx.stroke();

  ctx.fillStyle = '#121212';
  const fontSize = size * (digits.length === 2 ? 0.126 : 0.14);
  ctx.font = `bold ${fontSize}px Arial, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(digits, 0, underline ? -size * 0.006 : 0, radius * 1.66);
  if (underline) {
    ctx.fillRect(-radius * 0.39, radius * 0.62, radius * 0.78, radius * 0.1);
  }
  ctx.restore();
}

function drawCueBallDots(ctx, size) {
  // The six tracking marks sit on opposing axes. A circular cap at a
  // sphere's pole unwraps to a strip across every longitude.
  const ry = size * Math.asin(CUE_TIP_RADIUS_RATIO) / Math.PI;
  ctx.save();
  ctx.fillStyle = '#dc2626';
  ctx.fillRect(0, 0, size, ry);
  ctx.fillRect(0, size - ry, size, ry);
  // Repeat the seam dot at both edges so its two halves meet.
  for (const u of [0, 0.25, 0.5, 0.75, 1]) {
    ctx.beginPath();
    ctx.ellipse(size * u, size / 2, ry / 2, ry, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawPoolBallTexture(ctx, size, baseColor, pattern, number, preview = false) {
  const baseHex = toHexString(baseColor);

  ctx.fillStyle = pattern === 'stripe' ? '#ffffff' : baseHex;
  ctx.fillRect(0, 0, size, size);

  if (pattern === 'stripe') {
    ctx.fillStyle = baseHex;
    const stripeHeight = size * 0.45;
    const stripeY = (size - stripeHeight) / 2;
    ctx.fillRect(0, stripeY, size, stripeHeight);
  }

  if (pattern === 'cue') {
    drawCueBallDots(ctx, size);
  }

  if (Number.isFinite(number)) {
    // The rack faces along Z. Put one inlay on each end of that axis,
    // clear of the UV seam. Flat HUD previews need a single centered face.
    for (const u of preview ? [0.5] : [0.25, 0.75]) {
      drawPoolNumberBadge(ctx, size, number, u);
    }
  }
}

function drawDefaultBallTexture(ctx, size, baseColor, pattern, number) {
  const baseHex = toHexString(baseColor);

  ctx.save();
  if (pattern === 'stripe') {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, size, size);
    const stripeHeight = size * 0.46;
    const stripeY = (size - stripeHeight) / 2;
    const stripeGrad = ctx.createLinearGradient(0, stripeY, 0, stripeY + stripeHeight);
    stripeGrad.addColorStop(0, lighten(baseHex, 0.28));
    stripeGrad.addColorStop(0.5, lighten(baseHex, 0.1));
    stripeGrad.addColorStop(1, darken(baseHex, 0.06));
    ctx.fillStyle = stripeGrad;
    ctx.fillRect(0, stripeY, size, stripeHeight);

    ctx.lineWidth = size * 0.015;
    ctx.strokeStyle = 'rgba(0,0,0,0.12)';
    ctx.beginPath();
    ctx.moveTo(0, stripeY);
    ctx.lineTo(size, stripeY);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, stripeY + stripeHeight);
    ctx.lineTo(size, stripeY + stripeHeight);
    ctx.stroke();
  } else {
    const radial = ctx.createRadialGradient(
      size * 0.3,
      size * 0.3,
      size * 0.1,
      size * 0.5,
      size * 0.55,
      size * 0.5
    );
    radial.addColorStop(0, lighten(baseHex, 0.34));
    radial.addColorStop(0.45, lighten(baseHex, 0.12));
    radial.addColorStop(1, darken(baseHex, 0.08));
    ctx.fillStyle = radial;
    ctx.fillRect(0, 0, size, size);
  }
  ctx.restore();

  ctx.save();
  const diagonalShade = ctx.createLinearGradient(0, 0, size, size);
  diagonalShade.addColorStop(0, 'rgba(255,255,255,0.86)');
  diagonalShade.addColorStop(0.55, 'rgba(255,255,255,0.42)');
  diagonalShade.addColorStop(1, 'rgba(0,0,0,0.16)');
  ctx.globalCompositeOperation = 'multiply';
  ctx.fillStyle = diagonalShade;
  ctx.fillRect(0, 0, size, size);
  ctx.restore();

  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  const highlight = ctx.createRadialGradient(
    size * 0.3,
    size * 0.26,
    size * 0.035,
    size * 0.3,
    size * 0.26,
    size * 0.32
  );
  highlight.addColorStop(0, 'rgba(255,255,255,1)');
  highlight.addColorStop(0.45, 'rgba(255,255,255,0.26)');
  highlight.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = highlight;
  ctx.fillRect(0, 0, size, size);
  ctx.restore();

  ctx.save();
  ctx.globalCompositeOperation = 'multiply';
  const lowerShadow = ctx.createRadialGradient(
    size * 0.55,
    size * 0.72,
    size * 0.1,
    size * 0.55,
    size * 0.72,
    size * 0.45
  );
  lowerShadow.addColorStop(0, 'rgba(0,0,0,0)');
  lowerShadow.addColorStop(1, 'rgba(0,0,0,0.22)');
  ctx.fillStyle = lowerShadow;
  ctx.fillRect(0, 0, size, size);
  ctx.restore();

    addNoise(ctx, size, 0.02, 3600);

  if (Number.isFinite(number)) {
    drawNumberBadge(ctx, size, number);
  }
}

function createBallTexture({ baseColor, pattern, number, variantKey }) {
  const key = `${variantKey}|${pattern}|${number ?? 'none'}|${new THREE.Color(baseColor).getHexString()}`;
  if (BALL_TEXTURE_CACHE.has(key)) {
    const cachedTexture = BALL_TEXTURE_CACHE.get(key);
    touchCacheEntry(BALL_TEXTURE_CACHE, key, cachedTexture);
    return cachedTexture;
  }

  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = BALL_TEXTURE_SIZE;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const size = BALL_TEXTURE_SIZE;
  if (variantKey === 'pool') {
    drawPoolBallTexture(ctx, size, baseColor, pattern, number);
  } else {
    drawDefaultBallTexture(ctx, size, baseColor, pattern, number);
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.anisotropy = ballTextureAnisotropy;
  texture.minFilter = THREE.LinearMipMapLinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.generateMipmaps = true;
  applySRGBColorSpace(texture);
  texture.needsUpdate = true;

  BALL_TEXTURE_CACHE.set(key, texture);
  clampBallCache(BALL_TEXTURE_CACHE, MAX_BALL_CACHE_ENTRIES, (cachedTexture) => {
    cachedTexture?.dispose?.();
  });
  return texture;
}

export function setBallMaterialAnisotropy(maxAnisotropy = 8) {
  if (!Number.isFinite(maxAnisotropy) || maxAnisotropy <= 0) return;
  ballTextureAnisotropy = Math.max(1, Math.min(16, Math.floor(maxAnisotropy)));
}

export function createBallPreviewDataUrl({
  color,
  pattern = 'solid',
  number = null,
  variantKey = 'pool',
  size = 256
} = {}) {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const baseColor = color ?? 0xffffff;
  if (variantKey === 'pool') {
    drawPoolBallTexture(ctx, size, baseColor, pattern, number, true);
  } else {
    drawDefaultBallTexture(ctx, size, baseColor, pattern, number);
  }
  return canvas.toDataURL('image/png');
}

export function getBallMaterial({
  color,
  pattern = 'solid',
  number = null,
  variantKey = 'pool'
} = {}) {
  const baseColor = color ?? 0xffffff;
  const cacheKey = `${variantKey}|${pattern}|${number ?? 'none'}|${new THREE.Color(baseColor).getHexString()}`;
  if (BALL_MATERIAL_CACHE.has(cacheKey)) {
    const cachedMaterial = BALL_MATERIAL_CACHE.get(cacheKey);
    touchCacheEntry(BALL_MATERIAL_CACHE, cacheKey, cachedMaterial);
    return cachedMaterial;
  }

  // Plain snooker colours and unnumbered UK balls have no printed
  // features. Use their pigment directly instead of uploading a 1K fill.
  const plain = variantKey === 'pool' && pattern === 'solid' && !Number.isFinite(number);
  const map = plain ? null : createBallTexture({ baseColor, pattern, number, variantKey });

  // Polished phenolic resin is a dielectric. Keep overhead reflections
  // neutral, with a narrow coat highlight over a broader gloss response.
  const material = new THREE.MeshPhysicalMaterial({
    color: map ? 0xffffff : baseColor,
    map,
    metalness: 0,
    ior: 1.54,
    roughness: 0.23,
    clearcoat: 0.52,
    clearcoatRoughness: 0.13,
    envMapIntensity: 1.05
  });
  if (variantKey === 'pool' && map && Number.isFinite(number)) {
    // The two engraved badges have identical UV radii. Broaden the
    // overhead highlight only on these inlays, leaving the resin glossy.
    material.onBeforeCompile = shader => {
      shader.fragmentShader = shader.fragmentShader.replace('#include <lights_physical_fragment>', `
        #include <lights_physical_fragment>
        vec2 badgeUV = vec2(abs(vMapUv.x - 0.5) - 0.25, (vMapUv.y - 0.5) * 0.5);
        float inlay = 1.0 - smoothstep(0.073, 0.082, length(badgeUV));
        material.roughness = mix(material.roughness, 0.43, inlay);
        #ifdef USE_CLEARCOAT
          material.clearcoatRoughness = mix(material.clearcoatRoughness, 0.36, inlay);
          material.clearcoat *= 1.0 - 0.65 * inlay;
        #endif
      `);
    };
  }
  material.needsUpdate = true;
  BALL_MATERIAL_CACHE.set(cacheKey, material);
  clampBallCache(BALL_MATERIAL_CACHE, MAX_BALL_CACHE_ENTRIES, (cachedMaterial) => {
    cachedMaterial?.dispose?.();
  });
  return material;
}

export function clearBallMaterialCache() {
  BALL_MATERIAL_CACHE.forEach((material) => {
    material?.dispose?.();
  });
  BALL_TEXTURE_CACHE.forEach((texture) => {
    texture?.dispose?.();
  });
  BALL_MATERIAL_CACHE.clear();
  BALL_TEXTURE_CACHE.clear();
}
