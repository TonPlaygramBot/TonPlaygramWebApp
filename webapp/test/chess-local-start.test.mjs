import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { resolveLocalChessInitialSet } from '../src/games/chess/localChessInitialSet.mjs';

const source = readFileSync(new URL('../src/pages/Games/ChessBattleRoyal.jsx', import.meta.url), 'utf8');
const opening = source.slice(source.indexOf('    onlineRef.current.applyRemoteMove = syncBoardFromState;'), source.indexOf('\n  };\n\n    setup().catch'));
const drain = async () => { await Promise.resolve(); await Promise.resolve(); };

function open({ local = true, turnWhite = true, aiWhite = false, pendingState = null } = {}) {
  let resolveReady;
  const events = [];
  const scope = {
    onlineRef: { current: { pendingState, requestSync: () => events.push('sync') } },
    uiRef: { current: { turnWhite, status: 'White to move' } },
    waitForLocalOpening: local,
    localOpeningReady: !local,
    cancelled: false,
    initialSetApplied: new Promise((resolve) => { resolveReady = resolve; }),
    syncBoardFromState: p => events.push(p),
    setUi: ui => events.push(ui.status),
    startTimer: turn => events.push(turn ? 'white clock' : 'black clock'),
    shouldTriggerAiMove: turn => local && turn === aiWhite,
    scheduleMoveEffect: (callback, delay) => { assert.equal(callback, scope.aiMove); events.push(delay); },
    aiMove: () => {}
  };
  runInNewContext(opening, scope);
  return { scope, events, resolveReady };
}

test('preferred ready model returns unchanged; fallback is not created', async () => {
  const set = {};
  assert.equal(await resolveLocalChessInitialSet(Promise.resolve(set), () => assert.fail('fallback'), 12), set);
});

test('stalled preferred model uses playable fallback once; late completion does not replace it', async () => {
  let releases, fallbacks = 0;
  const pending = new Promise(resolve => { releases = resolve; });
  const safeSet = {};
  const result = await resolveLocalChessInitialSet(pending, () => { fallbacks++; return safeSet; }, 5);
  releases({});
  await drain();
  assert.equal(result, safeSet);
  assert.equal(fallbacks, 1);
});

test('rejected model reaches fallback', async () => {
  assert.equal(await resolveLocalChessInitialSet(Promise.reject(Error('asset unavailable')), () => 'fallback', 10), 'fallback');
});

test('slow board holds local clock and AI until all pieces are ready', async () => {
  const { scope, events, resolveReady } = open({ aiWhite: true });
  assert.equal(scope.localOpeningReady, false);
  assert.deepEqual(events, ['Loading chess pieces…']);
  resolveReady(true);
  await drain();
  assert.equal(scope.localOpeningReady, true);
  assert.deepEqual(events, ['Loading chess pieces…', 'White to move', 'white clock', 220]);
});

test('ordinary player-first local mode starts white turn without AI', async () => {
  const { events, resolveReady } = open();
  resolveReady(true);
  await drain();
  assert.deepEqual(events, ['Loading chess pieces…', 'White to move', 'white clock']);
});

test('cancelled or failed opening does not run either clock or AI', async () => {
  const gone = open({ aiWhite: true });
  gone.scope.cancelled = true;
  gone.resolveReady(true);
  const failed = open({ aiWhite: true });
  failed.resolveReady(false);
  await drain();
  assert.deepEqual(gone.events, ['Loading chess pieces…']);
  assert.deepEqual(failed.events, gone.events);
});

test('online ready clock and pending remote snapshot keep original order', () => {
  const online = open({ local: false, turnWhite: false });
  assert.deepEqual(online.events, ['black clock', 'sync']);
  const snapshot = { fen: 'fixture' };
  const remote = open({ local: false, pendingState: snapshot });
  assert.deepEqual(remote.events, [snapshot, 'sync']);
  assert.equal(remote.scope.onlineRef.current.pendingState, null);
});

test('only local start uses fallback and 32-piece rendering gate', () => {
  assert.match(source, /initialPieceSet = waitForLocalOpening\s*\? resolveLocalChessInitialSet\(pieceSetPromise, buildOpeningFallback\)\s*:\s*pieceSetPromise/);
  assert.match(source, /if \(!waitForLocalOpening\) return true;\s*if \(allPieceMeshes.length !== 32\)/);
  assert.match(source, /isMoveInteractionLocked = \(\) => !localOpeningReady \|\| getMoveLockRemainingMs\(\) > 0/);
});
