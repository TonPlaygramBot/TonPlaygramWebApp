import test from 'node:test';
import assert from 'node:assert/strict';
import { createTableTennisRoyal } from '../bot/services/tabletennisRoyal.js';
import {
  reserveTableTennisStake,
  settleTableTennisStake
} from '../bot/services/tabletennisStake.js';
import {
  createMemoryUser,
  findMemoryUser
} from '../bot/utils/memoryUserStore.js';
import { validateSeatTableRequest } from '../bot/config/onlineGamePolicy.js';
import { updateTableTennisCareer } from '../bot/services/tabletennisCareer.js';
import { careerDrill } from '../shared/tabletennis/career.js';
import {
  createMatch,
  advance,
  setInput,
  neutralInput,
  awardPoint,
  initialScore
} from '../shared/tabletennis/engine.js';
process.env.MONGO_URI = 'memory';
const user = (id, balance = 1000) =>
  createMemoryUser({ accountId: id, tpcAccountNumber: id, balance });
const funds = (id) => findMemoryUser({ accountId: id }).balance;
const table = (id, accounts = ['a', 'b']) => ({
  id,
  players: accounts.map((id) => ({ id, tpcAccountNumber: id })),
  stake: 100,
  meta: { arena: 'dancingHall', format: 'set' },
  ready: new Set(accounts)
});
function fakeSocket(id, accountId) {
  const handlers = new Map();
  return {
    id,
    data: { playerId: accountId, auth: { accountId } },
    on: (event, handler) => handlers.set(event, handler),
    join() {},
    leave() {},
    emit(event, payload) {
      handlers.get(event)?.(payload);
    },
    request(event, payload = {}) {
      return new Promise((resolve) =>
        handlers.get(event)(
          { ...payload, accountId: payload.accountId ?? accountId },
          resolve
        )
      );
    }
  };
}

