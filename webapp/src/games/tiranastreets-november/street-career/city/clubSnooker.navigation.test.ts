// @vitest-environment node
import { readFile } from 'node:fs/promises';
import { expect, it, vi } from 'vitest';
import * as T from 'three';
import { loadGameFloor } from './gameFloor';

it('returns to the real snooker profile with shared woven baize, registered chalk and scoped disposal', async () => {
  const bytes = await readFile('public/assets/snooker-royal/mesxwi/snooker-v1.bin');
  const request = vi.fn(async () => new Response(bytes));
  vi.stubGlobal('fetch', request);
  vi.stubGlobal('createImageBitmap', async () => ({ close() {} }));
  vi.stubGlobal('ImageData', class {
    data: Uint8ClampedArray;
    constructor(public width: number, public height: number) {
      this.data = new Uint8ClampedArray(width * height * 4);
    }
  });
  try {
    const controller = new AbortController();
    const floor = await loadGameFloor('snookerroyale', controller.signal, () => {});
    const bed = floor.root.getObjectByName('Object_107') as T.Mesh<T.BufferGeometry,T.MeshStandardMaterial>;
    const cushion = floor.root.getObjectByName('Object_82') as typeof bed;
    const chalk = floor.root.getObjectByName('snooker-baulk-D-spots') as T.Mesh;
    const release = vi.spyOn(bed.material.map!, 'dispose');
    const remove = vi.spyOn(chalk.geometry, 'dispose');
    try {
      expect(request).toHaveBeenCalledTimes(1);
      for (const name of ['Object_69', 'Object_75', 'Object_67', 'Object_107', 'Object_82']) {
        const part = floor.root.getObjectByName(name) as typeof bed;
        expect(part.material.polygonOffset).toBe(name === 'Object_69' || name === 'Object_75');
      }
      expect(bed.material.map!.source).toBe(cushion.material.map!.source);
      expect(bed.material.map!.image.width).toBe(128);
      expect(chalk.getWorldPosition(new T.Vector3()).y).toBeCloseTo(.870, 3);
      expect(bed.material.normalMap!.source).toBe(cushion.material.normalMap!.source);
      expect(bed.material.roughnessMap!.source).toBe(cushion.material.roughnessMap!.source);
      checkBallContacts(floor.root, bed, 22);
      for (const name of ['Object_84','Object_90']) {
        const pocket = floor.root.getObjectByName(name) as T.Mesh<T.BufferGeometry,T.Material[]>;
        expect(pocket.material.map(m => m.depthWrite)).toEqual([true, false]);
      }
    } finally {
      controller.abort();
      floor.dispose();
    }
    expect(release).toHaveBeenCalledTimes(1);
    expect(remove).toHaveBeenCalledTimes(1);
    expect(floor.root.children).toHaveLength(0);
  } finally {
    vi.unstubAllGlobals();
  }
});


function checkBallContacts(root: T.Group, bed: T.Mesh, count: number) {
  root.updateMatrixWorld(true);
  const top = new T.Box3().setFromObject(bed, true).max.y;
  const balls = root.children.filter((o): o is T.Mesh<T.SphereGeometry> =>
    o instanceof T.Mesh && o.geometry instanceof T.SphereGeometry);
  const shadows = root.getObjectByName('Club · ball contacts') as T.InstancedMesh;
  expect(balls).toHaveLength(count);
  expect(shadows.count).toBe(count);
  const matrix = new T.Matrix4();
  for (const [i, ball] of balls.entries()) {
    const radius = ball.geometry.parameters.radius;
    expect(ball.position.y - radius).toBeCloseTo(top, 6);
    shadows.getMatrixAt(i, matrix);
    expect(matrix.elements[12]).toBeCloseTo(ball.position.x, 6);
    expect(matrix.elements[14]).toBeCloseTo(ball.position.z, 6);
    expect(matrix.elements[13]).toBeCloseTo(top + radius * .006, 6);
  }
}

it('shares Pool yarn across the club slate and cushions and releases the batched contacts', async () => {
  const controller = new AbortController();
  const floor = await loadGameFloor('poolroyale', controller.signal, () => {});
  const bed = floor.root.getObjectByName('slate') as T.Mesh<T.BufferGeometry, T.MeshStandardMaterial>;
  const rail = floor.root.getObjectByName('cushion_long') as typeof bed;
  const release = vi.spyOn(bed.material.normalMap!, 'dispose');
  const dispose = vi.spyOn(floor.root.getObjectByName('Club · ball contacts') as T.InstancedMesh, 'dispose');
  try {
    expect(bed.material.color.getHex()).toBe(0x117582);
    expect(bed.material.normalMap).toBe(rail.material.normalMap);
    expect(bed.material.roughnessMap).toBe(rail.material.roughnessMap);
    checkBallContacts(floor.root, bed, 16);
  } finally {
    controller.abort();
    floor.dispose();
  }
  expect(release).toHaveBeenCalledTimes(1);
  expect(dispose).toHaveBeenCalledTimes(1);
});
