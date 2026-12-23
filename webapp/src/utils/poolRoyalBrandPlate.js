import * as THREE from 'three';
import { applySRGBColorSpace } from './colorSpace.js';

// Mirrors the original Pool Royale rail artwork without changing that game. Keep both in sync.
let CARBON_FIBER_TILE_CANVAS = null;
function createCarbonFiberPatternCanvas(size = 128) {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  ctx.fillStyle = '#07090f';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = '#0c111a';
  ctx.fillRect(0, 0, canvas.width / 2, canvas.height / 2);
  ctx.fillRect(
    canvas.width / 2,
    canvas.height / 2,
    canvas.width / 2,
    canvas.height / 2
  );
  ctx.fillStyle = '#131926';
  ctx.beginPath();
  ctx.moveTo(canvas.width / 2, 0);
  ctx.lineTo(canvas.width, 0);
  ctx.lineTo(0, canvas.height);
  ctx.lineTo(0, canvas.height / 2);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(canvas.width, canvas.height / 2);
  ctx.lineTo(canvas.width, canvas.height);
  ctx.lineTo(canvas.width / 2, canvas.height);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.04)';
  ctx.lineWidth = 1;
  for (let i = -canvas.width; i <= canvas.width; i += canvas.width / 4) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i + canvas.width, canvas.height);
    ctx.stroke();
  }
  return canvas;
}

export function getCarbonFiberPatternCanvas() {
  if (!CARBON_FIBER_TILE_CANVAS) {
    CARBON_FIBER_TILE_CANVAS = createCarbonFiberPatternCanvas(128);
  }
  return CARBON_FIBER_TILE_CANVAS;
}

