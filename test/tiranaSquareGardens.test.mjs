import test from 'node:test';
import assert from 'node:assert/strict';
import { projectLocation } from '../webapp/src/games/tirana-landmarks/nativeLocations.mjs';
import { GARDENS, SQUARE_GARDEN_BENCH_IDS, SQUARE_GARDEN_TREES, SQUARE_FLAGS } from '../webapp/src/games/tirana-landmarks/squareGarden.mjs';
import { SKENDERBEJ_GREEN_RINGS } from '../webapp/src/games/tirana-environment/skenderbejGardenData.mjs';
import { keepSquareTree } from '../webapp/src/games/tirana-environment/publicRealmCore.mjs';
import { insideRing } from '../webapp/src/games/tirana-environment/surfaceCore.mjs';
import { WORLD } from '../webapp/src/games/tiranastreets/shared/world.mjs';
import { CITY_COMPLETION } from '../webapp/src/games/tirana-city-completion/data.mjs';
import { CANOPY_TREES } from '../webapp/src/games/tirana-street-life/canopyRegistry.mjs';

const local = ([x, z]) => x > -90 && x < 300 && z > -330 && z < 130;
const roads = WORLD.roads.filter(r => local(r.a) || local(r.b));
const buildings = WORLD.buildings.filter(b => b.p.some(local));
const trees = CANOPY_TREES.filter(t => local([t.x,t.z]) && keepSquareTree(t));
const beds = new Map(SKENDERBEJ_GREEN_RINGS);
for (const area of CITY_COMPLETION.greenAreas) if (area.p) beds.set(Number(area.id.split('/')[1]), area.p);

function safe(x, z, margin) {
  assert.ok(Math.hypot(x + 20.899, z + 30.056) > 7);
  assert.ok(Math.hypot(x - 132.18, z + 195.41) > 9);
  assert.ok(!buildings.some(b => insideRing([x,z], b.p)));
  for (const {a, b, w, walk} of roads) {
    const dx = b[0] - a[0], dz = b[1] - a[1];
    const u = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx*dx + dz*dz || 1)));
    const d = Math.hypot(x - a[0] - dx*u, z - a[1] - dz*u);
    if (d < w/2 + (walk ? margin : 2.4)) assert.fail('Path overlap at ' + [x,z]);
  }
}

test('perimeter seats stay clear of the paths and use unique source nodes', () => {
  const placed = new Set();
  for (const garden of GARDENS) {
    assert.ok(garden.seats.length >= 30);
    for (const [id, x, z, a] of garden.seats) {
      assert.ok(!placed.has(id) && SQUARE_GARDEN_BENCH_IDS.has('node/' + id));
      placed.add(id);
      for (const d of [-1.15, 0, 1.15]) safe(x + d*Math.cos(a), z + d*Math.sin(a), .32);
      assert.ok(!trees.some(t => Math.hypot(t.x-x,t.z-z) < 1.55));
      assert.ok(!garden.seats.some(([other, px, pz]) => other !== id && Math.hypot(px-x,pz-z) < 2.49));
    }
  }
});

test('new tree nodes belong to mapped planting islands and survive the shared tree filter', () => {
  for (const t of SQUARE_GARDEN_TREES) {
    assert.ok(keepSquareTree(t));
    assert.ok(SKENDERBEJ_GREEN_RINGS.some(([, ring]) => insideRing([t.x,t.z], ring)));
    assert.ok(!trees.some(p => p.id === t.id || Math.hypot(p.x-t.x,p.z-t.z) < 4.29));
    safe(t.x, t.z, 1.1);
  }
});

test('both gardens follow lawn boundaries without crossing the plaza, paths or Opera fountain', () => {
  for (const garden of GARDENS) {
    for (const [id,x,z,dx,dz,sign,n] of garden.strips) {
      const ring = beds.get(id);
      assert.ok(ring, 'Mapped lawn ' + id);
      for (let i = 0; i < n; i++) {
        const cx = x + i*dx, cz = z + i*dz, t = sign*.55 / Math.hypot(dx,dz);
        const points = [[cx,cz], [cx-dz*t,cz+dx*t], [cx-.45*dx,cz-.45*dz], [cx+.45*dx,cz+.45*dz]];
        for (const [px,pz] of points) {
          assert.ok(insideRing([px,pz], ring));
          safe(px, pz, .25);
        }
      }
    }
  }
});

test('both national flagpoles retain the mapped anchors clear of paths, buildings, trees and seats', () => {
  const fixtures = [
    [10039390126, 41.3290913, 19.8188614, 30],
    [13137818893, 41.3278078, 19.8187211, 17]
  ];
  assert.equal(SQUARE_FLAGS.length, fixtures.length);
  for (const [id, lat, lon, height] of fixtures) {
    const site = SQUARE_FLAGS.find(s => s.id === id);
    assert.equal(site.height, height);
    const {x,z} = projectLocation(WORLD, lat, lon);
    assert.ok(Math.hypot(site.x - x, site.z - z) < .01);
    safe(site.x, site.z, .34);
    assert.ok(!trees.some(t => Math.hypot(t.x-x,t.z-z) < 1.55));
    assert.ok(!GARDENS.some(g => g.seats.some(([,px,pz]) => Math.hypot(px-x,pz-z) < 1.66)));
  }
});
