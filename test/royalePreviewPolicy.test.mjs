import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ROYALE_PREVIEW_GAMES, resolveRoyalePreview } from '../webapp/src/config/royalePreviewPolicy.mjs';

test('no retired preview is offered even when a stale deployment enables it', () => {
  assert.deepEqual(ROYALE_PREVIEW_GAMES, []);
  assert.deepEqual(resolveRoyalePreview(), []);
  for (const id of ['bowling-royale', 'golf-royale', 'rooftop-royale', 'arena-jackpot']) {
    assert.deepEqual(resolveRoyalePreview({ [id]: 'true' }), []);
    assert.deepEqual(resolveRoyalePreview({ [id]: true }), []);
    assert.deepEqual(resolveRoyalePreview({ [id]: 'true' }, true), []);
  }
});
