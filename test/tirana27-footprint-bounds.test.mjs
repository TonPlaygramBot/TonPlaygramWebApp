import test from 'node:test';
import assert from 'node:assert/strict';
import {
  withFootprintBounds,
  withGroundedFootprint
} from '../webapp/src/games/tiranastreets-november/shared/footprintBounds.mjs';
import {buildingGround, groundHeight, URBAN_DATUM_BOUNDS} from '../webapp/src/games/tirana-east/terrainCore.mjs';
import {WORLD} from '../webapp/src/games/tiranastreets/shared/centralWorld.mjs';

function checkFootprint(b) {
  const xs = b.p.map(p => p[0]);
  const zs = b.p.map(p => p[1]);
  const expected = {
    ...b, minX: Math.min(...xs), maxX: Math.max(...xs),
    minZ: Math.min(...zs), maxZ: Math.max(...zs)
  };
  const highest = Math.max(...b.p.map(([x, z]) => groundHeight(x, z)));
  assert.equal(buildingGround(b), highest);
  const base = b.baseY ?? highest;
  assert.deepEqual(withFootprintBounds(b), expected);
  const solid = withGroundedFootprint(b);
  assert.deepEqual(solid, {...expected, minY: (b.minY ?? b.minHeight ?? 0) + base, h: b.h + base});
  assert.equal(solid.p, b.p);
  assert.equal(solid.holes, b.holes);
  return solid;
}

test('camera and collision indexing keep the archived central footprints intact', () => {
  assert.ok(WORLD.buildings.length > 0);
  for (const b of WORLD.buildings) checkFootprint(b);
});

test('recompute stale bounds without modifying an authored outer ring, holes or height overrides', () => {
  const [west, north, east, south] = URBAN_DATUM_BOUNDS;
  const p = [[west, north], [east, north], [east, south], [west, south]];
  for (const point of p) assert.equal(groundHeight(...point), 0);
  const b = Object.freeze({
    p, holes: [[[-1, -1], [1, 0], [0, 1]]], h: 3.75, minHeight: 1.5,
    minX: 10, maxX: 15, minZ: 2, maxZ: 5
  });
  assert.equal(checkFootprint(b).minY, 1.5);
  assert.equal(checkFootprint({...b, baseY: -1, minY: 0}).minY, -1);
});

test('seam and hillside solids use one shared base at their highest vertex unless already grounded', () => {
  const east = URBAN_DATUM_BOUNDS[2];
  for (const x of [east - 1, 6200]) {
    const b = {p: [[x, -4100], [x + 65, -4100], [x + 65, -4150], [x, -4150]], h: 7, minY: 2};
    const solid = checkFootprint(b);
    assert.ok(solid.minY > b.minY + groundHeight(...b.p[0]));
    assert.equal(checkFootprint({...b, baseY: 0}).h, b.h);
  }
});
