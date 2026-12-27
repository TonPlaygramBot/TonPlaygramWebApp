import test from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { createServer } from 'node:http';
import { Server } from 'socket.io';
import { io as connect } from 'socket.io-client';
import { createAirHockeyElimination } from '../bot/services/airHockeyElimination.js';
import { connectElimination } from '../webapp/src/components/airHockey/eliminationRoom.mjs';
import { createElimination, stepElimination } from '../webapp/src/components/airHockey/elimination.mjs';

function clock() {
  let tick,
    time = 0;
  const service = createAirHockeyElimination({
    now: () => time,
    schedule(fn) {
      assert.equal(tick, undefined);
      tick = fn;
      return fn;
    },
    cancel(fn) {
      assert.equal(tick, fn);
      tick = undefined;
    }
  });
  return {
    attach: service.attach,
    active: () => !!tick,
    advance(ms) {
      time += ms;
      tick?.();
    }
  };
}

// Exercise deterministic timelines, including pauses and reconnect timeouts,
// without ever accepting a clock delta or a goal count from a remote player.
function player(service, id) {
  const socket = new EventEmitter();
  socket.data = { playerId: id, auth: { accountId: id } };
  socket.volatile = socket;
  socket.on('airElimState', (state) => {
    socket.frame = structuredClone(state);
  });
  socket.request = (event, payload) => {
    let response;
    socket.emit('airElim' + event, payload, (result) => {
      response = structuredClone(result);
    });
    return response;
  };
  service.attach(socket);
  return socket;
}

function confirmSeats(code, peers) {
  for (const peer of peers) peer.emit('airElimReady', { code });
  for (const peer of peers) {
    assert.equal(peer.frame.status, 'playing');
    assert.equal(peer.frame.ready, true);
    assert.equal(peer.frame.readyCount, peers.length);
  }
}

test('slow table startup holds all lives and the puck until the last seat confirms once', () => {
  const service = clock();
  const a = player(service, 'a'),
    b = player(service, 'b'),
    c = player(service, 'c');
  const { code, resumeKey } = a.request('Create', { count: 3, lives: 1 });
  assert.equal(a.frame.ready, false);
  assert.equal(a.frame.readyCount, 0);
  a.emit('airElimReady', { code, seat: 2 });
  b.request('Join', { code, ready: true });
  c.request('Join', { code });
  a.emit('airElimReady', { code });
  c.emit('airElimReady', { code: '000000' });
  player(service, 'outsider').emit('airElimReady', { code });
  assert.equal(c.frame.readyCount, 1);
  assert.equal(c.frame.ready, false);
  assert.equal(a.frame.ready, true);
  b.emit('airElimReady', { code });
  a.emit('disconnect');
  assert.equal(b.frame.readyCount, 1);
  const resumed = a.request('Join', { code, resumeKey });
  assert.equal(resumed.ready, true);
  assert.equal(resumed.readyCount, 2);
  for (let i = 0; i < 450; i++) {
    a.emit('airElimMove', { code, x: 0.4, z: 0.8 });
    service.advance(100);
  }
  assert.equal(c.frame.status, 'waiting');
  assert.deepEqual(c.request('Join', { code }).state, createElimination(3, 1));
  c.emit('airElimReady', { code });
  assert.equal(a.frame.status, 'playing');
  assert.equal(a.frame.readyCount, 3);
  assert.deepEqual(a.frame.state, createElimination(3, 1));
  service.advance(100);
  assert.notEqual(a.frame.state.puck.z, 0);
  assert.equal(a.frame.state.seats[0].x, 0);
  service.advance(1500000);
  assert.equal(service.active(), false);
});

