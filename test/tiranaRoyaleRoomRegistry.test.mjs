import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createTiranaRoyaleRoomRegistry, TIRANA_ROYALE_MAX_SEATS } from '../bot/services/tiranaRoyaleRoomRegistry.js';

function fixture(overrides = {}) {
  let time = 100;
  let serial = 0;
  const registry = createTiranaRoyaleRoomRegistry({
    now: () => time, newRoomCode: () => (++serial).toString(16).padStart(24, '0'),
    reconnectMs: 10, waitingIdleMs: 100, roundLifetimeMs: 200, ...overrides,
  });
  return { registry, tick: (ms) => { time += ms; } };
}

test('thirty unique canonical accounts; disconnected seat retains capacity during grace', () => {
  const { registry, tick } = fixture();
  const first = registry.createRoom('private-account-first');
  const code = first.room.code;
  const seats = [first];
  for (let i=1;i<TIRANA_ROYALE_MAX_SEATS;i++) {
    const result = registry.joinRoom(code, 'private-account-'+i);
    assert.equal(result.ok, true);
    seats.push(result);
  }
  assert.equal(new Set(seats.map(seat => seat.seatId)).size, 30);
  assert.equal(registry.createRoom('private-account-first').error, 'already_seated');
  assert.equal(registry.joinRoom(code, 'overflow').error, 'room_full');
  assert.equal(registry.disconnect(seats.at(-1).lease).ok, true);
  assert.equal(registry.joinRoom(code, 'overflow').error, 'room_full');
  tick(10);
  assert.equal(registry.joinRoom(code, 'overflow').ok, true);
  assert.equal(registry.readRoom(first.lease).room.seats.length, 30);
  assert.doesNotMatch(JSON.stringify(registry.readRoom(first.lease).room), /private-account|overflow|lease/);
});

test('a verified reconnect keeps the seat but supersedes the previous transport lease', () => {
  const { registry } = fixture();
  const host = registry.createRoom('host');
  const guest = registry.joinRoom(host.room.code, 'guest');
  const reconnect = registry.joinRoom(host.room.code, 'guest');
  assert.equal(reconnect.seatId, guest.seatId);
  assert.notEqual(reconnect.lease, guest.lease);
  assert.equal(registry.disconnect(guest.lease).error, 'invalid_lease');
  assert.equal(registry.setReady(reconnect.lease, true).ok, true);
  assert.equal(registry.setReady({}, true).error, 'invalid_lease');
  assert.equal(registry.readRoom(host.lease).room.seats.length, 2);
});

test('ready host starts the locked round; another member cannot start it', () => {
  const { registry, tick } = fixture();
  const host = registry.createRoom('host');
  const guest = registry.joinRoom(host.room.code, 'guest');
  const peer = registry.joinRoom(host.room.code, 'peer');
  assert.equal(registry.startRound(guest.lease).error, 'not_host');
  assert.equal(registry.startRound(host.lease).error, 'not_all_ready');
  for (const { lease } of [host, guest, peer]) assert.equal(registry.setReady(lease, true).ok, true);
  const round = registry.startRound(host.lease);
  assert.equal(round.room.phase, 'round');
  assert.equal(round.room.startedAt, 100);
  assert.equal(registry.joinRoom(host.room.code, 'new').error, 'round_in_progress');
  assert.equal(registry.setReady(peer.lease, false).error, 'round_in_progress');
  assert.equal(registry.startRound(host.lease).error, 'round_in_progress');
  registry.disconnect(guest.lease);
  tick(9);
  const reconnect = registry.joinRoom(host.room.code, 'guest');
  assert.equal(reconnect.seatId, guest.seatId);
  registry.disconnect(reconnect.lease);
  tick(10);
  assert.equal(registry.joinRoom(host.room.code, 'guest').error, 'reconnect_expired');
  assert.equal(registry.readRoom(host.lease).room.seats.length, 3);
});

test('waiting host succession is deterministic and returning former host cannot displace it', () => {
  const { registry } = fixture();
  const first = registry.createRoom('host');
  const second = registry.joinRoom(first.room.code, 'second');
  registry.joinRoom(first.room.code, 'third');
  assert.equal(registry.disconnect(first.lease).room.hostSeatId, second.seatId);
  const reconnect = registry.joinRoom(first.room.code, 'host');
  assert.equal(reconnect.seatId, first.seatId);
  assert.equal(reconnect.room.hostSeatId, second.seatId);
  assert.equal(registry.startRound(reconnect.lease).error, 'not_host');
});

test('waiting idle, empty transport and round hard expiry release private room resources', () => {
  const { registry, tick } = fixture({ maxRooms: 1 });
  let host = registry.createRoom('host');
  assert.equal(registry.createRoom('another').error, 'room_limit');
  tick(100);
  assert.deepEqual(registry.sweep(), [host.room.code]);
  assert.equal(registry.readRoom(host.lease).error, 'invalid_lease');
  host = registry.createRoom('host');
  registry.disconnect(host.lease);
  tick(10);
  assert.deepEqual(registry.sweep(), [host.room.code]);
  host = registry.createRoom('host');
  const guest = registry.joinRoom(host.room.code, 'guest');
  assert.equal(registry.setReady(host.lease, 'yes').error, 'invalid_ready');
  registry.setReady(host.lease, true);
  registry.setReady(guest.lease, true);
  registry.startRound(host.lease);
  tick(200);
  assert.deepEqual(registry.sweep(), [host.room.code]);
  assert.equal(registry.createRoom('guest').ok, true);
});
