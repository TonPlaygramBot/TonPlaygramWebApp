import * as T from 'three';
import { createBallContactShadow } from '../../../../pages/Games/shared/billiardBallVisuals.js';

type Floor = { root: T.Group; width: number; depth: number; dispose(): void };

// Only resources belonging to this visit. Card backs use the game's shared cache.
export function releaseTree(root: T.Object3D) {
  root.removeFromParent();
  const resources = new Set<T.Material | T.BufferGeometry | T.Texture>();
  root.traverse((node) => {
    if (!(node instanceof T.Mesh || node instanceof T.Line)) return;
    if (node instanceof T.InstancedMesh) node.dispose();
    resources.add(node.geometry);
    for (const mat of Array.isArray(node.material) ? node.material : [node.material]) {
      resources.add(mat);
      for (const v of Object.values(mat))
        if (v instanceof T.Texture && v !== node.userData.backTexture && v !== node.userData.borrowedMap) resources.add(v);
    }
    if (node.userData.hiddenMaterial) resources.add(node.userData.hiddenMaterial);
  });
  resources.forEach((r) => r.dispose());
  root.clear();
}

function rack(root: T.Group, snooker: boolean, y: number) {
  const r = snooker ? 0.02625 : 0.0286;
  const contact = createBallContactShadow(r);
  const shadows = new T.InstancedMesh(contact.geometry, contact.material, snooker ? 22 : 16);
  shadows.name = 'Club · ball contacts';
  shadows.count = 0;
  const matrix = new T.Matrix4();
  root.add(shadows);
  const sphere = new T.SphereGeometry(r, 22, 14);
  const colors = [0xfff8db, 0xd71828, 0xf6b322, 0x12854e, 0x80482e, 0x1a59af, 0xf284a4, 0x0e1013];
  const mats = colors.map((color) => new T.MeshStandardMaterial({ color, roughness: 0.18 }));
  function ball(x: number, z: number, c: number) {
    const mesh = new T.Mesh(sphere, mats[c]);
    mesh.position.set(x, y + r, z);
    shadows.setMatrixAt(shadows.count++, matrix.makeTranslation(x, y + r * 0.006, z));
    root.add(mesh);
  }
  for (let i = 0; i < 5; i++)
    for (let j = 0; j <= i; j++) {
      ball(
        (j - i * 0.5) * r * 2.025,
        (snooker ? -0.96 : -0.49) - i * 1.754 * r,
        snooker ? 1 : i === 2 && j === 1 ? 7 : ((i + j) % 6) + 1
      );
    }
  ball(-0.095, snooker ? 1.28 : 0.49, 0);
  if (snooker) {
    ball(0, -1.46, 7);
    ball(0, -0.892, 6);
    ball(0, 0, 5);
    for (const [j, c] of [3, 4, 2].entries()) ball((j - 1) * 0.292, 1.048, c);
  }
}

// No game state or second physics loop. The chosen route owns play and scoring.
export async function loadGameFloor(
  slug: string,
  signal: AbortSignal,
  dirty: () => void,
  loader?: import('three/examples/jsm/loaders/GLTFLoader.js').GLTFLoader,
  clay = false
): Promise<Floor> {
  const root = new T.Group();
  root.name = 'Club · ' + slug;
  let detach: (() => void) | undefined;
  const dispose = () => {
    detach?.();
    releaseTree(root);
  };
  try {
    if (slug === 'tennisroyal') {
      const { tennisCourt } = await import('./VenueFixtures');
      root.add(tennisCourt(16, 32, clay));
      return { root, width: 16, depth: 32, dispose };
    }
    if (slug === 'poolroyale' || slug === 'snookerroyale') {
      const snooker = slug === 'snookerroyale';
      let table: T.Group;
      if (snooker) {
        const { clubSnooker } = await import('./clubSnooker');
        const model = await clubSnooker(signal);
        table = model.scene;
        detach = model.dispose;
      } else {
        const [{ createShowoodTemplate }, { applyRoyalYarn }] = await Promise.all([
          import('../../../../pages/Games/poolRoyaleShowoodTable.js'),
          import('../../../../pages/Games/poolRoyaleClothDetail.js')
        ]);
        table = createShowoodTemplate();
        table.traverse((o) => {
          if (!(o instanceof T.Mesh)) return;
          if (o.material.name === 'cloth' && !o.material.normalMap) {
            // All three surfaces share the same material and original UVs.
            o.material.color.set(0x117582);
            applyRoyalYarn(o.material);
          }
          if (o.material.name === 'good_wood') o.material.color.set(0x633a23);
          if (o.material.name === 'pocket') o.material.color.set(0x1c1614);
          if (o.material.name === 'black_plastic') o.material.color.set(0x332421);
          if (o.material.map?.image)
            o.material.map.image.addEventListener?.('load', dirty, { once: true, signal });
        });
      }
      const bounds = new T.Box3().setFromObject(table),
        center = bounds.getCenter(new T.Vector3());
      const bed = table.getObjectByName(snooker ? 'Object_107' : 'slate')!;
      const bedHeight = new T.Box3().setFromObject(bed, true).max.y - bounds.min.y;
      table.position.set(-center.x, -bounds.min.y, -center.z);
      root.add(table);
      rack(root, snooker, bedHeight);
      return { root, width: snooker ? 1.95 : 1.3, depth: snooker ? 3.74 : 2.29, dispose };
    }
    if (slug === 'airhockey' || slug === 'kartroyale') {
      const { GLTFLoader } = await import('three/examples/jsm/loaders/GLTFLoader.js');
      const path =
        slug === 'airhockey'
          ? '/assets/airhockey/air-hockey-table.glb'
          : '/assets/kart-royale/karts/apex.glb';
      const response = await fetch(path, { signal });
      if (!response.ok) throw Error('Club asset unavailable');
      const { scene } = await (loader ?? new GLTFLoader()).parseAsync(await response.arrayBuffer(), '');
      const bounds = new T.Box3().setFromObject(scene);
      const center = bounds.getCenter(new T.Vector3()),
        size = bounds.getSize(new T.Vector3());
      const scale = (slug === 'airhockey' ? 2.24 : 1.95) / Math.max(size.x, size.z);
      scene.scale.multiplyScalar(scale);
      scene.position.set(-center.x * scale, -bounds.min.y * scale, -center.z * scale);
      root.add(scene);
      if (size.x > size.z) root.rotation.y = Math.PI / 2;
      return {
        root,
        width: Math.min(size.x, size.z) * scale,
        depth: Math.max(size.x, size.z) * scale,
        dispose
      };
    }
    const { setTable } = await import('./clubTables');
    detach = await setTable(root, slug, dirty, signal);
    return { root, width: 2.55, depth: 2.55, dispose };
  } catch (error) {
    dispose();
    throw error;
  }
}
