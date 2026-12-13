import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createMatchRelay } from './matchRelay.mjs';

function fixture(seatIndex) {
  const packets = [];
  const relay = createMatchRelay({
    socket: { emit: (event, payload) => packets.push({event, ...payload}) },
    tableId: 'rink-3', accountId: 'account-' + seatIndex, seatIndex
  });
  return { relay, packets };
}

test('the host publishes the winning score once even inside the 50 ms throttle', () => {
  for (const delay of [0, 1, 16, 32, 49, 50, 75]) {
    for (const winnerSeat of [0, 1]) {
      const { relay, packets } = fixture(0);
      const score = { left: 10, right: 10 };
      const read = () => ({ score: { ...score }, winnerSeat });
      relay.publishHost(0, false, read);
      score[winnerSeat === 0 ? 'left' : 'right']++;
      relay.publishHost(delay, true, read);
      relay.publishHost(100, true, read);
      relay.publishHost(250, false, read);
      assert.equal(packets.length, 2);
      assert.equal(packets[0].state.gameOver, false);
      assert.deepEqual(packets[1], {
        event: 'airHockeyState', accountId: 'account-0', tableId: 'rink-3',
        state: { gameOver: true, score, winnerSeat }
      });
    }
  }
});

test('non-terminal frames remain rate-limited before preparing a snapshot', () => {
  const { relay, packets } = fixture(0);
  let reads = 0;
  for (let now = 0; now <= 200; now++) {
    relay.publishHost(now, false, () => ({ frame: ++reads }));
    relay.guestMove(now, 1, 2);
    relay.flushGuestMove(now);
  }
  assert.equal(reads, 5);
  assert.equal(packets.length, 5);
  assert.ok(packets.every(p => p.event === 'airHockeyState'));
});

test('a short guest drag sends the latest mallet position after the finger stops', () => {
  const { relay, packets } = fixture(1);
  relay.guestMove(0, -1, 4);
  relay.guestMove(10, -2, 3);
  relay.guestMove(20, 3, 2);
  relay.guestMove(25, Infinity, 3);
  relay.publishHost(30, true, () => assert.fail('guest cannot publish the score'));
  relay.flushGuestMove(32);
  assert.equal(packets.length, 1);
  relay.flushGuestMove(33);
  relay.flushGuestMove(67);
  assert.deepEqual(packets.map(p => p.input), [
    { x: 1, z: -4, seq: 1 }, { x: -3, z: -2, seq: 2 }
  ]);
  assert.ok(packets.every(p => p.event === 'airHockeyInput' && p.accountId === 'account-1'));
});

test('a new table starts with no pending input or terminal latch from the last match', () => {
  fixture(0).relay.publishHost(10, true, () => ({}));
  const first = fixture(1);
  first.relay.guestMove(11, 2, 3);
  first.relay.guestMove(12, 1, 3);
  const guest = fixture(1), host = fixture(0);
  guest.relay.flushGuestMove(100);
  assert.equal(guest.packets.length, 0);
  host.relay.publishHost(100, false, () => ({}));
  assert.equal(host.packets[0].state.gameOver, false);
});