export const createCarbonLabelTexture = ({
    width = 2048,
    height = 512,
    lines = [],
    borderWidth = 22,
    padding = 64,
    studScale = 0.18,
    resolveTextureAnisotropy = value => value
  } = {}) => {
    if (typeof document === 'undefined') return null;
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(64, Math.floor(width));
    canvas.height = Math.max(64, Math.floor(height));
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    const carbonFiberPatternCanvas = getCarbonFiberPatternCanvas();
    const pattern = carbonFiberPatternCanvas
      ? ctx.createPattern(carbonFiberPatternCanvas, 'repeat')
      : null;
    ctx.fillStyle = pattern || '#0c1018';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    if (pattern) {
      ctx.fillStyle = pattern;
      ctx.fillRect(0, 0, canvas.width, canvas.height);
    }
    const gloss = ctx.createLinearGradient(0, 0, 0, canvas.height);
    gloss.addColorStop(0, 'rgba(255,255,255,0.12)');
    gloss.addColorStop(0.45, 'rgba(255,255,255,0.05)');
    gloss.addColorStop(1, 'rgba(0,0,0,0.36)');
    ctx.fillStyle = gloss;
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    const borderGrad = ctx.createLinearGradient(0, 0, 0, canvas.height);
    borderGrad.addColorStop(0, '#f7e5c0');
    borderGrad.addColorStop(0.45, '#d9b45c');
    borderGrad.addColorStop(1, '#f0deb0');
    ctx.lineWidth = borderWidth;
    ctx.strokeStyle = borderGrad;
    const inset = borderWidth / 2 + 6;
    ctx.strokeRect(inset, inset, canvas.width - inset * 2, canvas.height - inset * 2);

    const studRadius =
      Math.min(canvas.width, canvas.height) * Math.max(0, studScale) * 0.08;
    if (studRadius > 0) {
      const studGradient = (x, y) => {
        const g = ctx.createRadialGradient(
          x - studRadius * 0.32,
          y - studRadius * 0.34,
          studRadius * 0.14,
          x,
          y,
          studRadius * 1.12
        );
        g.addColorStop(0, '#fff9e6');
        g.addColorStop(0.3, '#f6e1ac');
        g.addColorStop(0.58, '#d5a634');
        g.addColorStop(1, '#6f5016');
        return g;
      };
      const studHighlight = (x, y) => {
        const h = ctx.createRadialGradient(
          x - studRadius * 0.18,
          y - studRadius * 0.3,
          0,
          x - studRadius * 0.18,
          y - studRadius * 0.3,
          studRadius * 0.55
        );
        h.addColorStop(0, 'rgba(255,255,255,0.95)');
        h.addColorStop(1, 'rgba(255,255,255,0)');
        return h;
      };
      const studRim = (x, y) => {
        const rim = ctx.createRadialGradient(
          x,
          y,
          studRadius * 0.6,
          x,
          y,
          studRadius * 1.08
        );
        rim.addColorStop(0, 'rgba(64,42,8,0.35)');
        rim.addColorStop(1, 'rgba(28,18,4,0.9)');
        return rim;
      };
      const studPadding = Math.max(padding * 0.5, studRadius * 2.4);
      const studs = [
        [studPadding, studPadding],
        [canvas.width - studPadding, studPadding],
        [canvas.width - studPadding, canvas.height - studPadding],
        [studPadding, canvas.height - studPadding]
      ];
      studs.forEach(([x, y]) => {
        ctx.save();
        ctx.shadowColor = 'rgba(0,0,0,0.35)';
        ctx.shadowBlur = studRadius * 0.6;
        ctx.shadowOffsetY = studRadius * 0.14;
        ctx.fillStyle = studGradient(x, y);
        ctx.beginPath();
        ctx.arc(x, y, studRadius, 0, Math.PI * 2);
        ctx.fill();
        ctx.shadowBlur = 0;
        ctx.fillStyle = studHighlight(x, y);
        ctx.beginPath();
        ctx.arc(x, y, studRadius * 0.62, 0, Math.PI * 2);
        ctx.fill();
        ctx.lineWidth = Math.max(2, studRadius * 0.22);
        ctx.strokeStyle = studRim(x, y);
        ctx.stroke();
        ctx.restore();
      });
    }

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const usableWidth = canvas.width - padding * 2;
    const measured = lines.map((line) => {
      const baseSize = Math.max(12, (line.size ?? 0.3) * canvas.height);
      let fontSize = baseSize;
      const weight = line.weight ?? '700';
      ctx.font = `${weight} ${fontSize}px "Inter", Arial`;
      const text = line.text ?? '';
      const textWidth = ctx.measureText(text).width;
      if (textWidth > usableWidth) {
        fontSize = (usableWidth / Math.max(textWidth, 1e-3)) * fontSize;
      }
      return { text, size: fontSize, weight };
    });
    const lineGap = canvas.height * 0.08;
    const totalHeight = measured.reduce(
      (sum, line, index) => sum + line.size + (index > 0 ? lineGap : 0),
      0
    );
    const startY = (canvas.height - totalHeight) / 2;
    const textGradient = ctx.createLinearGradient(0, 0, 0, canvas.height);
    textGradient.addColorStop(0, '#fff3d0');
    textGradient.addColorStop(0.45, '#d3b15a');
    textGradient.addColorStop(1, '#f7e5ba');
    let cursorY = startY;
    measured.forEach((line) => {
      const y = cursorY + line.size / 2;
      ctx.font = `${line.weight} ${line.size}px "Inter", Arial`;
      ctx.fillStyle = textGradient;
      ctx.shadowColor = 'rgba(0,0,0,0.35)';
      ctx.shadowBlur = 18;
      ctx.fillText(line.text, canvas.width / 2, y);
      ctx.shadowBlur = 0;
      cursorY += line.size + lineGap;
    });

    const texture = new THREE.CanvasTexture(canvas);
    applySRGBColorSpace(texture);
    texture.generateMipmaps = true;
    texture.minFilter = THREE.LinearMipmapLinearFilter;
    texture.magFilter = THREE.LinearFilter;
    texture.anisotropy = resolveTextureAnisotropy(texture.anisotropy ?? 1);
    texture.wrapS = THREE.ClampToEdgeWrapping;
    texture.wrapT = THREE.ClampToEdgeWrapping;
    texture.needsUpdate = true;
    return texture;
  };

export function createPoolRoyalBrandPlateTexture({borderWidth = 20, resolveTextureAnisotropy} = {}) {
  return createCarbonLabelTexture({
    width: 2048,
    height: 512,
    lines: [{ text: 'TonPlaygram', size: 0.34, weight: '800' }],
    borderWidth,
    padding: 140,
    studScale: 0.28,
    resolveTextureAnisotropy
  });
}
