// @vitest-environment node
import { Box3, InstancedMesh, Matrix4, Vector3 } from 'three';
import { expect, it, vi } from 'vitest';
import { BusinessRoom } from './BusinessRoom';
import { tradeDisplay } from './tradeDisplays';

function desk(trade: string) {
  const room = new BusinessRoom(12, vi.fn());
  const plan = tradeDisplay(trade);
  if (!plan) throw Error('No display for ' + trade);
  const kit = {
    r: room,
    accent: 0x154f45,
    pick: () => 0xe5d1b9,
    round: (c: number, x: number, y: number, z: number, d: number, h: number) =>
      room.part('round', c, x, y, z, d, h, d)
  };
  if (plan.counter) plan.counter(kit);
  else if (plan.tray) for (let j = 0; j < 6; j++) plan.tray(kit, -2 + j * 0.28, 1.464, -1.36, j);
  room.build();
  const bounds = new Box3(),
    point = new Vector3(),
    transform = new Matrix4();
  const instances: Record<string, number> = {};
  try {
    for (const mesh of room.group.children) {
      if (!(mesh instanceof InstancedMesh)) continue;
      instances[mesh.name] = mesh.count;
      const p = mesh.geometry.getAttribute('position');
      for (let i = 0; i < mesh.count; i++) {
        mesh.getMatrixAt(i, transform);
        for (let j = 0; j < p.count; j++)
          bounds.expandByPoint(point.fromBufferAttribute(p, j).applyMatrix4(transform));
      }
    }
    return { bounds, instances };
  } finally {
    room.dispose();
  }
}

it.each([
  'cafe',
  'coffee',
  'optician',
  'mobile_phone',
  'telecommunication',
  'travel_agency',
  'office_travel_agent',
  'hairdresser',
  'clothes',
  'books',
  'library',
  'chemist',
  'cosmetics',
  'bicycle',
  'jewelry',
  'florist',
  'shoes',
  'sports',
  'tyres',
  'electronics'
])('keeps the %s display on the left worktop clear of the customer, clerk and brand stand', (trade) => {
  const { bounds } = desk(trade);
  expect(bounds.isEmpty()).toBe(false);
  expect(bounds.min.y).toBeCloseTo(1.045, 2);
  expect(bounds.max.y).toBeLessThan(1.72);
  expect(bounds.min.x).toBeGreaterThan(-2.34);
  expect(bounds.max.x).toBeLessThan(-0.3);
  expect(bounds.min.z).toBeGreaterThan(-1.82);
  expect(bounds.max.z).toBeLessThan(-1.18);
});

it('fits loaves, scoops and sliced produce between the baking trays and light strips', () => {
  const rows = ['bakery', 'ice_cream', 'deli'].map(desk);
  for (const { bounds } of rows) {
    expect(bounds.min.y).toBeCloseTo(1.319, 2);
    expect(bounds.max.y).toBeLessThan(1.447);
    expect(bounds.min.z).toBeGreaterThan(-1.46);
    expect(bounds.max.z).toBeLessThan(-1.26);
  }
  expect(new Set(rows.map((row) => JSON.stringify(row.instances))).size).toBe(3);
});

it('uses specific stock and staff hints under the same broad signage', () => {
  for (const [a, b] of [
    ['library', 'books'],
    ['chemist', 'cosmetics'],
    ['electronics', 'mobile_phone']
  ]) {
    expect(desk(a).instances).not.toEqual(desk(b).instances);
    expect(tradeDisplay(a)?.welcome).not.toEqual(tradeDisplay(b)?.welcome);
  }
});
