import assert from 'node:assert/strict';
import test from 'node:test';
import { bestHand } from '../lib/texasHoldem.js';
import { determineWinnersFromHands } from '../lib/texasHoldemGame.js';
import { createTexasShowdownVisualLedger, texasShowdownSeats } from '../webapp/src/pages/Games/shared/texasShowdown.js';
import { facePokerSeat } from '../webapp/src/pages/Games/shared/turnSeatFocus.js';

const cards = (...keys) => keys.map((key) => ({ rank: key[0], suit: key[1] }));
const award = (players, community, indices, amount) => {
  const winners = determineWinnersFromHands(players, community, indices);
  return {
    amount,
    winners: winners.map((index, position) => ({
      index, share: Math.floor(amount / winners.length) + Number(position < amount % winners.length),
      cards: bestHand([...players[index].hand, ...community]).cards
    }))
  };
};

test('side-pot recipients get separate exact board highlights and amounts', () => {
  const community = cards('2S','5D','9H','KS','AS');
  const players = [{ hand: cards('QS','JS') }, { hand: cards('AD','AH') }, { hand: cards('KD','QC') }];
  const results = texasShowdownSeats({ players, community, winners: [
    award(players, community, [0, 1, 2], 90),
    award(players, community, [1, 2], 40),
    award(players, community, [1], 20)
  ] });
  assert.deepEqual(results.map(({ seat, amount }) => [seat, amount]), [[0, 90], [1, 60]]);
  assert.deepEqual(results[0].boardKeys, new Set(['2S','KS','AS']));
  assert.deepEqual(results[1].boardKeys, new Set(['AS','KS','9H']));
  assert.deepEqual(results[1].holeKeys, new Set(['AD','AH']));
});

// Provide real authoritative shares for this fixture instead of recomputing/changing them.
test('positive shares are accumulated without unioning cards across recipients', () => {
  const community = cards('2S','5D','9H','KS','AS');
  const players = [{ hand: cards('QS','JS') }, { hand: cards('AD','AH') }];
  const main = { index: 0, share: 90, cards: bestHand([...players[0].hand,...community]).cards };
  const side = { index: 1, share: 40, cards: bestHand([...players[1].hand,...community]).cards };
  const view = texasShowdownSeats({ players, community, winners: [
    { winners: [main] }, { winners: [side] }, { winners: [{ ...side, share: 15 }] }
  ] });
  assert.deepEqual(view.map(({ seat, amount }) => [seat, amount]), [[0, 90], [1, 55]]);
  assert.notDeepEqual(view[0].boardKeys, view[1].boardKeys);
});

test('when the board plays in a split pot both recipients show the same five board cards', () => {
  const community = cards('TS','JS','QS','KS','AS');
  const players = [{ hand: cards('AC','AD') }, { hand: cards('QC','QD') }];
  const view = texasShowdownSeats({ players, community,
    winners: [{ winners: [0, 1].map((index) => ({
      index, share: 27 + index, cards: bestHand([...players[index].hand,...community]).cards
    })) }]
  });
  assert.equal(view.length, 2);
  view.forEach(({ boardKeys, holeKeys }) => {
    assert.deepEqual(boardKeys, new Set(['TS','JS','QS','KS','AS']));
    assert.equal(holeKeys.size, 0);
  });
});

test('win by fold can send chips without claiming that the runout won the hand', () => {
  const community = cards('TS','JS','QS','KS','AS');
  const players = [{ hand: cards('AC','AD') }, { folded: true, hand: cards('QC','QD') }];
  const view = texasShowdownSeats({ players, community,
    winners: [{ winners: [{ index: 0, share: 35, cards: community }, { index: 1, share: 45, cards: community }] }]
  });
  assert.deepEqual(view, [{ seat: 0, amount: 35, boardKeys: new Set(), holeKeys: new Set() }]);
});

