// @vitest-environment node
import { afterEach, expect, it, vi } from 'vitest';
import * as T from 'three';
import { BusinessRoom } from './BusinessRoom';
import { tradeDisplay } from './tradeDisplays';

afterEach(() => {
  vi.restoreAllMocks();
});

function textureRequests() {
  const requests: {
    url: string;
    accept: (t: T.Texture<HTMLImageElement>) => void;
    fail: () => void;
  }[] = [];
  vi.spyOn(T.TextureLoader.prototype, 'load').mockImplementation(
    (url, onLoad, _, onError) => {
      requests.push({
        url,
        accept: (t) => onLoad?.(t),
        fail: () => onError?.(new Error('unavailable'))
      });
      return new T.Texture<HTMLImageElement>();
    }
  );
  return requests;
}

it('shares the floor shadow batch with countertop contacts without blocking the aisle', () => {
  const room = new BusinessRoom(13, vi.fn());
  room.footprint(-2, 0, 0.5, 1);
  room.contact(0, 1.045, 0, 0.33, 0.211);
  room.build();
  try {
    expect(room.clear(0, 0)).toBe(true);
    expect(room.group.children).toHaveLength(1);
    const batch = room.group.getObjectByName('shop-shade') as T.InstancedMesh;
    expect(batch.count).toBe(2);
    const matrix = new T.Matrix4();
    batch.getMatrixAt(1, matrix);
    expect(matrix.elements[13]).toBeGreaterThan(1.045);
    expect(matrix.elements[13]).toBeLessThan(1.048);
  } finally {
    room.dispose();
  }
});

it('only loads finishes for built batches and preserves floor, tint and movement offline', () => {
  const requests = textureRequests();
  const invalidate = vi.fn();
  const room = new BusinessRoom(13, invalidate);
  room.part('stone', 0x708994, 0, -0.01, 0, 0.615, 0.02, 0.615);
  room.footprint(1.9, 0, 0.6, 1.2);
  expect(requests).toHaveLength(0);
  room.build();
  expect(requests).toHaveLength(1);
  expect(requests[0].url).toContain('insetStone');
  requests[0].fail();
  const batch = room.group.getObjectByName('shop-stone') as T.InstancedMesh<
    T.BufferGeometry,
    T.MeshStandardMaterial
  >;
  expect(batch.material.map).toBeNull();
  const color = new T.Color();
  batch.getColorAt(0, color);
  expect(color.getHex()).toBe(0x708994);
  batch.computeBoundingBox();
  expect(batch.boundingBox!.max.y).toBeCloseTo(0, 6);
  expect(room.clear(1.9, 0)).toBe(false);
  expect(room.clear(0, 0)).toBe(true);
  expect(invalidate).not.toHaveBeenCalled();
  room.dispose();
});

it('uses linear stone and plaster, sRGB oak and discards maps received after leaving', () => {
  const requests = textureRequests();
  const invalidate = vi.fn();
  const room = new BusinessRoom(2, invalidate);
  for (const kind of ['stone', 'wood', 'wall'] as const)
    room.part(kind, 0xffffff, 0, 0, 0, 1, 1, 1);
  room.build();
  const maps = requests.map(() => new T.Texture<HTMLImageElement>());
  const disposed = maps.map((map) => vi.spyOn(map, 'dispose'));
  requests.forEach((request, i) => request.accept(maps[i]));
  expect(maps.map((map) => map.colorSpace)).toEqual([
    T.NoColorSpace,
    T.SRGBColorSpace,
    T.NoColorSpace
  ]);
  expect(invalidate).toHaveBeenCalledTimes(3);
  room.dispose();
  room.dispose();
  for (const release of disposed) expect(release).toHaveBeenCalledTimes(1);
  const unloaded = new BusinessRoom(2, invalidate);
  unloaded.part('wood', 0xffffff, 0, 0, 0, 1, 1, 1);
  unloaded.build();
  const late = new T.Texture<HTMLImageElement>();
  const cleanup = vi.spyOn(late, 'dispose');
  unloaded.dispose();
  requests[3].accept(late);
  expect(cleanup).toHaveBeenCalledTimes(1);
  expect(invalidate).toHaveBeenCalledTimes(3);
});

it('keeps the stocked conveyor left of the clerk, labels and brand-specific stand', () => {
  const room = new BusinessRoom(3, vi.fn());
  tradeDisplay('supermarket')!.counter!({
    r: room,
    accent: 0x435721,
    pick: () => 0,
    round: (c, x, y, z, w, h) => room.part('round', c, x, y, z, w, h, w)
  });
  room.build();
  const span = new T.Box3().setFromObject(room.group);
  expect(span.min.x).toBeGreaterThan(-2.34);
  expect(span.max.x).toBeLessThan(-0.3);
  expect(span.min.z).toBeGreaterThan(-1.82);
  expect(span.max.z).toBeLessThan(-1.18);
  expect(span.min.y).toBeCloseTo(1.045);
  expect(span.max.y).toBeLessThan(1.6);
  expect(room.group.children).toHaveLength(3);
  room.dispose();
});
