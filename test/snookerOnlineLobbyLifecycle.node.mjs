import test from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { readFile } from 'node:fs/promises';

const source = await readFile(new URL('../webapp/src/pages/Games/snookerRoyalOnlineFlow.js', import.meta.url), 'utf8');
// The browser's identity, wallet API and Socket.IO instance are replaced by
// explicit deps supplied to every test; run the exact matchmaking module body.
const fixture = source.replace(/^import\s+[\s\S]*?\s+from\s+'[^']+';\n/gm, '');
const { runSnookerRoyalOnlineFlow } = await import(
  'data:text/javascript;base64,' + Buffer.from('const socket = null;\n' + fixture).toString('base64')
);

const defer = () => {
  let resolve;
  const promise = new Promise((done) => { resolve = done; });
  return { resolve, promise };
};

class FakeSocket extends EventEmitter {
  connected = true;
  sent = [];
  connect() { this.connected = true; super.emit('connect'); }
  emit(event, payload, ack) {
    this.sent.push([event, payload, ack]);
    if (event === 'register') ack({ success: true });
    return true;
  }
  server(event, payload) { super.emit(event, payload); }
  ackSeat(data) { this.sent.find(([event]) => event === 'seatTable')[2](data); }
  count(name) { return this.sent.filter(([event]) => name === event).length; }
}

function setup(deps = {}, timeouts = {}) {
  const socket = new FakeSocket();
  const ledger = [];
  const starts = [];
  const state = Object.fromEntries(
    ['MatchingError', 'MatchStatus', 'Matching', 'IsSearching', 'MatchPlayers', 'ReadyList', 'SpinningPlayer']
      .map((key) => ['set' + key, (v) => { state[key] = v; }])
  );
  const refs = Object.fromEntries(Object.entries({
    accountIdRef: null, matchPlayersRef: [], pendingTableRef: '', cleanupRef: () => {},
    spinIntervalRef: null, stakeDebitRef: null, matchTimeoutRef: null, seatTimeoutRef: null
  }).map(([k, current]) => [k, { current }]));
  const run = () => runSnookerRoyalOnlineFlow({
    stake: { amount: 100, token: 'TPG' }, mode: 'online', playType: 'regular',
    deps: {
      ensureAccountId: async () => 'qa-a', getAccountBalance: async () => ({ balance: 500 }),
      addTransaction: async (_, amount) => { ledger.push(amount); await deps.transaction?.(amount); },
      getTelegramId: () => '1', getTelegramFirstName: () => 'QA', getTelegramUsername: () => '',
      socket, ...deps
    },
    refs, state, onGameStart: (payload) => starts.push(payload),
    timeouts: { seat: 300, matchmaking: 300, socketConnect: 30, ...timeouts }
  });
  return { socket, state, ledger, refs, run, starts };
}

test('cancel during account lookup never reserves a stake or enters the queue', async () => {
  const account = defer();
  const f = setup({ ensureAccountId: () => account.promise });
  const pending = f.run();
  await f.refs.cleanupRef.current();
  account.resolve('qa-a');
  assert.equal((await pending).success, false);
  assert.deepEqual(f.ledger, []);
  assert.equal(f.socket.count('seatTable'), 0);
});

test('cancel during debit refunds the late debit exactly once without seating', async () => {
  const entered = defer();
  const debit = defer();
  const f = setup({ transaction: async (amount) => {
    if (amount < 0) { entered.resolve(); await debit.promise; }
  } });
  const pending = f.run();
  await entered.promise;
  await f.refs.cleanupRef.current();
  debit.resolve();
  assert.equal((await pending).success, false);
  assert.deepEqual(f.ledger, [-100, 100]);
  assert.equal(f.socket.count('seatTable'), 0);
});

test('two cancels and a late seat acknowledgement leave once and refund once', async () => {
  const refund = defer();
  const f = setup({ transaction: (amount) => amount > 0 ? refund.promise : undefined });
  assert.equal((await f.run()).success, true);
  const cancel = f.refs.cleanupRef.current;
  const first = cancel();
  await cancel();
  f.socket.ackSeat({ success: true, tableId: 'snookerroyale-2-room' });
  assert.equal(f.socket.count('leaveLobby'), 1);
  refund.resolve();
  await first;
  assert.deepEqual(f.ledger, [-100, 100]);
});

test('an unrecovered transport cannot infer that the match did not start and cannot refund', async () => {
  const f = setup({}, { matchmaking: 20 });
  await f.run();
  f.socket.ackSeat({ success: true, tableId: 'snookerroyale-2-room' });
  f.socket.connected = false;
  f.socket.server('disconnect');
  await new Promise((done) => setTimeout(done, 55));
  assert.deepEqual(f.ledger, [-100]);
  assert.equal(f.state.Matching, true);
  f.socket.connected = true;
  f.socket.server('connect');
  await new Promise((done) => setImmediate(done));
  const tableId = 'snookerroyale-2-room';
  const lastSeat = f.socket.sent.findLast(([event]) => event === 'seatTable');
  lastSeat[2]({ success: true, tableId, started: true, gameStart: { tableId, players: [{ id: 'qa-a' }, { id: 'qa-b' }] } });
  assert.equal(f.starts.length, 1);
  assert.deepEqual(f.ledger, [-100]);
});

test('started acknowledgement and legacy broadcasts navigate once without refund or leave', async () => {
  const f = setup();
  f.socket.connected = false; // exercise a synchronous connect event, too
  assert.equal((await f.run()).success, true);
  const tableId = 'snookerroyale-2-room';
  const payload = { tableId, players: [{ id: 'qa-a' }, { id: 'qa-b' }] };
  f.socket.ackSeat({ success: true, tableId, started: true, gameStart: payload });
  f.socket.server('gameStart', payload);
  f.socket.server('gameStarted', payload);
  await f.refs.cleanupRef.current();
  assert.equal(f.starts.length, 1);
  assert.deepEqual(f.ledger, [-100]);
  assert.equal(f.socket.count('leaveLobby'), 0);
});
