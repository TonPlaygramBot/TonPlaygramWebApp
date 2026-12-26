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
      expect(floor.root.children.filter(o => o instanceof T.Mesh)).toHaveLength(22);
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
