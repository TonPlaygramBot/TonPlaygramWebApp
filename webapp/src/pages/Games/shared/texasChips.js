import * as THREE from 'three';
import { applySRGBColorSpace } from '../../../utils/colorSpace.js';

function createGeometry(radius, height) {
  // Cut into the rim, leaving both the grip diameter and stacking height intact.
  const bevel = height * .14;
  const geometry = new THREE.CylinderGeometry(radius - bevel, radius - bevel, height, 64, 3);
  const { position, normal, uv } = geometry.attributes;
  for (let i = 0; i < position.count; i++) {
    const y = position.getY(i);
    const sign = Math.sign(y);
    const cap = normal.getY(i) !== 0;
    const outer = !cap && Math.abs(y) < height * .4;
    if (outer) {
      position.setXYZ(i, normal.getX(i) * radius, sign * (height / 2 - bevel), normal.getZ(i) * radius);
    } else if (!cap) {
      normal.setXYZ(i, normal.getX(i) * .6, sign * .8, normal.getZ(i) * .6);
    }

    // Project the same eight inlays across faces, bevels and wall. Sample
    // a narrow annulus down the wall so its UV triangles retain area.
    const scale = (outer ? .46 + .03 * sign : .47) / radius;
    uv.setXY(i, .5 + position.getX(i) * scale, .5 - position.getZ(i) * scale * (cap ? sign : 1));
  }
  geometry.clearGroups();
  geometry.addGroup(0, geometry.index.count, 0);
  return geometry;
}

function createMaterial({ color, value }, renderer) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 512;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = color;
  ctx.fillRect(0, 0, 512, 512);
  const ivory = '#f8f3de';
  function ring(radius, width, ink, start = 0, end = Math.PI * 2) {
    ctx.beginPath();
    ctx.arc(256, 256, radius, start, end);
    ctx.lineWidth = width;
    ctx.strokeStyle = ink;
    ctx.stroke();
  }
  for (let i = 0; i < 8; i++) {
    const angle = i * Math.PI / 4;
    ring(225, 82, ivory, angle - .12, angle + .12);
    ring(202, 34, 'rgba(0,0,0,.32)', angle + .35, angle + .435);
  }
  ring(169, 9, ivory);
  ring(156, 5, 'rgba(0,0,0,.36)');
  const center = ctx.createRadialGradient(256, 256, 0, 256, 256, 155);
  center.addColorStop(0, 'rgba(0,0,0,.36)');
  center.addColorStop(1, 'rgba(0,0,0,.62)');
  ctx.fillStyle = center;
  ctx.beginPath();
  ctx.arc(256, 256, 155, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = ivory;
  ctx.font = 'bold 158px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(value, 256, 264, 257);

  const map = new THREE.CanvasTexture(canvas);
  applySRGBColorSpace(map);
  map.anisotropy = renderer?.capabilities?.getMaxAnisotropy?.() ?? 4;
  return new THREE.MeshStandardMaterial({ map, roughness: .58 });
}

export const texasChipStyle = { createGeometry, createMaterial };
