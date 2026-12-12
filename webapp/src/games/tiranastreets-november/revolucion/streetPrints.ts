import * as THREE from 'three';
import { createGlassArt } from './glassArt';
import { createStoneArt, createPlinth, plinthHeight, type PlinthSurface } from './stoneArt';
import { printImage } from './artActions.mjs';

export type StreetPrint = 'stone' | 'flame';

// The card is the only moving paper prop. The sculpture and collectible share
// geometry and materials, and the scene owns all GPU resources.
export function createExhibits() {
  const stone = new THREE.Group();
  const plastic = createPlinth('plastic'), metal = createPlinth('metal');
  stone.add(plastic, metal);
  const flame = createGlassArt();
  const mineral = new THREE.Group();
  mineral.position.y = plinthHeight;
  stone.add(mineral);
  const ready = createStoneArt().then(model => { mineral.add(model); });
  const mount = new THREE.Group();
  flame.scale.multiplyScalar(2.75);
  mount.add(stone, flame);

  // Keep the small mineral legible at a distance with a full-size chalk halo.
  // Called after ready, when the stone's surface scan is available.
  function collectible(kind: StreetPrint) {
    const group = new THREE.Group();
    if (kind === 'stone') {
      const base = plastic.clone();
      base.visible = true;
      const halo = new THREE.Mesh(new THREE.PlaneGeometry(1.24, 1.24).rotateX(-Math.PI / 2),
        new THREE.MeshBasicMaterial({ map: exhibitionMark('stone'), transparent: true,
          toneMapped: false, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3 }));
      group.add(base, mineral.clone(), halo);
      return group;
    }
    const object = flame.clone();
    object.visible = true;
    object.position.y = .10;
    const base = new THREE.Mesh(new THREE.CylinderGeometry(.46, .49, .08, 48),
      new THREE.MeshStandardMaterial({ color: 0x202533, roughness: .64 }));
    base.position.y = .06;
    const trim = new THREE.Mesh(new THREE.TorusGeometry(.455, .017, 6, 48).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: 0xffb970, toneMapped: false }));
    trim.position.y = .1;
    group.add(object, base, trim);
    return group;
  }

  function reveal(kind: StreetPrint, position: THREE.Vector3, scale: number, surface: PlinthSurface = 'metal') {
    mount.visible = scale > 0;
    mount.position.copy(position);
    mount.scale.setScalar(scale);
    stone.visible = kind === 'stone';
    plastic.visible = surface === 'plastic';
    metal.visible = surface === 'metal';
    flame.visible = kind === 'flame';
  }
  return { mount, ready, collectible, reveal };
}

// Use the same cutouts for the cards and the two touch buttons. If the image
// is unavailable the original screen-printed emblem remains on the card.
export async function illustrateCard(kind: StreetPrint, map: THREE.CanvasTexture) {
  const image = new Image();
  image.src = printImage[kind];
  try { await image.decode(); } catch { return; }
  const c = (map.image as HTMLCanvasElement).getContext('2d')!;
  c.fillStyle = kind === 'stone' ? '#234053' : '#50251b';
  c.fillRect(30, 12, 196, 232);
  c.fillStyle = '#fdf3d5';
  c.fillRect(36, 18, 184, 187);
  c.drawImage(image, 38, 21, 180, 180);
  c.font = '900 19px sans-serif';
  c.textAlign = 'center';
  c.fillText(kind === 'stone' ? 'GURI  ·  27' : 'FLAKA  ·  27', 128, 232);
  map.needsUpdate = true;
}

// A thin chalk edge and a soft contact shadow keep the pavement visible.
export function exhibitionMark(kind: StreetPrint) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 256;
  const c = canvas.getContext('2d')!;
  c.translate(128, 128);
  c.save();
  c.scale(kind === 'stone' ? 1 : .52, kind === 'stone' ? .68 : .52);
  const shade = c.createRadialGradient(2, 2, 9, 6, 4, 88);
  shade.addColorStop(0, '#100f19ce');
  shade.addColorStop(.48, '#100f1980');
  shade.addColorStop(1, '#100f1900');
  c.fillStyle = shade;
  c.fillRect(-100, -100, 200, 200);
  c.restore();
  c.lineWidth = kind === 'stone' ? 7 : 2.2;
  c.strokeStyle = kind === 'stone' ? '#56e6ff' : '#ffd287dc';
  for (let i = 0; i < 4; i++) {
    c.beginPath();
    const start = i * Math.PI / 2;
    c.arc(0, 0, 106, start + .07, start + 1.5);
    c.stroke();
  }
  c.fillStyle = '#fff7dbdd';
  for (let i = 0; i < 36; i++) {
    c.fillRect(-1, -101, 2, i % 9 ? 2 : 8);
    c.rotate(Math.PI / 18);
  }
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  return map;
}
