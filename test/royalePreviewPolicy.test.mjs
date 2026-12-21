import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ROYALE_PREVIEW_GAMES, resolveRoyalePreview } from '../webapp/src/config/royalePreviewPolicy.mjs';
const all = Object.fromEntries(ROYALE_PREVIEW_GAMES.map(({ id }) => [id, 'true']));
test('unset gates and textual non-true values keep previews off', () => {
  assert.deepEqual(resolveRoyalePreview(), []);
  assert.deepEqual(resolveRoyalePreview({ 'bowling-royale': true, 'rooftop-royale': '1' }), []);
});
test('each opt-in exposes only its corresponding original route', () => {
  for (const game of ROYALE_PREVIEW_GAMES) assert.deepEqual(resolveRoyalePreview({ [game.id]: 'true' }), [game]);
});
test('native never advertises these web previews', () => {
  assert.deepEqual(resolveRoyalePreview(all, true), []);
  assert.equal(new Set(resolveRoyalePreview(all).map(({ route }) => route)).size, 2);
});