test('unavailable evaluator result keeps payout focus but does not guess a hand', () => {
  const community = cards('2S','5D','9H','KS','AS');
  const players = [{ hand: cards('QS','JS') }, { hand: cards('AD','AH') }];
  const view = texasShowdownSeats({ players, community,
    winners: [{ winners: [{ index: 0, share: 35, cards: cards('2S','KS','AS','QD','JD') }] }]
  });
  assert.equal(view[0].boardKeys.size, 0);
  assert.equal(view[0].holeKeys.size, 0);
});

test('portrait lens follows chip anchor during the payout, including a local winner', () => {
  const camera = { zoom: 1, projectionMatrix: { elements: [2.7,0,0,0,0,1.4,0,0,.08,-.05] }, updateProjectionMatrix() {} };
  const basis = { position: { x: 0, y: 2, z: 2 }, baseForward: { x: 0, y: -.2, z: -Math.sqrt(.96) }, baseZoom: 1 };
  const seat = { isHuman: true, forward: { x: 0, z: -1 },
    cardAnchor: { x: 0, y: 1, z: 1 }, chipAnchor: { x: .55, y: 1.02, z: 1 } };
  const angles = { yaw: 0, pitch: 0 };
  facePokerSeat(angles, basis, camera, seat, 1, { self: true, point: { x: 0, y: 1.1, z: 0 } });
  const startYaw = angles.yaw;
  facePokerSeat(angles, basis, camera, seat, 1, { self: true, point: { x: .55, y: 1.02, z: 1 } });
  assert.ok(Math.abs(angles.yaw - startYaw) > .15);
  assert.ok(Number.isFinite(angles.pitch));
  facePokerSeat(angles, basis, camera, seat, 1);
  assert.equal(angles.yaw, 0);
  assert.equal(angles.pitch, 0);
});


test('showdown visual chips move from central stack to flight to the exact recipient once', () => {
  const ledger = createTexasShowdownVisualLedger([{ seat: 1, amount: 39 }, { seat: 3, amount: 21 }]);
  const completed = { 1: 0, 3: 0 };
  const inFlight = { 1: 0, 3: 0 };
  const check = () => assert.equal(ledger.resting + inFlight[1] + inFlight[3] + completed[1] + completed[3], 60);
  check();
  assert.equal(ledger.launch(1), 39); inFlight[1] += 39; check();
  assert.equal(ledger.launch(1), 0, 'duplicate launch cannot create chips');
  assert.equal(ledger.resting, 21);
  assert.equal(ledger.land(1, 10), 10); inFlight[1] -= 10; completed[1] += 10; check();
  assert.equal(ledger.pending[1], 29);
  assert.equal(ledger.launch(3), 21); inFlight[3] += 21; check();
  assert.equal(ledger.resting, 0);
  assert.equal(ledger.land(3, 21), 21); inFlight[3] -= 21; completed[3] += 21; check();
  assert.equal(ledger.land(1, 29), 29); inFlight[1] -= 29; completed[1] += 29; check();
  assert.equal(ledger.land(1, 29), 0, 'late callback cannot credit the display again');
  assert.equal(ledger.outstanding, 0);
  assert.deepEqual(ledger.pending, {1:0,3:0});
});

test('reduced motion cancels remaining flight and unlaunched stacks without changing awards', () => {
  const awards = [{ seat: 1, amount: 39 }, { seat: 3, amount: 21 }];
  const ledger = createTexasShowdownVisualLedger(awards);
  ledger.launch(1); ledger.land(1,10);
  ledger.finishImmediately();
  assert.equal(ledger.resting, 0);
  assert.equal(ledger.outstanding, 0);
  assert.deepEqual(ledger.pending, {1:0,3:0});
  assert.equal(ledger.land(1,29),0);
  assert.equal(ledger.launch(3),0);
  assert.deepEqual(awards,[{seat:1,amount:39},{seat:3,amount:21}]);
});
