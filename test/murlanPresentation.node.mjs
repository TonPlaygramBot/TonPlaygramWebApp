import test from 'node:test';
import assert from 'node:assert/strict';
import {
  murlanUnderlay, murlanCameraBlend, murlanCameraZoom, murlanSamePublicPlay, murlanReadingPlay
} from '../webapp/src/pages/Games/shared/murlanPresentation.js';

const [a, b, c, d] = ['A', 'B', 'C', 'D'].map(id => ({ id }));
const state = (i, tableCards, discardPile, type = 'PLAY') =>
  ({ lastActionId: i, lastAction: { type }, tableCards, discardPile });

test('new combo stacks only this trick’s historical cards, without state mutation', () => {
  const played = state(4, [b], [a]);
  const next = state(5, [c], [a, b]);
  const newer = state(6, [d], [a, b, c]);
  const one = murlanUnderlay(played, next);
  assert.deepEqual(one, [b]);
  assert.deepEqual(murlanUnderlay(next, newer, one), [b, c]);
  assert.deepEqual(next.tableCards, [c]);
  assert.deepEqual(next.discardPile, [a, b]);
});

test('duplicate, selection-only, pass, trick reset and reconnect are safe', () => {
  const prev = state(7, [c], [a, b]);
  const pass = state(8, [c], [a, b], 'PASS');
  const cleared = state(9, [], [a, b, c], 'PASS');
  assert.deepEqual(murlanUnderlay(prev, prev, [b, b, c]), [b]);
  assert.deepEqual(murlanUnderlay(prev, pass, [b]), [b]);
  assert.deepEqual(murlanUnderlay(pass, cleared, [b]), []);
  assert.deepEqual(murlanUnderlay(cleared, state(1, [d], []), [b]), []);
  assert.deepEqual(murlanUnderlay(undefined, prev, [a]), []);
});

test('long tricks keep only five historical cards in the visible center pile', () => {
  const older = Array.from({ length: 8 }, (_, id) => ({ id }));
  assert.deepEqual(
    murlanUnderlay(state(7, [b], older), state(8, [c], [...older, b]), older),
    [...older.slice(-4), b]
  );
});

test('camera movement is frame-rate independent, capped after suspension and optional', () => {
  const a = murlanCameraBlend(0, 40, false);
  const b = murlanCameraBlend(0, 20, false);
  assert.ok(Math.abs(a - (1 - (1 - b) ** 2)) < 1e-9);
  assert.equal(murlanCameraBlend(0, 10000, false), murlanCameraBlend(0, 50, false));
  assert.equal(murlanCameraBlend(0, 0, true), 1);
  assert.equal(murlanCameraZoom('opponent', true, true), 1);
  assert.equal(murlanCameraZoom('default', false, true), 1);
  assert.equal(murlanCameraZoom('opponent', false, true), 1.04);
  assert.equal(murlanCameraZoom('cards', false, true), 1.06);
});

test('same-trick pass preserves card animation and read period without extending it', () => {
  const play = state(10, [a,b], []);
  const pass = state(11, [{id:'A'},{id:'B'}], [], 'PASS');
  const passAgain = state(12, [a,b], [], 'PASS');
  const focus = { actionId: 10, cards: play.tableCards, until: 1310 };
  assert.equal(murlanSamePublicPlay(play, pass), true);
  assert.equal(murlanSamePublicPlay(pass, passAgain), true);
  assert.equal(murlanReadingPlay(focus, pass, 200), true);
  assert.equal(murlanReadingPlay(focus, passAgain, 1309), true);
  assert.equal(murlanReadingPlay(focus, passAgain, 1310), false);
  assert.equal(murlanSamePublicPlay(play, state(11,[a,b],[])), false);
  assert.equal(murlanSamePublicPlay(play,state(11,[b,a],[],'PASS')), false);
  assert.equal(murlanSamePublicPlay(play,state(11,[],[a,b],'PASS')), false);
  assert.equal(murlanReadingPlay(focus,state(1,[a,b],[],'PASS'),100), false);
  assert.equal(murlanReadingPlay(focus,state(13,[c],[]),200), false);
  assert.equal(murlanSamePublicPlay(null,pass),false);
});