test('one unranked timeline for 2–6 players, every legal limit, no clients or bots scoring via payloads', () => {
  for (let count = 2; count <= 6; count++) {
    for (const lives of [1, 3, 5]) {
      const service = clock();
      const peers = Array.from({ length: count }, (_, i) => player(service, 'user-' + i));
      const { code, seat } = peers[0].request('Create', { count, lives });
      assert.equal(seat, 0);
      assert.match(code, /^[A-Z0-9]{6}$/);
      service.advance(900);
      assert.equal(peers[0].frame.status, 'waiting');
      for (let i = 1; i < count; i++) {
        assert.equal(peers[i].request('Join', { code: code.toLowerCase(), seat: 0 }).seat, i);
      }
      assert.equal(player(service, 'extra').request('Join', { code }).error, 'room_full');
      confirmSeats(code, peers);
      const expected = createElimination(count, lives);
      const targets = expected.seats.map(({ x, z }) => ({ x, z }));
      const member = peers[0];
      const spoof = {
        code,
        x: 0.4,
        z: 0.72,
        seat: 1,
        state: { winner: 1 },
        winner: 1,
        lives: 700,
        dt: 5
      };
      member.emit('airElimMove', spoof);
      targets[0] = { x: 0.4, z: 0.72 };
      member.emit('airElimMove', { code, x: Infinity, z: 0 });
      member.emit('airElimMove', { code, x: 0, z: 55 });
      member.emit('airElimMove', { ...spoof, code: 'X', x: 0 });
      member.emit('airHockeyState', spoof);
      service.advance(100);
      stepElimination(expected, 0.1, targets);
      for (const [i, peer] of peers.entries()) {
        assert.equal(peer.frame.joined, count);
        assert.equal(peer.frame.seat, i);
        assert.equal(peer.frame.status, 'playing');
        assert.equal(peer.frame.resumeKey, undefined);
        assert.deepEqual(peer.frame.state, expected);
      }
      for (let i = 0; i < 90; i++) member.emit('airElimMove', { code, x: 0.4, z: 0.72 });
      member.emit('airElimMove', { code, x: -0.4, z: 0.72 });
      service.advance(100);
      stepElimination(expected, 0.1, targets);
      assert.deepEqual(member.frame.state, expected);
      for (let i = 0; i < count - 1; ++i) {
        // A departure only forfeits its own seat, even with forged results.
        peers[i].emit('airElimLeave', { code, seat: count - 1, winner: 0 });
        peers[i].emit('disconnect');
        const { status, state } = peers[count - 1].frame;
        const last = i === count - 2;
        assert.equal(status, last ? 'finished' : 'playing');
        assert.equal(state.winner, last ? count - 1 : null);
        assert.equal(state.lastGoal, i);
        assert.equal(state.lastForfeit, true);
        assert.equal(state.round, i + 1);
        assert.equal(state.seats[i].forfeited, true);
        assert.equal(state.seats[i].remaining, 0);
        assert.deepEqual(state.puck, expected.puck);
        assert.equal(service.active(), !last);
      }
    }
  }
});

test('resume is private, paused time does not fast-forward and abandoned rooms are released', () => {
  const service = clock();
  const host = player(service, 'host'),
    guest = player(service, 'guest');
  const { code } = host.request('Create', { count: 2 });
  const { resumeKey } = guest.request('Join', { code });
  confirmSeats(code, [host, guest]);
  service.advance(100);
  const before = host.frame.state;
  guest.emit('disconnect');
  service.advance(20_000);
  assert.equal(host.frame.status, 'paused');
  assert.equal(host.frame.joined, 1);
  const newer = player(service, 'guest');
  assert.equal(newer.request('Join', { code }).ok, false);
  assert.equal(newer.request('Join', { code, resumeKey: 'wrong' }).ok, false);
  assert.equal(player(service, 'third').request('Join', { code, resumeKey }).ok, false);
  assert.equal(newer.request('Join', { code, resumeKey }).seat, 1);
  assert.deepEqual(host.frame.state, before);
  assert.equal(host.frame.status, 'playing');
  newer.emit('disconnect');
  service.advance(25_001);
  assert.equal(host.frame.status, 'finished');
  assert.equal(host.frame.state.winner, 0);
  assert.equal(host.frame.state.seats[1].forfeited, true);
  assert.equal(service.active(), false);
  assert.equal(host.request('Join', { code }).error, 'room_not_found');
  host.request('Create', { count: 3 });
  service.advance(300_001);
  assert.equal(host.frame.reason, 'expired');
  assert.equal(service.active(), false);
});

