import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { once } from 'node:events';
import { setTimeout as delay } from 'node:timers/promises';
import { Server } from 'socket.io';
import { io as connect } from 'socket.io-client';
import { createBackgammon } from '../bot/services/backgammon.js';
import { connectBackgammon } from '../webapp/src/games/backgammon/online.mjs';
import { legalMoves, move } from '../webapp/src/games/backgammon/rules.mjs';

async function until(condition) {
  for (let i = 0; i < 400; i++) {
    if (condition()) return;
    await delay(5);
  }
  assert.fail('Timed out waiting for match state');
}

async function setup(t, options = {}) {
  const server = createServer();
  const io = new Server(server);
  const service = createBackgammon(options);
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
      send: (event, data) => socket.timeout(2000).emitWithAck('backgammon:' + event, data),
      async start(mode, code) {
        p.match = connectBackgammon(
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
  return { client, service };
}

test('private play uses server dice, exclusive seats, turns and revisions, then resumes or forfeits', async (t) => {
  const { client } = await setup(t);
  const [a, b, outsider] = await Promise.all([client('a'), client('b'), client('x')]);
  await a.start('host');
  const { code } = a.state;
  assert.match(code, /^[A-Z2-9]{6}$/);
  assert.equal(a.state.status, 'waiting');
  await b.start('join', code.toLowerCase());
  await until(() => a.state.status === 'playing');
  assert.deepEqual([a.state.seat, b.state.seat], [0, 1]);
  assert.deepEqual(
    a.state.players.map((p) => p.name),
    ['a', 'b']
  );
  assert.deepEqual(Object.keys(a.state.players[0]).sort(), ['id', 'name']);
  assert.equal(a.state.resumeToken, undefined);
  const original = { code, revision: a.state.revision, type: 'roll' };
  assert.ok((await outsider.send('enter', { mode: 'join', code })).error);
  assert.ok((await outsider.send('action', original)).error);
  assert.ok((await b.send('action', original)).error);
  a.match.roll();
  await until(() => a.state.game.phase === 'move' && b.state.game.phase === 'move');
  const [d1, d2] = a.state.game.dice;
  assert.notEqual(d1, d2);
  assert.equal(a.state.game.turn, d1 > d2 ? 0 : 1);
  const mover = [a, b][a.state.game.turn];
  const game = a.state.game;
  assert.ok((await mover.send('action', original)).error);
  assert.ok(
    (
      await mover.send('action', {
        code,
        revision: a.state.revision,
        type: 'move',
        from: -1,
        to: 24,
        die: 9,
        game: { winner: 1 }
      })
    ).error
  );
  const { from, to, die } = legalMoves(game)[0];
  mover.match.move(from, to, die);
  await until(() => a.state.game.lastMove && b.state.game.lastMove);
  assert.deepEqual(a.state.game, move(game, from, to, die));
  assert.deepEqual(b.state.game, a.state.game);

  b.socket.disconnect();
  await until(() => a.state.status === 'paused');
  assert.equal(b.state.status, 'reconnecting');
  assert.ok((await outsider.send('enter', { code, resumeToken: b.state.players[1].id })).error);
  assert.ok((await a.send('action', { ...original, revision: a.state.revision })).error);
  b.socket.connect();
  await until(() => a.state.status === 'playing' && b.state.status === 'playing');
  assert.deepEqual(b.state.game, a.state.game);
  assert.equal(b.state.seat, 1);
  a.match.close();
  await until(() => b.state.status === 'finished');
  assert.equal(b.state.reason, 'left');
  assert.equal(b.state.winner, 1);
  assert.deepEqual([...a.errors, ...b.errors], []);
  assert.equal(b.socket.listeners('backgammon:state').length, 0);
  assert.ok((await outsider.send('enter', { code, mode: 'join' })).error);
});

test('both players see identical boards and the final bear-off, with no client control over dice', async (t) => {
  let die = 0;
  const { client } = await setup(t, { rollDie: () => [5, 3][die++ % 2] });
  const pair = await Promise.all([client('a'), client('b')]);
  await pair[0].start('quick');
  await pair[1].start('quick');
  await until(() => pair[0].state.status === 'playing');
  for (let count = 0; count < 200 && pair[0].state.status === 'playing'; count++) {
    const { code, game, revision } = pair[0].state;
    const action =
      game.phase === 'move'
        ? { type: 'move', ...legalMoves(game)[0] }
        : { type: 'roll', dice: [6, 6], winner: 1 };
    const updates = pair.map((p) => once(p.socket, 'backgammon:state'));
    const ack = await pair[game.turn].send('action', { code, revision, ...action });
    assert.ok(ack.success, ack.error);
    await Promise.all(updates);
    assert.deepEqual(pair[0].state.game, pair[1].state.game);
    assert.deepEqual(pair[0].state.game.dice, [5, 3]);
  }
  for (const p of pair) {
    assert.equal(p.state.status, 'finished');
    assert.equal(p.state.reason, 'won');
    assert.equal(p.state.winner, 0);
    assert.equal(p.state.game.off[0], 15);
  }
});

test('guest quick play is separate from private invites and disconnect awards a win after grace', async (t) => {
  const { client } = await setup(t, { graceMs: 80 });
  const [a, b, c] = await Promise.all([client(), client(), client()]);
  await a.start('host');
  await b.start('quick');
  assert.notEqual(b.state.code, a.state.code);
  assert.ok((await c.send('enter', { mode: 'join', code: b.state.code })).error);
  await c.start('quick');
  assert.equal(c.state.code, b.state.code);
  assert.equal(a.state.status, 'waiting');
  c.socket.disconnect();
  await until(() => b.state.status === 'finished');
  assert.equal(b.state.reason, 'timeout');
  assert.equal(b.state.winner, 0);
  c.socket.connect();
  await until(() => c.errors.length);
  assert.match(c.errors[0], /seat/i);
  a.match.close();
});

test('video requires a current signed account on the exact playing socket and expires when play stops', async (t) => {
  const inactive = [];
  const { client, service } = await setup(t, { onInactive: (code) => inactive.push(code) });
  const [a, b, duplicate] = await Promise.all([client('a'), client('b'), client('a')]);
  await a.start('host');
  const { code } = a.state;
  const verified = { auth: { accountId: 'a' }, expiresAt: Date.now() + 60_000 };
  a.peer().data.socialAuth = duplicate.peer().data.socialAuth = verified;
  assert.equal(service.liveAccount(a.peer(), code), null);
  assert.ok((await duplicate.send('enter', { mode: 'join', code })).error);
  await b.start('join', code);
  assert.equal(service.liveAccount(a.peer(), code), 'a');
  assert.equal(service.liveAccount(duplicate.peer(), code), null);
  assert.equal(service.liveAccount(a.peer(), 'another'), null);
  assert.equal(service.liveAccount(a.peer(), code, verified.expiresAt), null);
  assert.equal(service.liveAccount(b.peer(), code), null);
  b.peer().data.socialAuth = verified;
  assert.equal(service.liveAccount(b.peer(), code), null);
  b.match.close();
  await until(() => a.state.status === 'finished');
  assert.equal(service.liveAccount(a.peer(), code), null);
  assert.deepEqual(inactive, [code]);
});
