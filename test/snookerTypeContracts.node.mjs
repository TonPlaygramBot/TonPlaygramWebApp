import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';

// Keep the adjacent JSON declaration honest about the authored coordinate data.
// This does not modify the source table, the playable geometry, or game rules.
const geometry = JSON.parse(await readFile(
  new URL('../webapp/src/pages/Games/snookerUploadedTableGeometry.json', import.meta.url), 'utf8'
));
const keys = (o, names) => assert.deepEqual(Object.keys(o).sort(), [...names].sort());
const point = (p) => {
  assert.equal(p.length, 2);
  assert.ok(Array.isArray(p) && p.every(Number.isFinite), 'finite source X/Z tuple');
};
const bounds = (b) => {
  keys(b, ['minX', 'maxX', 'minZ', 'maxZ']);
  assert.ok(Object.values(b).every(Number.isFinite));
  assert.ok(b.minX < b.maxX && b.minZ < b.maxZ);
};

test('native source bounds and elevation match their explicit declaration', () => {
  keys(geometry, ['sourceSha256', 'clothY', 'cushionSliceY', 'cushionTopY',
    'bed', 'field', 'cushionContours', 'pockets', 'spots']);
  assert.match(geometry.sourceSha256, /^[a-f0-9]{64}$/);
  for (const y of [geometry.clothY, geometry.cushionSliceY, geometry.cushionTopY]) {
    assert.ok(Number.isFinite(y));
  }
  bounds(geometry.bed);
  bounds(geometry.field);
});

test('all six cushion contours and pockets use actual finite coordinate tuples', () => {
  assert.equal(geometry.cushionContours.length, 6);
  for (const contour of geometry.cushionContours) {
    assert.ok(contour.length >= 3);
    contour.forEach(point);
  }
  assert.equal(geometry.pockets.length, 6);
  for (const pocket of geometry.pockets) {
    keys(pocket, ['center', 'polygon', 'lip']);
    point(pocket.center);
    assert.ok(pocket.polygon.length >= 3);
    assert.ok(pocket.lip.length >= 2);
    pocket.polygon.forEach(point);
    pocket.lip.forEach(point);
  }
});

test('the six named colour spots are coordinate tuples, not an arbitrary map', () => {
  keys(geometry.spots, ['black', 'pink', 'blue', 'green', 'brown', 'yellow']);
  Object.values(geometry.spots).forEach(point);
});