test('TableTennis queue validates court, format, player count and TPG token', () => {
  const base = {
    gameType: 'tabletennisroyal',
    maxPlayers: 2,
    stake: 100,
    matchMeta: {
      arena: 'dancingHall',
      format: 'set',
      token: 'TPG',
      mode: 'online'
    }
  };
  assert.equal(validateSeatTableRequest(base).ok, true);
  for (const patch of [
    { stake: 0 },
    { maxPlayers: 3 },
    { matchMeta: { ...base.matchMeta, arena: 'ice' } },
    { matchMeta: { ...base.matchMeta, token: 'TON' } },
    { matchMeta: { ...base.matchMeta, format: 'anything' } }
  ])
    assert.equal(validateSeatTableRequest({ ...base, ...patch }).ok, false);
});
test('Stake reservation, insufficiency, payout replay and refunds conserve balances', async () => {
  user('ledger-a');
  user('ledger-b');
  const t = table('ledger', ['ledger-a', 'ledger-b']);
  await reserveTableTennisStake(t);
  await reserveTableTennisStake(t);
  assert.equal(funds('ledger-a'), 900);
  assert.equal(funds('ledger-b'), 900);
  await assert.rejects(
    reserveTableTennisStake(table('duplicate', ['ledger-a', 'ledger-b'])),
    /active_match/
  );
  await assert.rejects(
    settleTableTennisStake('ledger', 'outsider'),
    /invalid_winner/
  );
  await settleTableTennisStake('ledger', 'ledger-a');
  await settleTableTennisStake('ledger', 'ledger-a');
  assert.equal(funds('ledger-a'), 1100);
  assert.equal(funds('ledger-b'), 900);
  user('poor', 50);
  const before = funds('ledger-a');
  await assert.rejects(
    reserveTableTennisStake(table('poor-match', ['ledger-a', 'poor'])),
    /insufficient/
  );
  assert.equal(funds('ledger-a'), before);
  assert.equal(funds('poor'), 50);
  const refund = table('refund', ['ledger-a', 'ledger-b']);
  await reserveTableTennisStake(refund);
  await settleTableTennisStake('refund');
  await settleTableTennisStake('refund');
  assert.equal(funds('ledger-a'), 1100);
  assert.equal(funds('ledger-b'), 900);
});
test('Two clients share authoritative tabletennis; outsiders, spoofed identities and replaced sockets cannot move', async () => {
  user('a');
  user('b');
  const t = table('room'),
    tables = new Map([[t.id, t]]);
  let clock = 100000;
  const service = createTableTennisRoyal({
    io: {},
    tableMap: tables,
    autoTick: false,
    now: () => clock
  });
  await service.prepare(t);
  const a = fakeSocket('s-a', 'a'),
    b = fakeSocket('s-b', 'b'),
    outsider = fakeSocket('s-x', 'x');
  [a, b, outsider].forEach(service.attach);
  assert.equal(
    (await outsider.request('tabletennisJoin', { tableId: t.id })).success,
    false
  );
  assert.equal(
    (await a.request('tabletennisJoin', { tableId: t.id, accountId: 'b' }))
      .success,
    false
  );
  assert.equal(
    (await a.request('tabletennisJoin', { tableId: t.id })).data.seat,
    0
  );
  assert.equal(
    (await b.request('tabletennisJoin', { tableId: t.id })).data.seat,
    1
  );
  await a.request('tabletennisInput', {
    tableId: t.id,
    input: { ...neutralInput(), swing: 1 },
    winner: 'a',
    score: { sets: [99, 0] }
  });
  for (let i = 0; i < 60; i++) {
    clock += 33;
    service.tick();
  }
  const sa = await a.request('tabletennisInput', {
      tableId: t.id,
      input: { ...neutralInput(), swing: 1 }
    }),
    sb = await b.request('tabletennisInput', {
      tableId: t.id,
      input: neutralInput()
    });
  assert.deepEqual(sa.data.state, sb.data.state);
  assert.equal(sa.data.state.config.ai, false);
  assert.ok(sa.data.state.time > 1.8);
  assert.equal(sa.data.state.config.gamesToWin, 2);
  assert.deepEqual(sa.data.state.score.games, [0, 0]);
  const replacement = fakeSocket('s-a-new', 'a');
  service.attach(replacement);
  await replacement.request('tabletennisJoin', { tableId: t.id });
  a.emit('disconnect');
  assert.equal(
    (
      await a.request('tabletennisInput', {
        tableId: t.id,
        input: neutralInput()
      })
    ).success,
    false
  );
  assert.equal(
    (
      await replacement.request('tabletennisInput', {
        tableId: t.id,
        input: neutralInput()
      })
    ).success,
    true
  );
  await replacement.request('tabletennisLeave', { tableId: t.id });
  await new Promise((r) => setImmediate(r));
  assert.equal(service.rooms.get(t.id).state.winner, 1);
  assert.equal(funds('a'), 900);
  assert.equal(funds('b'), 1100);
  await replacement.request('tabletennisLeave', { tableId: t.id });
  assert.equal(funds('b'), 1100);
  service.close();
});
test('Both absent clients get one refund and a lone connected player wins after grace', async () => {
  for (const id of ['abs-a', 'abs-b', 'stay-a', 'stay-b']) user(id);
  let clock = 200000;
  const t = table('absent', ['abs-a', 'abs-b']);
  const t2 = table('single', ['stay-a', 'stay-b']);
  const tables = new Map([
    [t.id, t],
    [t2.id, t2]
  ]);
  const service = createTableTennisRoyal({
    io: {},
    tableMap: tables,
    autoTick: false,
    now: () => clock
  });
  await service.prepare(t);
  await service.prepare(t2);
  const stay = fakeSocket('stay', 'stay-a');
  service.attach(stay);
  await stay.request('tabletennisJoin', { tableId: t2.id });
  clock += 61000;
  await stay.request('tabletennisInput', {
    tableId: t2.id,
    input: neutralInput()
  });
  service.tick();
  await new Promise((r) => setImmediate(r));
  service.tick();
  assert.equal(funds('abs-a'), 1000);
  assert.equal(funds('abs-b'), 1000);
  assert.equal(funds('stay-a'), 1100);
  assert.equal(funds('stay-b'), 900);
  service.close();
});
test('Cancellation while the stake transaction runs refunds both accounts', async () => {
  user('cancel-a');
  user('cancel-b');
  const t = table('cancel', ['cancel-a', 'cancel-b']);
  const tables = new Map([[t.id, t]]);
  const service = createTableTennisRoyal({
    io: {},
    tableMap: tables,
    autoTick: false,
    reserve: async (table) => {
      const r = await reserveTableTennisStake(table);
      table.players.pop();
      return r;
    }
  });
  await assert.rejects(service.prepare(t), /lobby_cancelled/);
  assert.equal(funds('cancel-a'), 1000);
  assert.equal(funds('cancel-b'), 1000);
  service.close();
});
test('Career unlocks tasks once, allows practice replays and awards only skill points', async () => {
  user('career');
  await assert.rejects(
    updateTableTennisCareer('career', 'start', { taskIndex: 1 }),
    /task_locked/
  );
  const start = await updateTableTennisCareer('career', 'start');
  assert.equal(start.taskIndex, 0);
  const { goal, attempts } = careerDrill(start.career, start.taskIndex);
  const report = {
    id: start.id,
    score: goal,
    attemptsUsed: goal,
    bestRally: 1
  };
  await assert.rejects(
    updateTableTennisCareer('other', 'finish', report),
    /not_active/
  );
  for (const invalid of [
    { id: start.id, won: true, rally: 8 },
    { ...report, score: goal + 1 },
    { ...report, attemptsUsed: goal - 1 },
    { ...report, attemptsUsed: attempts + 1 },
    { ...report, score: 0, attemptsUsed: 1 }
  ])
    await assert.rejects(
      updateTableTennisCareer('career', 'finish', invalid),
      /invalid_result/
    );

  const failed = await updateTableTennisCareer('career', 'finish', {
    ...report,
    score: 0,
    attemptsUsed: attempts
  });
  assert.equal(failed.wins, 0);
  const retry = await updateTableTennisCareer('career', 'start');
  assert.equal(retry.taskIndex, 0);
  const completed = { ...report, id: retry.id };
  const result = await updateTableTennisCareer('career', 'finish', completed);
  assert.equal(result.wins, 1);
  assert.equal(result.round, 1);
  assert.equal(result.losses, 1);
  assert.deepEqual(
    await updateTableTennisCareer('career', 'finish', completed),
    result
  );

  const replay = await updateTableTennisCareer('career', 'start', {
    taskIndex: 0
  });
  assert.equal(replay.taskIndex, 0);
  assert.deepEqual(
    await updateTableTennisCareer('career', 'finish', {
      ...report,
      id: replay.id
    }),
    result
  );
  const next = await updateTableTennisCareer('career', 'start');
  assert.equal(next.taskIndex, 1);
  assert.deepEqual(await updateTableTennisCareer('career', 'get'), result);
  assert.equal(
    (await updateTableTennisCareer('career', 'upgrade', { stat: 0 }))
      .upgrades[0],
    1
  );
  await assert.rejects(
    updateTableTennisCareer('career', 'upgrade', { stat: 1 }),
    /unavailable/
  );
  assert.equal(funds('career'), 1000);
});

