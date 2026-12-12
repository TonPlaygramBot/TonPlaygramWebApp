import * as THREE from 'three';
import { gear, type GearId } from './gear.mjs';
import { distance, type begin } from './campaign.mjs';
import { cheerItem } from './cheer.mjs';
import { neonActive } from './neon.mjs';
import { createCheerBat } from './cheerBat';

type March = ReturnType<typeof begin>;

function nameplate(name: string, color: string) {
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d')!;
  const font = 'bold 41px system-ui, sans-serif';
  ctx.font = font;
  canvas.width = Math.ceil(ctx.measureText(name).width) + 111;
  canvas.height = 82;
  ctx.font = font;
  ctx.fillStyle = '#171320ef';
  ctx.beginPath();
  ctx.roundRect(0, 0, canvas.width, canvas.height, 21);
  ctx.fill();
  ctx.fillStyle = color;
  ctx.fillRect(20, 36, 36, 10);
  ctx.fillRect(33, 23, 10, 36);
  ctx.fillStyle = 'white';
  ctx.fillText(name, 72, 55);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  const label = new THREE.Sprite(new THREE.SpriteMaterial({map, depthWrite: false, toneMapped: false}));
  label.scale.set(canvas.width / canvas.height, 1, 1).multiplyScalar(.62);
  return label;
}

function markerTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  const fill = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
  fill.addColorStop(0, '#0f1025db');
  fill.addColorStop(.5, '#251d3bba');
  fill.addColorStop(.65, '#ffffff6b');
  fill.addColorStop(.69, '#ffffff');
  fill.addColorStop(.75, '#ffffff');
  fill.addColorStop(.76, '#ffffff54');
  fill.addColorStop(1, '#ffffff00');
  ctx.fillStyle = fill;
  ctx.fillRect(0, 0, 128, 128);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  return map;
}

// Turi owns the shared mesh resources. Only the pads and labels belong to the street.
export function createGearDisplays(scene: THREE.Group, models: Record<GearId, THREE.Group>) {
  const map = markerTexture();
  const plane = new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2);
  function display(item: THREE.Group, { color, name }: typeof cheerItem) {
    const root = new THREE.Group();
    const bounds = new THREE.Box3().setFromObject(item);
    const size = bounds.getSize(new THREE.Vector3());
    const scale = 1.14 / Math.max(size.x, size.y, size.z);
    item.scale.multiplyScalar(scale);
    item.position.sub(bounds.getCenter(new THREE.Vector3()).multiplyScalar(scale));
    const float = new THREE.Group();
    float.add(item);
    const label = nameplate(name, color);
    const pad = new THREE.Mesh(plane, new THREE.MeshBasicMaterial({
      color, map, transparent: true, depthWrite: false, toneMapped: false,
      polygonOffset: true, polygonOffsetFactor: -3
    }));
    root.add(pad, float, label);
    scene.add(root);
    return { root, pad, float, label, labelSize: label.scale.clone() };
  }
  const displays = gear.map(item => display(models[item.id], item));
  const bat = createCheerBat();
  bat.rotation.z = -.48;
  displays.push(display(bat, cheerItem));

  return (march: March, time: number, reduced: boolean, hidden: boolean, tall: boolean) => {
    for (let i = 0; i < displays.length; i++) {
      const item = march.gearPickups[i] ?? march.cheer;
      const { root, pad, float, label, labelSize } = displays[i];
      const gap = distance(item, march.player);
      root.visible = !hidden && !item.taken && gap < 30 && item.z < march.player.z + 2;
      if (!root.visible) continue;
      const pulse = reduced ? 0 : Math.sin(time * 2.8 + i);
      root.position.set(item.x, .055, item.z);
      const spin = reduced ? 0 : Math.sin(time * 1.65 + i) * .49;
      float.rotation.set(-.06, .23 + spin, .05 * pulse);
      float.position.y = 1.01 + .09 * pulse;
      pad.scale.setScalar(1 + .075 * pulse);
      // Keep models and pickup rings in the world. At eye and shoulder
      // height nearby nameplates otherwise fill the portrait view.
      label.visible = !march.duel.player.selected && march.art?.kind !== 'fireworks' && !neonActive(march.neon) && gap < 12 && item.z < march.player.z + .4;
      // Leave room for both starting pickups on narrow portrait screens.
      label.scale.copy(labelSize);
      if (tall && labelSize.x > 2.35) label.scale.multiplyScalar(2.35 / labelSize.x);
      label.position.x = tall ? THREE.MathUtils.clamp((march.player.x - item.x) * .27, -.75, .75) : 0;
      label.position.y = 2.04 + .055 * pulse;
    }
  };
}
