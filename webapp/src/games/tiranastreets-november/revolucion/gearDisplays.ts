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

  const projected = new THREE.Vector3();
  return (march: March, time: number, reduced: boolean, hidden: boolean, tall: boolean, first: boolean,
    lens: THREE.PerspectiveCamera) => {
    const camera = march.session?.camera;
    const yaw = camera?.yaw ?? 0;
    const sin = Math.sin(yaw), cos = Math.cos(yaw);
    const focus = camera?.kind === 'spectator' && camera.detached ? camera : march.player;
    const show = !hidden && march.gearPickups.length > 0;
    const names = !first && !march.duel.player.selected && !march.art && !neonActive(march.neon) &&
      (!camera || camera.kind === 'follow' || camera.kind === 'orbit');
    for (let i = 0; i < displays.length; i++) {
      const { root, pad, float, label, labelSize } = displays[i];
      const item = i === gear.length ? march.cheer : march.gearPickups[i];
      // Story faces down the route. A free camera can look back at items
      // the player has already passed.
      root.visible = show && !!item && !item.taken && distance(item, focus) < 30 &&
        (!!camera || !!march.duel.player.selected || item.z < march.player.z + 2);
      if (!root.visible) continue;
      const pulse = reduced ? 0 : Math.sin(time * 2.8 + i);
      root.position.set(item.x, .055, item.z);
      const spin = reduced ? 0 : Math.sin(time * 1.65 + i) * .49;
      float.rotation.set(-.06, .23 + spin - yaw, .05 * pulse);
      float.position.y = 1.01 + .09 * pulse;
      const id = gear[i]?.id;
      pad.visible = march.session?.mode !== 'free' || (id !== 'helmet' && id !== 'motorbike' && item !== march.cheer);
      pad.scale.setScalar(1 + .075 * pulse);
      // Keep the models in the world. At eye and shoulder
      // height nearby nameplates otherwise fill the portrait view.
      const x = item.x - march.player.x, z = item.z - march.player.z;
      const depth = x*sin - z*cos;
      label.visible = names && depth > -.4 && x*x+z*z < 144;
      if (!label.visible) continue;
      // Leave room for both starting pickups on narrow portrait screens.
      label.scale.copy(labelSize);
      if (tall && labelSize.x > 2.35) label.scale.multiplyScalar(2.35 / labelSize.x);
      if (camera) label.scale.multiplyScalar(.85 / Math.max(1,camera.zoom * .8));
      let shift = tall ? THREE.MathUtils.clamp(-(x*cos + z*sin) * .27, -.75, .75) : 0;
      if (camera) {
        // Project the anchor using the actual boom height and zoom. Never
        // pull an off-screen label inward unless its pickup is still visible.
        projected.set(item.x,root.position.y + 2.04,item.z)
          .applyMatrix4(scene.matrixWorld).applyMatrix4(lens.matrixWorldInverse);
        const half = -projected.z / lens.projectionMatrix.elements[0];
        const edge = half * .94 - label.scale.x * .5;
        if (edge < 0 || Math.abs(projected.x) > half + .12) {
          label.visible = false;
          continue;
        }
        shift = THREE.MathUtils.clamp(projected.x,-edge,edge) - projected.x;
      }
      label.position.x = shift * cos;
      label.position.z = shift * sin;
      label.position.y = 2.04 + .055 * pulse;
    }
  };
}
