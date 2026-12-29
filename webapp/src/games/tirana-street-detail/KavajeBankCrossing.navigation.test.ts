import { expect, it } from 'vitest';
import { InstancedMesh } from 'three';
import { WORLD } from '../tiranastreets/shared/centralWorld.mjs';
import { NODE_ZEBRAS } from './nodeZebraData.mjs';
import { StreetDetailLayer } from './StreetDetailLayer';
import { addBankCrossings, trimBankDash } from './KavajeBankCrossing';
import type { Decal } from './roadDetailCore.mjs';

const roads = WORLD.roads.filter((r) => r.a[0] > -240 && r.a[0] < -210 && r.a[1] > -87 && r.a[1] < -61);

it('paints the two mapped halves only, preserving edge and cycle-lane clearances', () => {
  const paint = new Map<string, Decal[]>();
  addBankCrossings(paint, roads);
  addBankCrossings(paint, roads);
  const beds = paint.get('crossing-bed')!;
  expect(beds).toHaveLength(2);
  for (const bed of beds) {
    const source = NODE_ZEBRAS.find(([id]) => 'osm-node:' + id === bed.evidence);
    expect(source).toBeTruthy();
    expect(Math.hypot(source[1] - bed.x, source[2] - bed.z)).toBeLessThan(1.7);
    expect(Math.abs(bed.z + 71.97) - bed.w / 2).toBeGreaterThan(1.1);
    expect(bed.w / 2 + 0.15).toBeLessThan(6.2 / 2 - 0.18);
    const bars = paint.get('zebra')!.filter((p) => p.signal === bed.signal);
    expect(bars).toHaveLength(6);
    for (const p of bars) expect(Math.hypot(p.x - bed.x, p.z - bed.z) + p.w / 2).toBeLessThan(bed.w / 2);
  }
  const replaced = new Map<string, Decal[]>([['mapped-zebra', [{ ...beds[0], kind: 'mapped-zebra' }]]]);
  addBankCrossings(replaced, roads);
  expect(replaced.get('crossing-bed')).toEqual([beds[1]]);
});

it('shortens only the two dash ends intersecting these beds, leaving roads unchanged', () => {
  let changed = 0;
  for (const road of roads.filter((r) => r.w > 5)) {
    const length = Math.hypot(road.b[0] - road.a[0], road.b[1] - road.a[1]);
    if (length <= 5) continue;
    const point = (d: number) => road.a.map((v, i) => v + ((road.b[i] - v) * d) / length);
    const a = point(1),
      b = point(4);
    trimBankDash(road, a, b);
    expect(b).toEqual(point(4));
    if (a[0] !== point(1)[0]) {
      expect(road.a[0]).toBeOneOf([-228.73, -228.61]);
      expect(Math.hypot(a[0] - road.a[0], a[1] - road.a[1])).toBeCloseTo(1.51, 2);
      changed++;
    }
  }
  expect(changed).toBe(2);
});

it.each([
  ['street', true, 2],
  ['street', false, 0],
  ['racing', true, 0],
  ['fps', true, 0]
] as const)('streams complete paint groups for %s with Career=%s', (profile, careerDetail, count) => {
  const layer = new StreetDetailLayer(
    { roads, buildings: [] },
    { decals: [], cycles: [], posts: [], accuracy: 'test' },
    [],
    { profile, careerDetail }
  );
  const visible = (name: string) =>
    (layer.group.getObjectByName('Street paint:' + name) as InstancedMesh)?.count ?? 0;
  try {
    for (const [i, x] of [-222, 210, -222].entries()) {
      layer.update(i, { x, z: -91 }, true);
      expect(visible('crossing-bed')).toBe(x < 0 ? count : 0);
      expect(visible('zebra')).toBe(x < 0 ? count * 6 : 0);
    }
  } finally {
    layer.dispose();
  }
});
