import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const arena = readFileSync(new URL('../webapp/src/pages/Games/ChessBattleRoyal.jsx', import.meta.url), 'utf8');
const start = arena.indexOf('async function resolveBeautifulGameAssets(');
const end = arena.indexOf('\nasync function ', start + 1);
const body = arena.slice(start, end);
const fixture = (loadBoard, loadPieces, buildFallback) => new Function(
  'resolveBeautifulGameBoardStrict', 'loadBeautifulGamePiecesOnly', 'buildBeautifulGameFallback', 'console',
  body + '\nreturn resolveBeautifulGameAssets;'
)(loadBoard, loadPieces, buildFallback, { warn() {} });
const denied = async () => { throw new Error('fixture asset host unavailable'); };

test('Chess falls back to the internal board and full piece set if both hosted paths fail', async () => {
  const fallback = {
    boardModel: { type: 'procedural' },
    piecePrototypes: {
      white: { P: {}, R: {}, N: {}, B: {}, Q: {}, K: {} },
      black: { P: {}, R: {}, N: {}, B: {}, Q: {}, K: {} }
    }
  };
  const resolve = fixture(denied, denied, (size) => {
    assert.equal(size, 9);
    return fallback;
  });
  assert.equal(await resolve(9), fallback);
});

test('Chess preserves available hosted board or swap assets', async () => {
  const board = { boardModel: {}, piecePrototypes: {}, pieceYOffset: 0.6 };
  const swap = { piecePrototypes: { white: {} }, tileSize: 1 };
  const noFallback = () => assert.fail('fallback should not replace available art');
  assert.equal(await fixture(async () => board, denied, noFallback)(9), board);
  assert.equal(await fixture(denied, async () => swap, noFallback)(9), swap);
  assert.equal((await fixture(async () => board, async () => swap, noFallback)(9)).piecePrototypes, swap.piecePrototypes);
});
