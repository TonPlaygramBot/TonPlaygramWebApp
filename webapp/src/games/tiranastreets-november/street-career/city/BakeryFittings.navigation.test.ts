// @vitest-environment jsdom
import { Box3, DataTexture, InstancedMesh, Matrix4, Vector3 } from 'three';
import { afterEach, expect, it, vi } from 'vitest';
import type { BusinessDoor } from '../../../tirana-street-life/businessDoor.mjs';
import { bakeryShelf, bakeryStyle } from './bakeryFittings';
import { BusinessRoom } from './BusinessRoom';
import { furnish } from './businessFittings';
import { tradeDisplay } from './tradeDisplays';

const luara: BusinessDoor = {
  id: 'node/11987175338',
  kind: 'bakery',
  trade: 'bakery',
  name: 'Luara',
  street: 'Rruga Myslym Shyri',
  x: -563.2564,
  z: 305.8304,
  nx: -0.2061,
  nz: -0.9785
};
const mon: BusinessDoor = {
  id: 'node/4975622448',
  kind: 'bakery',
  trade: 'pastry',
  name: 'Mon Amour',
  street: 'Rruga e Elbasanit',
  x: 495.0583,
  z: 497.2831,
  nx: 0.9881,
  nz: -0.1536
};
const rooms = [
  luara,
  mon,
  { ...luara, id: 'node/6898137785', name: 'Papa’s bakery', trade: 'confectionery' },
  { ...mon, id: 'commercial-frontage/node/6841201387', name: 'Pastiçeri Reka' }
];
afterEach(() => vi.restoreAllMocks());

it('keeps reviewed signage branch-specific and leaves the hand-built byrektore alone', () => {
  for (const door of [luara, mon]) {
    expect(bakeryStyle(door)?.sign?.name).toBe(door.name);
    expect(bakeryStyle({ ...door, id: 'other' })?.sign).toBeUndefined();
    expect(bakeryStyle({ ...door, name: 'other' })?.sign).toBeUndefined();
    expect(bakeryStyle({ ...door, trade: 'chocolate' })?.sign).toBeUndefined();
    expect(bakeryStyle({ ...door, kind: 'cafe' })).toBeUndefined();
  }
  expect(bakeryStyle({ ...luara, id: 'user-byrektore-unit2' })).toBeUndefined();
});

it.each(rooms)('keeps $name open without canvas, inside budget and releases its light bake', (door) => {
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
  const disposed = vi.spyOn(DataTexture.prototype, 'dispose');
  const room = new BusinessRoom(13, vi.fn());
  try {
    furnish(room, door, 0.82);
    const meshes = room.group.children.filter((o): o is InstancedMesh => o instanceof InstancedMesh);
    expect(meshes.length).toBeLessThanOrEqual(10);
    expect(meshes.reduce((t, m) => t + (m.count * m.geometry.index!.count) / 3, 0)).toBeLessThan(28000);
    for (const x of [-1.1, 0, 1.1])
      for (let i = 0; i < 39; i++) expect(room.clear(x, 2.85 - 0.1 * i)).toBe(true);
    expect(room.clear(0, -1.14)).toBe(false);
  } finally {
    room.dispose();
    room.dispose();
  }
  // One 32² contact mask and a separate 128² irradiance map. Neither leaks or gets freed twice.
  expect(
    disposed.mock.contexts.map((t) => {
      if (!(t instanceof DataTexture)) throw new TypeError('Expected DataTexture disposal context');
      return t.image.width;
    }).sort((a, b) => a - b)
  ).toEqual([32, 128]);
});

it.each([luara, mon, rooms[2]])(
  'rests $trade products on the supports, clear of glass and lights',
  (door) => {
    for (const shelf of [0.95, 1.45, 1.95]) {
      const base = shelf + 0.0235;
      const bounds = measure((r) => bakeryShelf(r, bakeryStyle(door)!, 2.035, base, 0x745642));
      expect(bounds.min.y).toBeCloseTo(base, 5);
      expect(bounds.max.y).toBeLessThanOrEqual(shelf + 0.47651);
      expect(bounds.min.x).toBeGreaterThanOrEqual(2.035 - 0.4551);
      expect(bounds.max.x).toBeLessThanOrEqual(2.035 + 0.4551);
      expect(bounds.min.z).toBeGreaterThan(-3.262);
      expect(bounds.max.z).toBeLessThan(-2.89);
    }
    const tray = tradeDisplay(door.trade)!.tray!;
    for (const y of [1.286, 1.464]) {
      for (let i = 0; i < 6; i++) {
        const bounds = measure((r) => {
          const round = (color: number, x: number, y: number, z: number, w: number, h: number) =>
            r.part('round', color, x, y, z, w, h, w);
          tray({ r, round, pick: () => 0, accent: 0 }, 0, y, 0, i);
        });
        expect(bounds.min.y).toBeCloseTo(y - 0.145, 5);
        expect(bounds.max.y).toBeLessThan(y - 0.012);
        expect(Math.max(-bounds.min.z, bounds.max.z)).toBeLessThan(0.1);
        expect(Math.max(-bounds.min.x, bounds.max.x)).toBeLessThan(0.1285);
      }
    }
  }
);

// Measure actual vertices. A rotated bounding box overestimates curved loaves.
function measure(fill: (r: BusinessRoom) => void) {
  const room = new BusinessRoom(4, vi.fn());
  try {
    fill(room);
    room.build();
    const transform = new Matrix4(),
      point = new Vector3(),
      bounds = new Box3();
    for (const mesh of room.group.children) {
      if (!(mesh instanceof InstancedMesh)) continue;
      const vertices = mesh.geometry.getAttribute('position');
      for (let i = 0; i < mesh.count; i++) {
        mesh.getMatrixAt(i, transform);
        for (let j = 0; j < vertices.count; j++)
          bounds.expandByPoint(point.fromBufferAttribute(vertices, j).applyMatrix4(transform));
      }
    }
    return bounds;
  } finally {
    room.dispose();
  }
}
