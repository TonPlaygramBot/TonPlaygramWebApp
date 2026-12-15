import test from 'node:test';
import assert from 'node:assert/strict';
import { NEIGHBOURHOOD } from '../webapp/src/games/tirana-neighbourhood/data.mjs';
import { REVIEWED_BUILDING_HEIGHTS, reviewedBuildingHeight } from '../webapp/src/games/tirana-city-source/reviewedBuildingHeights.mjs';

test('street observations preserve the source and apply only once to the exact untagged footprint', () => {
  const blocks = Object.entries(REVIEWED_BUILDING_HEIGHTS).filter(([, row]) => row.method === 'street');
  assert.equal(blocks.length, 26);
  for (const [id, record] of blocks) {
    const original = NEIGHBOURHOOD.buildings.find(b => b.id === id);
    const corrected = reviewedBuildingHeight(original);
    assert.equal(original.h, 3.2, id);
    assert.equal(corrected.originalHeight, original.h, id);
    assert.equal(corrected.visualLevels, record.levels, id);
    assert.equal(corrected.h, record.levels * 32 / 10, id);
    assert.equal(corrected.p, original.p);
    assert.equal(corrected.tags, original.tags);
    assert.equal(corrected.heightSource, 'unknown');
    assert.equal(corrected.visualHeightSource, record.photo);
    assert.match(corrected.heightBasis, /Visible minimum/);
    assert.equal(reviewedBuildingHeight(corrected), corrected);

    const moved = original.p.map(([x,z], i) => [x, i === 2 ? z + .01 : z]);
    for (const patch of [
      {p: moved}, {holes: [original.p]}, {minHeight: 1}, {part: true},
      {levels: 1}, {roofHeight: 2}, {heightSource: 'height'}, {originalHeight: 3.2},
      ...['height','building:levels','building:min_level','building:part','min_height','roof:height','roof:levels','building']
        .map(key => ({tags: {...original.tags, [key]: '1'}})),
    ]) {
      const changed = {...original, ...patch};
      assert.equal(reviewedBuildingHeight(changed), changed, id);
    }
  }
});
