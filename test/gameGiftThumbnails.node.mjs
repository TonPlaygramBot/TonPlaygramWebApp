import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import { GAME_SETS, gearFor } from '../webapp/src/components/gifts/gameGear.js';
import { gameThumbnail } from '../webapp/src/components/gifts/gameToken.js';
import { NFT_GIFTS } from '../shared/giftCatalog.js';

test('each collectible points at exactly one frame of a complete local game row', () => {
  let bytes = 0;
  const frames = new Set();
  for (const [, model, keys] of Object.values(GAME_SETS)) {
    const ids = keys.split(' ');
    const src = '/assets/gifts/game/' + model + '.webp';
    const row = readFileSync(new URL('../webapp/public' + src, import.meta.url));
    assert.equal(row.toString('ascii', 8, 16), 'WEBPVP8X', model);
    assert.ok(row[20] & 16, 'Missing alpha for ' + model);
    assert.equal(row.readUIntLE(24, 3) + 1, ids.length * 192, model);
    assert.equal(row.readUIntLE(27, 3) + 1, 192, model);
    bytes += row.length;
    ids.forEach((id, variant) => {
      const frame = gameThumbnail({ id });
      assert.equal(frame.src, src);
      assert.equal(gearFor(id).variant, variant);
      assert.equal(frame.position, (100 * variant) / (ids.length - 1) + '% 50%');
      frames.add(src + frame.position);
    });
  }
  assert.equal(frames.size, NFT_GIFTS.length);
  assert.equal(gameThumbnail({ id: 'unknown' }), null);
  assert.ok(bytes < 1024 * 1024, String(bytes));
});
