import * as THREE from 'three';

const FORWARD = new THREE.Vector3(1, 0, 0);
const FLASH_MS = 48;
const SMOKE_MS = 330;

// Small, deterministic textures keep the flash independent of scene lighting
// and avoid consuming random numbers used by the game.
type MapKind = 'flame' | 'glow' | 'smoke';
const mapPixels: Partial<Record<MapKind, Uint8Array>> = {};
function makePixels(kind: MapKind, size: number) {
  const data = new Uint8ClampedArray(size * size * 4);
  for (let i = 0; i < size * size; i++) {
    const u = ((i % size) + .5) / size, v = (Math.floor(i / size) + .5) / size;
    const x = 2 * u - 1, y = 2 * v - 1;
    const edge = Math.max(0, 1 - Math.hypot(x, y));
    let alpha = edge ** 3;
    if (kind === 'smoke') {
      // Warp the cloud at several scales to break up its silhouette.
      const a = x + .14 * Math.cos(8 * y + 2 * Math.sin(5 * x));
      const b = y + .10 * Math.sin(9 * a + 3 * Math.cos(4 * y));
      const density = .8 + .36 * Math.sin(9 * a + 3 * b) * Math.cos(8 * b - 5 * a)
        + .19 * Math.cos(16 * a - 13 * b) + .12 * Math.sin(39 * b + 24 * a);
      alpha = edge * density ** 2;
    } else if (kind === 'flame') {
      const curl = Math.sin(9 * x + 4 * Math.sin(6 * y)) + .55 * Math.cos(19 * y - 8 * x)
        + .32 * Math.sin(29 * x + 12 * Math.cos(7 * y));
      // Expand from the bore, with irregular jets around a hot core.
      const width = .055 + .23 * Math.sin(Math.PI * u ** .65);
      const radius = Math.abs(y + .07 * u * curl) / width;
      const heat = (1 - u) * Math.exp(-radius * radius) * (1.65 + .48 * curl);
      const jet = Math.exp(-((Math.abs(y) - 1.35 * u) ** 2) * 140) * Math.max(0, 1 - u * 2);
      alpha = heat + .6 * jet + .3 * edge;
    }
    data[4 * i] = 255;
    data[4 * i + 1] = kind === 'flame' ? 50 + 175 * alpha : 255;
    data[4 * i + 2] = kind === 'flame' ? 8 + 150 * alpha ** 2 : 255;
    data[4 * i + 3] = 255 * alpha;
  }
  return new Uint8Array(data.buffer);
}

function softMap(kind: MapKind) {
  // Cache the CPU pixels only. Each scene owns its GPU resources.
  const size = 96;
  const pixels = mapPixels[kind] ??= makePixels(kind, size);
  const map = new THREE.DataTexture(pixels, size, size);
  map.colorSpace = THREE.SRGBColorSpace;
  map.magFilter = map.minFilter = THREE.LinearFilter;
  map.needsUpdate = true;
  return map;
}

type Mount = { muzzle: THREE.Object3D; muzzleForward?: THREE.Vector3 };

export function createLudoMuzzleFx(radius: number, cadenceMs: number) {
  const root = new THREE.Group(), flash = new THREE.Group();
  const geometry = new THREE.PlaneGeometry(1, .66).translate(.5, 0, 0);
  const additive = { transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false };
  const flame = new THREE.MeshBasicMaterial({ ...additive, map: softMap('flame'), side: THREE.DoubleSide });
  flame.forceSinglePass = true;
  // Cross the jets so the flash reads from either side of the table.
  const cross = new THREE.Mesh(geometry, flame);
  cross.rotation.x = Math.PI / 2;
  cross.scale.x = .83;
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({ ...additive, map: softMap('glow'), color: 0xff9e46 }));
  halo.position.x = .19;
  halo.scale.setScalar(1.45);
  flash.add(new THREE.Mesh(geometry, flame), cross, halo);
  root.add(flash);
  root.visible = false;

  const smoke = softMap('smoke');
  const puffs = Array.from({ length: Math.ceil(SMOKE_MS / cadenceMs) }, () => {
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: smoke, color: 0xc9cdd4, depthWrite: false }));
    root.add(sprite);
    return { sprite, start: -Infinity, origin: new THREE.Vector3(), direction: new THREE.Vector3() };
  });
  const axis = new THREE.Vector3(), rotation = new THREE.Quaternion();
  function update(time: number, shot: number, firing: boolean, origin: THREE.Vector3, target: THREE.Vector3, mount?: Mount | null) {
    const start = shot * cadenceMs, age = time - start;
    flash.visible = firing && age < FLASH_MS;
    root.visible = flash.visible;
    if (firing) {
      // Calibrated handheld models use +X. Authored mounts provide their own axis.
      if (mount?.muzzle) axis.copy(mount.muzzleForward ?? FORWARD).applyQuaternion(mount.muzzle.getWorldQuaternion(rotation));
      else axis.subVectors(target, origin).normalize();

      if (flash.visible) {
        const intensity = 1 - THREE.MathUtils.smoothstep(age, 8, FLASH_MS);
        flash.position.copy(origin);
        flash.quaternion.setFromUnitVectors(FORWARD, axis);
        flash.rotateX(shot * 2.4 + age * .009);
        flash.scale.setScalar(radius * (29 + 15 * intensity + 4 * Math.sin(shot * 7)));
        halo.material.opacity = flame.opacity = intensity;
      }
      // Freeze the discharge in world space so recovery cannot pull it back.
      const puff = puffs[shot % puffs.length];
      if (puff.start !== start) {
        puff.start = start;
        puff.origin.copy(origin);
        puff.direction.copy(axis);
        puff.sprite.material.rotation = shot * 2.4;
      }
    }
    for (const puff of puffs) {
      const t = (time - puff.start) / SMOKE_MS;
      const { sprite } = puff;
      sprite.visible = t >= 0 && t < 1;
      if (!sprite.visible) continue;
      root.visible = true;
      sprite.position.copy(puff.origin).addScaledVector(puff.direction, radius * (8 + 33 * (2 - t) * t));
      sprite.position.y += radius * 24 * t * t;
      sprite.scale.setScalar(radius * (16 + 55 * t));
      sprite.material.opacity = .56 * THREE.MathUtils.smoothstep(t, 0, .15) * (1 - t);
    }
  }

  function dispose() {
    geometry.dispose();
    flame.map?.dispose();
    flame.dispose();
    halo.material.map?.dispose();
    halo.material.dispose();
    smoke.dispose();
    for (const { sprite } of puffs) sprite.material.dispose();
  }
  return { root, update, dispose };
}
