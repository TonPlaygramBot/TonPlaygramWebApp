import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { once } from 'node:events';
import { setTimeout as delay } from 'node:timers/promises';
import { Server } from 'socket.io';
import { io as connect } from 'socket.io-client';
import { createOligarchs } from '../bot/services/oligarchs.js';
import { connectOligarchs } from '../webapp/src/games/oligarchs/online.mjs';
import { activeSeat, chooseAction } from '../webapp/src/games/oligarchs/rules.mjs';

async function until(condition) {
  for (let i = 0; i < 1000; i++) {
    if (condition()) return;
    await delay(4);
  }
  assert.fail('Timed out waiting for match state');
}

async function setup(t, options = {}) {
  const server = createServer();
  const io = new Server(server);
  const inactive = [];
  const service = createOligarchs({
    random: () => 0.52,
    onInactive: (code) => inactive.push(code),
    ...options
  });
  const clients = [];
  io.on('connection', (socket) => {
    socket.data.playerId = socket.handshake.auth.accountId;
    service.attach(socket);
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(async () => {
    for (const socket of clients) socket.disconnect();
    await new Promise((resolve) => io.close(resolve));
  });

  async function client(accountId) {
    const socket = connect('http://127.0.0.1:' + server.address().port, {
      auth: { accountId },
      transports: ['websocket'],
      forceNew: true
    });
    clients.push(socket);
    await once(socket, 'connect');
    const p = {
      socket,
      errors: [],
      peer: () => io.sockets.sockets.get(socket.id),
      send: (event, data) => socket.timeout(2000).emitWithAck('oligarchs:' + event, data),
      async start(mode, code) {
        p.match = connectOligarchs(
          socket,
          { mode, code, name: accountId },
          (packet) => {
            p.state = packet;
          },
          (error) => p.errors.push(error)
        );
        await until(() => p.state || p.errors.length);
      }
    };
    return p;
  }

  return { client, service, inactive };
}

test('four private seats sync all 12 rounds with server dice, legal action and revision checks', async (t) => {
  const { client, inactive } = await setup(t);
  const seats = await Promise.all(['Era', 'Bora', 'Dorian', 'Ani'].map(client));
  const [a, b, c, d] = seats;
  await a.start('host');
  const { code } = a.state;
  assert.match(code, /^[A-Z2-9]{6}$/);
  assert.equal(a.state.status, 'waiting');
  assert.equal(a.state.host, 0);
  const duplicate = await client('Era');
  assert.ok((await duplicate.send('enter', { mode: 'join', code })).error);
  await b.start('join', code.toLowerCase());
  assert.ok((await b.send('start', { code, revision: b.state.revision })).error);
  await c.start('join', code);
  await d.start('join', code);
  await until(() => seats.every((p) => p.state.status === 'playing'));
  assert.deepEqual(
    seats.map((p) => p.state.seat),
    [0, 1, 2, 3]
  );
  assert.equal(a.state.revision, 4);
  assert.deepEqual(Object.keys(a.state.players[0]).sort(), ['bot', 'connected', 'name']);
  assert.ok(a.state.deadline > Date.now());
  const spoof = { code, revision: 4, seat: 0, action: { type: 'roll', dice: 6 }, game: { winner: 1 } };
  assert.ok((await duplicate.send('action', spoof)).error);
  assert.ok((await b.send('action', spoof)).error);
  assert.ok((await a.send('action', { ...spoof, action: { type: 'build', index: 1 } })).error);
  assert.ok((await a.send('action', spoof)).success);
  assert.ok((await a.send('action', spoof)).error);
  assert.equal(a.state.game.dice, 4);
  let steps = 0;
  while (a.state.status === 'playing' && ++steps < 500) {
    const { revision, game } = a.state;
    const actor = seats[activeSeat(game)];
    await until(() => actor.state.revision === revision);
    actor.match.send(chooseAction(game));
    await until(() => a.state.revision > revision);
  }
  await until(() => seats.every((p) => p.state.status === 'finished'));
  assert.ok(a.state.game.winners.includes(a.state.winner));
  assert.ok(inactive.includes(code));
  for (const p of seats) {
    assert.deepEqual(p.errors, []);
    assert.deepEqual(p.state.game, a.state.game);
    assert.equal(p.socket.listeners('oligarchs:state').length, 0);
  }
});

test('host fills empty seats, active AI takes over, mobile reconnect resumes and explicit quit releases account', async (t) => {
  const { client, service } = await setup(t, { botMs: 250, rollMs: 40, routeMs: 10 });
  const a = await client('a'),
    b = await client('b');
  await a.start('host');
  const { code } = a.state;
  await b.start('join', code);
  await until(() => a.state.revision === 2);
  a.match.start();
  await until(() => b.state.status === 'playing');
  assert.deepEqual(
    b.state.players.map((p) => p.bot),
    [false, false, true, true]
  );
  const auth = (a.peer().data.socialAuth = { expiresAt: Date.now() + 5000, auth: { accountId: 'a' } });
  assert.equal(service.liveAccount(a.peer(), code), 'a');
  assert.equal(service.liveAccount(a.peer(), code, auth.expiresAt), null);
  assert.equal(service.liveAccount(a.peer(), 'WRONG'), null);
  assert.equal(service.liveAccount(b.peer(), code), null);
  b.peer().data.socialAuth = auth;
  assert.equal(service.liveAccount(b.peer(), code), null);
  const old = a.peer();
  a.socket.disconnect();
  await until(() => a.state.status === 'reconnecting' && !b.state.players[0].connected);
  assert.equal(service.liveAccount(old, code), null);
  await until(() => b.state.game.dice === 4);
  a.socket.connect();
  await until(() => a.state.status === 'playing' && b.state.players[0].connected);
  assert.equal(a.state.seat, 0);
  assert.equal(a.state.code, code);
  assert.deepEqual(a.state.game, b.state.game);
  assert.equal(a.state.game.dice, 4);
  const deadline = b.state.deadline;
  b.match.close();
  await until(() => a.state.players[1].bot);
  assert.equal(a.state.deadline, deadline);
  assert.ok((await b.send('enter', { mode: 'host' })).success);
  a.match.close();
});

test('quick queue separates codes, replaces expired seats and finishes on timeouts', async (t) => {
  const { client, inactive } = await setup(t, {
    quickMs: 480,
    graceMs: 120,
    turnMs: 12,
    botMs: 1,
    rollMs: 0,
    routeMs: 0
  });
  const a = await client('a'),
    b = await client('b'),
    x = await client('x');
  await a.start('quick');
  const { code } = a.state;
  assert.equal(a.state.host, null);
  assert.ok((await x.send('enter', { mode: 'join', code })).error);
  const reply = await b.send('enter', { mode: 'quick' });
  assert.equal(reply.code, code);
  assert.ok((await a.send('start', { code, revision: a.state.revision })).error);
  await until(() => a.state.status === 'playing');
  b.socket.disconnect();
  await until(() => !a.state.players[1].connected);
  assert.ok((await x.send('enter', { code, resumeToken: reply.resumeToken })).error);
  await until(() => a.state.players[1].bot);
  b.socket.connect();
  await once(b.socket, 'connect');
  assert.ok((await b.send('enter', { code, resumeToken: reply.resumeToken })).error);
  await until(() => a.state.status === 'finished');
  assert.equal(a.state.game.phase, 'finished');
  assert.ok(inactive.includes(code));
});

test('private host transfers on departure and idle lobby closes with no stale listeners', async (t) => {
  const { client } = await setup(t, { idleMs: 500 });
  const a = await client('a'),
    b = await client('b');
  await a.start('host');
  await b.start('join', a.state.code);
  a.match.close();
  await until(() => b.state.host === 1);
  assert.equal(b.state.players[0], null);
  await until(() => b.state.status === 'closed');
  assert.equal(b.state.reason, 'inactive');
  assert.equal(b.socket.listeners('oligarchs:state').length, 0);
});

test('a disconnected quick entrant does not strand the next client in a ghost lobby', async (t) => {
  const { client, inactive } = await setup(t, { quickMs: 3000, graceMs: 1500 });
  const a = await client('a');
  const b = await client('b');
  await a.start('quick');
  const { code } = a.state;
  a.socket.disconnect();
  await until(() => inactive.includes(code));
  await b.start('quick');
  assert.notEqual(b.state.code, code);
  b.match.close();
  await until(() => inactive.includes(b.state.code));
  assert.equal(inactive.filter((room) => room === b.state.code).length, 1);
});
