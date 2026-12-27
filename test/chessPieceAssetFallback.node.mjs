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

test('Chess keeps the full original set and shares the parsed board scene with the piece loader', async () => {
  const urls = arena.match(/const BEAUTIFUL_GAME_URLS = \[([\s\S]*?)\];/)[1];
  const [local, mirror] = [...urls.matchAll(/'([^']+ABeautifulGame\.gltf)'/g)].map((m) => m[1]);
  assert.equal(local, '/assets/external/' + mirror.replace(/^https:\/\//, ''));
  const source = {};
  const original = { white: {}, black: {} };
  const result = await fixture(
    async () => ({ boardModel: {}, sourceScene: source }),
    async (size, scene) => {
      assert.equal(size, 9);
      assert.equal(scene, source);
      return { piecePrototypes: original };
    },
    () => assert.fail('native source must win')
  )(9);
  assert.equal(result.piecePrototypes, original);
  assert.ok(!('sourceScene' in result));
});

test('promotions keep the new model scale and knight profile after either opening', () => {
  const instantiate = new Function('cloneWithShadows', 'PIECE_SCALE_FACTOR', 'PROFILE_VIEW_ROTATION_TYPES', 'PROFILE_VIEW_ROTATION_RADIANS',
    arena.slice(arena.indexOf('    const instantiatePiece = '), arena.indexOf('    const paintPiecesFromPrototypes = ')) +
    '\nreturn instantiatePiece;'
  )((source) => source.clone(), 0.85, new Set(['K', 'N']), Math.PI / 2);
  for (const [type, scale] of [['Q', 79.83], ['N', 94.7]]) {
    const result = instantiate({ clone: () => ({
      scale: { x: scale, multiplyScalar(n) { this.x *= n; } }, rotation: { y: 0.1 }
    }) }, type);
    assert.equal(result.scale.x, scale * 0.85);
    assert.equal(result.rotation.y, type === 'N' ? 0.1 + Math.PI / 2 : 0.1);
  }
  assert.match(arena, /const replacement = instantiatePiece\(queenProto,/);
});
