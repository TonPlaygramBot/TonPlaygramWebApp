import * as THREE from 'three';
import type { loadCrowd } from './cast';
import { civicPanel, civicStops, type startCivic } from './civicMission.mjs';
import { createCivicVenues } from './civicVenues';
import { createConvoys } from './convoys';

type Civic = ReturnType<typeof startCivic>;

// Continue the boulevard's pedestrian paving across the whole festival.
// Keep it below the contact shadows and above the normal traffic markings.
function walkway() {
  const material = new THREE.MeshLambertMaterial({ color: 0x918985 });
  const map = new THREE.TextureLoader().load('/assets/tirana-streets/environment/concrete_pavement-diff.jpg', () => {
    material.color.setHex(0xc6c1bd);
    material.map = map;
    material.needsUpdate = true;
  });
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(2, 18);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  const path = new THREE.Mesh(new THREE.PlaneGeometry(9.85, 89).rotateX(-Math.PI / 2), material);
  path.position.set(-.55, .012, -34);
  return path;
}

// Print directly onto the festival pavement. One canvas per stop, repainted
// only when Turi adds a layer or starts a new attempt.
function panel(index: number) {
  const { x, z } = civicPanel(index);
  const last = index === civicStops.length - 1;
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 384;
  const c = canvas.getContext('2d')!;
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(3.6, 2.7).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ map, toneMapped: false, transparent: true, depthWrite: false,
      polygonOffset: true, polygonOffsetFactor: -3 }));
  mesh.position.set(last ? civicStops[index].x : x, .069, z);
  mesh.renderOrder = -1;
  let previous: string | undefined;
  function update(civic: Civic) {
    const color = civic.colors[index];
    const finished = last && !!civic.elapsedAtFinish;
    const key = (color || '') + (finished ? '+' : '');
    if (previous === key) return;
    previous = key;
    c.clearRect(0, 0, 512, 384);
    c.setLineDash([]);
    const paper = '#fff3c9', ink = '#231e32';
    const accent = color === 'egg' ? '#ffbc3d' : color === 'tomato' ? '#ff435b' : paper;
    c.fillStyle = ink;
    c.fillRect(5, 5, 502, 374);
    c.lineWidth = 7;
    c.strokeStyle = color ? accent : '#d6954a';
    c.strokeRect(14, 14, 484, 356);
    c.textAlign = 'center';
    c.fillStyle = paper;
    c.font = '900 54px sans-serif';
    c.fillText(civicStops[index].motto, 256, 91, 446);
    c.font = '800 26px sans-serif';
    c.fillText('ZËRI I RRUGËS   /   0' + (index + 1), 256, 340);
    c.setLineDash([9, 6]);
    c.lineWidth = 3;
    for (const dx of last ? [-80, 80] : [0]) {
      const stamped = dx > 0 ? finished : !!color;
      c.save();
      c.translate(256 + dx, 192);
      if (stamped) {
        c.fillStyle = dx > 0 ? paper : accent;
        c.beginPath();
        for (let i = 0; i < 80; i++) {
          const a = i * Math.PI / 40;
          const r = 77 + 9 * Math.sin(7*a) + 11 * Math.pow(Math.cos(13*a), 8);
          c.lineTo(Math.cos(a) * r, Math.sin(a) * r);
        }
        c.closePath();
        c.fill();
        c.fillStyle = ink;
        c.font = '900 66px sans-serif';
        c.fillText('27', 0, 23);
      } else {
        c.beginPath();
        c.arc(0, 0, 71, 0, Math.PI * 2);
        c.stroke();
      }
      c.restore();
    }
    map.needsUpdate = true;
  }
  return { mesh, update };
}

export function createCivicScene(crowd: Awaited<ReturnType<typeof loadCrowd>>) {
  const group = new THREE.Group();
  const cars = createConvoys();
  const venues = createCivicVenues(crowd);
  const panels = civicStops.map((_, i) => panel(i));
  group.add(walkway(), cars.group, venues.group, ...panels.map(p => p.mesh));
  return {
    group,
    update(civic: Civic, elapsed: number, reduced: boolean) {
      cars.update(elapsed, civic.secondAge, reduced);
      venues.update(elapsed, reduced);
      for (const p of panels) p.update(civic);
    }
  };
}