test('concurrent disconnects pause until the last reconnect or deadline, then continue the same rally', () => {
  const service = clock();
  const group = ['one', 'two', 'three', 'four', 'five'].map((id) => player(service, id));
  const { code } = group[0].request('Create', { count: 5 });
  const tickets = group.map((peer) => peer.request('Join', { code }));
  confirmSeats(code, group);
  service.advance(100);
  const before = group[0].frame.state;
  group[1].emit('disconnect');
  service.advance(5000);
  group[2].emit('disconnect');
  group[3].emit('airElimLeave', { code });
  service.advance(20000);
  const { status, state } = group[0].frame;
  assert.equal(status, 'paused');
  assert.equal(state.round, 2);
  assert.deepEqual(
    state.seats.map((s) => s.forfeited),
    [false, true, false, true, false]
  );
  assert.deepEqual(state.puck, before.puck);
  assert.equal(group[1].request('Join', { code, resumeKey: tickets[1].resumeKey }).ok, false);
  assert.equal(group[2].request('Join', { code, resumeKey: tickets[2].resumeKey }).status, 'playing');
  service.advance(100);
  assert.notDeepEqual(group[0].frame.state.puck, before.puck);
  group[2].emit('disconnect');
  group[4].emit('disconnect');
  service.advance(25000);
  assert.equal(group[0].frame.status, 'finished');
  assert.equal(group[0].frame.state.winner, 0);
  assert.equal(group[0].frame.state.round, 4);
  assert.equal(service.active(), false);
});

test('last active player must reconnect to claim a win, and expiry never awards a stale game', () => {
  for (const expired of [false, true]) {
    const service = clock();
    const a = player(service, 'one'),
      b = player(service, 'two');
    const { code, resumeKey } = a.request('Create', { count: 2 });
    b.request('Join', { code });
    confirmSeats(code, [a, b]);
    if (expired) service.advance(1499999);
    a.emit('disconnect');
    b.emit('airElimLeave', { code });
    assert.equal(service.active(), true);
    service.advance(1);
    const response = a.request('Join', { code, resumeKey });
    if (expired) assert.equal(response.error, 'room_not_found');
    else {
      assert.equal(response.status, 'finished');
      assert.equal(response.state.winner, 0);
      assert.equal(a.frame.status, 'finished');
    }
    assert.equal(service.active(), false);
  }
});

test('an eliminated spectator never wins on simultaneous disconnects', () => {
  const service = clock();
  const peers = ['a', 'b', 'c'].map((id) => player(service, id));
  const { code } = peers[0].request('Create', { count: 3, lives: 1 });
  peers[1].request('Join', { code });
  peers[2].request('Join', { code });
  confirmSeats(code, peers);
  for (let i = 0; i < 200 && !peers[0].frame.state.round; i++) service.advance(100);
  const out = peers[0].frame.state.lastGoal;
  assert.notEqual(out, null);
  peers[(out + 1) % 3].emit('disconnect');
  peers[(out + 2) % 3].emit('disconnect');
  service.advance(25000);
  assert.equal(peers[out].frame.status, 'closed');
  assert.equal(peers[out].frame.reason, 'disconnect');
  assert.equal(peers[out].frame.state.winner, null);
  assert.equal(peers[out].frame.state.seats[out].forfeited, false);
  assert.equal(service.active(), false);
});

test('waiting seats can be reused after disconnect, with full lives and no fake round', () => {
  const service = clock();
  const host = player(service, 'host'),
    guest = player(service, 'guest');
  const { code } = host.request('Create', { count: 3, lives: 5 });
  guest.request('Join', { code });
  host.emit('disconnect');
  service.advance(25000);
  assert.equal(guest.frame.status, 'waiting');
  const replacement = player(service, 'new'),
    last = player(service, 'last');
  assert.equal(replacement.request('Join', { code }).seat, 0);
  assert.equal(last.request('Join', { code }).status, 'waiting');
  confirmSeats(code, [guest, replacement, last]);
  assert.deepEqual(last.frame.state, createElimination(3, 5));
  service.advance(1500000);
  assert.equal(guest.frame.reason, 'expired');
  assert.equal(guest.frame.state.winner, null);
  assert.equal(service.active(), false);
});

