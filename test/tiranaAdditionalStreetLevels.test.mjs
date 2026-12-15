import test from 'node:test';
import assert from 'node:assert/strict';
import { WORLD as city } from '../webapp/src/games/tiranastreets-november/shared/world.mjs';
import { WORLD as racing } from '../webapp/src/games/kartroyale/racingWorld.mjs';
import { REVIEWED_BUILDING_HEIGHTS } from '../webapp/src/games/tirana-city-source/reviewedBuildingHeights.mjs';

const blocks = Object.entries(REVIEWED_BUILDING_HEIGHTS).filter(([, entry]) => entry.method === 'street');

for (const [label, world] of [['Tirana 27', city], ['Racing', racing]]) {
  test(label + ' applies the same reviewed street levels once, preserving every footprint', () => {
    const byId = new Map(blocks.map(([key]) => [key, []]));
    for (const b of world.buildings) byId.get(String(b.id))?.push(b);
    for (const [key, row] of blocks) {
      const hits = byId.get(key);
      assert.equal(hits.length, 1, key);
      const [building] = hits;
      assert.equal(building.h, row.levels * 32 / 10, key);
      assert.deepEqual(building.p.flat().map(v => Math.round(v * 100)), row.cm, key);
    }
  });
}