test('completed online match settles once while final ball motion continues', async () => {
  let clock = 900000,
    settlements = 0;
  const t = table('terminal-motion', ['motion-a', 'motion-b']);
  const service = createTableTennisRoyal({
    io: {},
    tableMap: new Map([[t.id, t]]),
    autoTick: false,
    now: () => clock,
    reserve: async () => ({ accounts: ['motion-a', 'motion-b'] }),
    settle: async (id, winner) => {
      settlements++;
      return { status: 'finished', winner };
    }
  });
  await service.prepare(t);
  const r = service.rooms.get(t.id);
  r.loaded = [true, true];
  r.seen = [clock, clock];
  r.state = createMatch({ ai: false, gamesToWin: 1 });
  r.state.phase = 'rally';
  r.state.score.points = [10, 4];
  r.state.inputs.forEach((i) => (i.autoHit = false));
  Object.assign(r.state.ball, {
    last: 0,
    serve: false,
    bounces: 1,
    x: 0,
    y: 0.81,
    z: -0.7,
    vx: 0.2,
    vy: -2,
    vz: -0.3
  });
  clock += 40;
  service.tick();
  await new Promise((r) => setImmediate(r));
  assert.equal(r.state.phase, 'over');
  assert.equal(r.state.winner, 0);
  assert.equal(settlements, 1);
  const y = r.state.ball.y,
    score = structuredClone(r.state.score);
  clock += 40;
  service.tick();
  assert.ok(r.state.ball.y > y);
  assert.deepEqual(r.state.score, score);
  for (let i = 0; i < 100; i++) {
    clock += 100;
    service.tick();
  }
  assert.equal(settlements, 1);
  assert.equal(r.state.pointCount, 1);
  assert.deepEqual(r.state.score, score);
  service.close();
});