test('a network handoff revokes the stale socket and rotates its private reconnect key', () => {
  const service = clock();
  const a = player(service, 'host'),
    b = player(service, 'guest');
  const { code } = a.request('Create', { count: 2 });
  const { resumeKey } = b.request('Join', { code });
  confirmSeats(code, [a, b]);
  const fresh = player(service, 'guest');
  const ticket = fresh.request('Join', { code, resumeKey });
  assert.equal(ticket.seat, 1);
  assert.equal(ticket.joined, 2);
  assert.notEqual(ticket.resumeKey, resumeKey);
  b.emit('airElimLeave', { code });
  b.emit('disconnect');
  assert.equal(a.frame.status, 'playing');
  assert.equal(player(service, 'guest').request('Join', { code, resumeKey }).ok, false);
  fresh.emit('airElimLeave', { code });
  assert.equal(a.frame.status, 'finished');
  assert.equal(a.frame.state.winner, 0);
  assert.equal(service.active(), false);
});

test('requires bound identity, legal setup and a single active seat, limits join spam', () => {
  const service = clock();
  const socket = player(service, 'owner');
  socket.data.playerId = 'other';
  assert.equal(socket.request('Create', { count: 3 }).error, 'auth_required');
  socket.data.playerId = 'owner';
  assert.equal(socket.request('Create', { count: 7 }).error, 'invalid_count');
  assert.equal(socket.request('Create', { count: 2, lives: 2 }).error, 'invalid_lives');
  const { code } = socket.request('Create', { count: 3 });
  assert.equal(socket.request('Create', { count: 3 }).code, code);
  const guest = player(service, 'guest');
  guest.request('Join', { code });
  guest.emit('airElimLeave', { code });
  assert.equal(socket.frame.joined, 1);
  for (let i = 0; i < 10; i++) guest.request('Join', { code: '000000' });
  assert.equal(guest.request('Join', { code }).error, 'rate_limit');
  socket.data.playerId = 'other';
  service.advance(20);
  assert.equal(socket.frame.reason, 'auth_required');
  assert.equal(service.active(), false);
});

test('eliminated spectators can leave without closing a running match or blocking a resume', () => {
  const service = clock();
  const peers = ['red', 'green', 'blue'].map((name) => player(service, name));
  const { code } = peers[0].request('Create', { count: 3, lives: 1 });
  const tickets = peers.map((peer) => peer.request('Join', { code }));
  confirmSeats(code, peers);
  for (let i = 0; i < 200 && !peers[0].frame.state.round; i++) service.advance(100);
  const out = peers[0].frame.state.lastGoal;
  assert.notEqual(out, null);
  peers[out].emit('airElimLeave', { code });
  const active = (out + 1) % 3,
    other = (out + 2) % 3;
  assert.equal(peers[active].frame.status, 'playing');
  assert.equal(peers[active].frame.joined, 2);
  peers[active].emit('disconnect');
  assert.equal(peers[other].frame.status, 'paused');
  peers[active].request('Join', { code, resumeKey: tickets[active].resumeKey });
  assert.equal(peers[other].frame.status, 'playing');
  assert.equal(player(service, 'new').request('Join', { code }).error, 'room_full');
  peers[active].emit('airElimLeave', { code });
  assert.equal(service.active(), false);
});

test(
  'two live Socket.IO clients receive the same server-decided winner and can start again',
  { timeout: 30000 },
  async () => {
    const server = createServer();
    const io = new Server(server);
    const service = createAirHockeyElimination();
    io.on('connection', (socket) => {
      // Supply the binding normally set by the app socket middleware.
      socket.data.auth = { accountId: socket.id };
      socket.data.playerId = socket.id;
      service.attach(socket);
    });
    const peers = [];
    try {
      await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
      for (let i = 0; i < 2; i++) {
        const peer = connect('http://127.0.0.1:' + server.address().port, {
          transports: ['websocket'],
          forceNew: true,
          reconnection: false
        });
        peers.push(peer);
        await new Promise((resolve, reject) => {
          peer.once('connect', resolve);
          peer.once('connect_error', reject);
        });
      }
      const [a, b] = peers;
      const { code } = await a.timeout(8000).emitWithAck('airElimCreate', { count: 2, lives: 1 });
      const finished = peers.map(
        (peer) =>
          new Promise((resolve) => {
            peer.on('airElimState', (data) => {
              if (data.status === 'finished') resolve(data);
            });
          })
      );
      const result = await b.timeout(8000).emitWithAck('airElimJoin', { code });
      assert.equal(result.seat, 1);
      assert.equal(result.status, 'waiting');
      const started = new Promise((resolve) =>
        a.on('airElimState', (data) => {
          if (data.status === 'playing') resolve(data);
        })
      );
      a.emit('airElimReady', { code });
      b.emit('airElimReady', { code });
      assert.equal((await started).readyCount, 2);
      a.emit('airElimMove', { code, x: 0.42, z: 0.73, winner: 0 });
      const [first, second] = await Promise.all(finished);
      assert.equal(first.state.winner, 1);
      assert.equal(first.state.seats[0].remaining, 0);
      assert.deepEqual(first.state, second.state);
      assert.equal(first.resumeKey, undefined);
      const rematch = await a.timeout(8000).emitWithAck('airElimCreate', { count: 6, lives: 5 });
      assert.equal(rematch.status, 'waiting');
      a.emit('airElimLeave', { code: rematch.code });
    } finally {
      for (const peer of peers) peer.disconnect();
      await io.close();
    }
  }
);

test(
  'six real clients reconnect, forfeit and continue until only one seat remains',
  { timeout: 30000 },
  async () => {
    const server = createServer();
    const io = new Server(server);
    const service = clock();
    io.on('connection', (socket) => {
      socket.data.auth = socket.handshake.auth;
      socket.data.playerId = socket.data.auth.accountId;
      service.attach(socket);
    });
    const peers = [],
      controls = [];
    try {
      await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
      let code;
      const frames = [];
      const events = new EventEmitter();
      function until(status) {
        return new Promise((resolve) => events.once(status, resolve));
      }
      for (let i = 0; i < 6; i++) {
        const peer = connect('http://127.0.0.1:' + server.address().port, {
          autoConnect: false,
          transports: ['websocket'],
          forceNew: true,
          reconnection: false,
          auth: { accountId: 'friend-' + i }
        });
        peers.push(peer);
        const first = await new Promise((resolve, reject) => {
          controls.push(
            connectElimination(
              peer,
              { code, count: 6, lives: 5 },
              (frame) => {
                frames[i] = frame;
                if (i === 0) events.emit(frame.status, frame);
                resolve(frame);
              },
              reject
            )
          );
        });
        assert.equal(first.seat, i);
        code = first.code;
      }
      assert.equal(frames[5].status, 'waiting');
      const started = until('playing');
      for (let i = 0; i < 6; i++) controls[i].ready();
      assert.equal((await started).readyCount, 6);
      assert.equal(frames[5].joined, 6);
      const paused = until('paused');
      peers[2].disconnect();
      assert.equal((await paused).joined, 5);
      const restarted = until('playing');
      peers[2].connect();
      assert.equal((await restarted).joined, 6);
      for (const seat of [4, 2, 5, 3, 1]) {
        const changed = until(seat === 1 ? 'finished' : 'playing');
        controls[seat].close();
        const { state } = await changed;
        assert.equal(state.lastGoal, seat);
        assert.equal(state.lastForfeit, true);
        assert.equal(state.winner, seat === 1 ? 0 : null);
      }
      assert.equal(service.active(), false);
    } finally {
      for (const ctrl of controls) ctrl.close();
      for (const peer of peers) peer.disconnect();
      await io.close();
    }
  }
);

test('ongoing play refreshes the private table idle limit', () => {
  const service = clock();
  const host = player(service, 'host');
  const guest = player(service, 'guest');
  const { code } = host.request('Create', { count: 2 });
  guest.request('Join', { code });
  confirmSeats(code, [host, guest]);
  service.advance(1_499_999);
  guest.emit('airElimMove', { code, x: 0.28, z: -0.52 });
  service.advance(50);
  assert.equal(host.frame.status, 'playing');
  assert.equal(service.active(), true);
  service.advance(1_500_001);
  assert.equal(guest.frame.reason, 'expired');
  assert.equal(service.active(), false);
});
