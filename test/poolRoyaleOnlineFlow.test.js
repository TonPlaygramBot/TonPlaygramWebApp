import assert from 'node:assert/strict';
import { EventEmitter } from 'events';
import { setTimeout as delay } from 'timers/promises';
import { runPoolRoyaleOnlineFlow } from '../webapp/src/pages/Games/poolRoyaleOnlineFlow.js';
import { socket as realSocket } from '../webapp/src/utils/socket.js';

class MockSocket extends EventEmitter {
  constructor() {
    super();
    this.connected = true;
    this.seatRequests = [];
    this.leaveRequests = [];
    this.registerRequests = [];
    this.connectCalls = 0;
  }

  connect() {
    this.connectCalls += 1;
    this.connected = true;
    this.emit('connect');
  }

  emit(event, payload, cb) {
    if (event === 'register') {
      this.registerRequests.push(payload);
      if (typeof cb === 'function') cb({ success: true });
      return true;
    }
    if (event === 'seatTable') {
      this.seatRequests.push({ payload, cb });
      return true;
    }
    if (event === 'leaveLobby') {
      this.leaveRequests.push(payload);
      return true;
    }
    return super.emit(event, payload, cb);
  }
}

function createState() {
  const snapshot = {
    matchingError: '',
    matchStatus: '',
    matching: false,
    isSearching: false,
    matchPlayers: [],
    readyList: [],
    spinningPlayer: ''
  };
  return {
    snapshot,
    setMatchingError: (v) => {
      snapshot.matchingError = v;
    },
    setMatchStatus: (v) => {
      snapshot.matchStatus = v;
    },
    setMatching: (v) => {
      snapshot.matching = v;
    },
    setIsSearching: (v) => {
      snapshot.isSearching = v;
    },
    setMatchPlayers: (v) => {
      snapshot.matchPlayers = v;
    },
    setReadyList: (v) => {
      snapshot.readyList = v;
    },
    setSpinningPlayer: (v) => {
      snapshot.spinningPlayer = v;
    }
  };
}

function createRefs() {
  return {
    accountIdRef: { current: null },
    matchPlayersRef: { current: [] },
    pendingTableRef: { current: '' },
    cleanupRef: { current: () => {} },
    spinIntervalRef: { current: null },
    stakeDebitRef: { current: null },
    matchTimeoutRef: { current: null },
    seatTimeoutRef: { current: null }
  };
}

afterAll(() => {
  realSocket?.disconnect?.();
  realSocket?.close?.();
});

test('runPoolRoyaleOnlineFlow debits once and keeps stake for game start', async () => {
  const mockSocket = new MockSocket();
  const refs = createRefs();
  const state = createState();
  const addCalls = [];
  const started = [];

  const deps = {
    ensureAccountId: () => Promise.resolve('acct-1'),
    getAccountBalance: () => Promise.resolve({ balance: 200 }),
    addTransaction: (...args) => {
      addCalls.push(args);
      return Promise.resolve();
    },
    getTelegramId: () => 'tg-1',
    getTelegramFirstName: () => 'Alice',
    socket: mockSocket
  };

  await runPoolRoyaleOnlineFlow({
    stake: { token: 'TPG', amount: 100 },
    tableId: 'room-77',
    variant: 'uk',
    ballSet: 'american',
    playType: 'regular',
    mode: 'online',
    tableSize: 'medium',
    avatar: 'me.png',
    deps,
    state,
    refs,
    timeouts: { seat: 50, matchmaking: 200 },
    onGameStart: (payload) => started.push(payload)
  });

  assert.equal(mockSocket.seatRequests.length, 1);
  assert.equal(mockSocket.registerRequests.length, 1);
  assert.equal(mockSocket.registerRequests[0].tpcAccountId, 'acct-1');
  const seatPayload = mockSocket.seatRequests[0].payload;
  assert.equal(seatPayload.tpcAccountId, 'acct-1');
  assert.equal(seatPayload.ballSet, 'american');
  assert.equal(seatPayload.variant, 'uk');
  assert.equal(seatPayload.mode, 'online');
  assert.equal(seatPayload.tableSize, 'medium');
  assert.equal(seatPayload.playType, 'regular');
  assert.equal(seatPayload.tableId, 'room-77');
  assert.equal(seatPayload.ready, true);
  const seatCb = mockSocket.seatRequests[0].cb;
  seatCb({
    success: true,
    tableId: 'tbl-1',
    players: [
      { id: 'acct-1', name: 'Alice' },
      { id: 'acct-2', name: 'Bob' }
    ],
    ready: ['acct-1']
  });

  mockSocket.emit('gameStart', {
    tableId: 'tbl-1',
    players: [
      { id: 'acct-1', name: 'Alice' },
      { id: 'acct-2', name: 'Bob' }
    ],
    meta: {
      tableSize: '9ft',
      mode: 'online'
    }
  });

  await delay(0);

  assert.equal(addCalls.length, 1, 'should only debit once');
  assert.equal(addCalls[0][1], -100);
  assert.equal(addCalls[0][2], 'stake');
  assert.equal(started.length, 1);
  assert.equal(started[0].tableId, 'tbl-1');
  assert.equal(started[0].matchMeta?.tableSize, '9ft');
  assert.equal(refs.stakeDebitRef.current, null, 'stake cleared after start');
  assert.equal(
    mockSocket.leaveRequests.length,
    0,
    'starting a match must preserve the authoritative server seat'
  );
});

test('runPoolRoyaleOnlineFlow resumes from a persisted gameStart seat response', async () => {
  const mockSocket = new MockSocket();
  const refs = createRefs();
  const state = createState();
  const started = [];

  await runPoolRoyaleOnlineFlow({
    stake: { token: 'TPG', amount: 100 },
    variant: 'uk',
    ballSet: 'uk',
    playType: 'regular',
    mode: 'online',
    tableSize: '9ft',
    deps: {
      ensureAccountId: () => Promise.resolve('acct-resume'),
      getAccountBalance: () => Promise.resolve({ balance: 200 }),
      addTransaction: () => Promise.resolve(),
      getTelegramId: () => 'tg-resume',
      getTelegramFirstName: () => 'Resume',
      socket: mockSocket
    },
    state,
    refs,
    timeouts: { seat: 100, matchmaking: 200 },
    onGameStart: (payload) => started.push(payload)
  });

  mockSocket.seatRequests[0].cb({
    success: true,
    tableId: 'tbl-resume',
    started: true,
    players: [{ id: 'acct-resume' }, { id: 'acct-opponent' }],
    gameStart: {
      tableId: 'tbl-resume',
      players: [{ id: 'acct-resume' }, { id: 'acct-opponent' }],
      currentTurn: 'acct-opponent',
      meta: { variant: 'uk', tableSize: '9ft' }
    }
  });
  await delay(0);

  assert.equal(started.length, 1);
  assert.equal(started[0].tableId, 'tbl-resume');
  assert.equal(started[0].currentTurn, 'acct-opponent');
  assert.equal(mockSocket.leaveRequests.length, 0);
});

test('runPoolRoyaleOnlineFlow uses profile text while keeping the TPG number private', async () => {
  const mockSocket = new MockSocket();
  const refs = createRefs();
  const state = createState();

  await runPoolRoyaleOnlineFlow({
    stake: { token: 'TPG', amount: 100 },
    variant: 'uk',
    ballSet: 'uk',
    playType: 'regular',
    mode: 'online',
    tableSize: 'medium',
    avatar: 'alice.png',
    deps: {
      ensureAccountId: () => Promise.resolve('TPG-PRIVATE-42'),
      getAccountBalance: () => Promise.resolve({ balance: 200 }),
      addTransaction: () => Promise.resolve(),
      getTelegramId: () => 'telegram-private-id',
      getTelegramFirstName: () => 'Alice',
      getTelegramUsername: () => 'alice_pool',
      socket: mockSocket
    },
    state,
    refs,
    timeouts: { seat: 100, matchmaking: 100 }
  });

  const payload = mockSocket.seatRequests[0].payload;
  assert.equal(payload.tpcAccountNumber, 'TPG-PRIVATE-42');
  assert.equal(payload.playerName, 'alice_pool');
  assert.equal(payload.avatar, 'alice.png');
  assert.equal(payload.playerName.includes(payload.tpcAccountNumber), false);

  mockSocket.seatRequests[0].cb({ success: false, message: 'test cleanup' });
  await delay(0);
});

test('runPoolRoyaleOnlineFlow refunds when matchmaking times out', async () => {
  const mockSocket = new MockSocket();
  const refs = createRefs();
  const state = createState();
  const addCalls = [];

  const deps = {
    ensureAccountId: () => Promise.resolve('acct-9'),
    getAccountBalance: () => Promise.resolve({ balance: 200 }),
    addTransaction: (...args) => {
      addCalls.push(args);
      return Promise.resolve();
    },
    getTelegramId: () => 'tg-9',
    getTelegramFirstName: () => 'Alex',
    socket: mockSocket
  };

  await runPoolRoyaleOnlineFlow({
    stake: { token: 'TPG', amount: 75 },
    tableId: 'room-timeout',
    variant: 'uk',
    ballSet: 'uk',
    playType: 'regular',
    mode: 'online',
    tableSize: 'medium',
    avatar: 'me.png',
    deps,
    state,
    refs,
    timeouts: { seat: 50, matchmaking: 80 }
  });

  assert.equal(mockSocket.seatRequests.length, 1);
  const seatCb = mockSocket.seatRequests[0].cb;
  assert.equal(mockSocket.seatRequests[0].payload.tableId, 'room-timeout');
  seatCb({ success: true, tableId: 'tbl-timeout', players: [], ready: [] });

  await delay(120);

  assert.equal(addCalls.length, 2, 'should debit then refund');
  assert.equal(addCalls[0][1], -75);
  assert.equal(addCalls[1][1], 75);
  assert.equal(addCalls[1][2], 'stake_refund');
  assert.ok(state.snapshot.matchingError.includes('timed out'));
  assert.equal(refs.pendingTableRef.current, '');
});

test('runPoolRoyaleOnlineFlow reconnects socket before seating table', async () => {
  const mockSocket = new MockSocket();
  mockSocket.connected = false;
  const refs = createRefs();
  const state = createState();
  const addCalls = [];

  const deps = {
    ensureAccountId: () => Promise.resolve('acct-3'),
    getAccountBalance: () => Promise.resolve({ balance: 200 }),
    addTransaction: (...args) => {
      addCalls.push(args);
      return Promise.resolve();
    },
    getTelegramId: () => 'tg-3',
    getTelegramFirstName: () => 'Chris',
    socket: mockSocket
  };

  await runPoolRoyaleOnlineFlow({
    stake: { token: 'TPG', amount: 100 },
    variant: 'uk',
    ballSet: 'uk',
    playType: 'regular',
    mode: 'online',
    tableSize: 'medium',
    avatar: 'me.png',
    deps,
    state,
    refs,
    timeouts: { seat: 50, matchmaking: 100, socketConnect: 50 }
  });

  assert.equal(mockSocket.connectCalls, 1);
  assert.equal(mockSocket.registerRequests.length, 1);
  assert.equal(mockSocket.registerRequests[0].tpcAccountId, 'acct-3');
  assert.equal(
    mockSocket.seatRequests.length,
    1,
    'should proceed after reconnecting'
  );
  mockSocket.seatRequests[0].cb({ success: false, message: 'busy' });
  await delay(0);
  assert.equal(addCalls[0][2], 'stake');
});

test('runPoolRoyaleOnlineFlow tolerates transient socket connect errors on mobile', async () => {
  class FlakyConnectSocket extends MockSocket {
    connect() {
      this.connectCalls += 1;
      this.connected = false;
      setTimeout(
        () => this.emit('connect_error', new Error('temporary network dip')),
        5
      );
      setTimeout(() => {
        this.connected = true;
        this.emit('connect');
      }, 15);
    }
  }

  const mockSocket = new FlakyConnectSocket();
  mockSocket.connected = false;
  const refs = createRefs();
  const state = createState();
  const addCalls = [];

  const deps = {
    ensureAccountId: () => Promise.resolve('acct-4'),
    getAccountBalance: () => Promise.resolve({ balance: 200 }),
    addTransaction: (...args) => {
      addCalls.push(args);
      return Promise.resolve();
    },
    getTelegramId: () => 'tg-4',
    getTelegramFirstName: () => 'Dina',
    socket: mockSocket
  };

  await runPoolRoyaleOnlineFlow({
    stake: { token: 'TPG', amount: 100 },
    variant: 'uk',
    ballSet: 'uk',
    playType: 'regular',
    mode: 'online',
    tableSize: 'medium',
    avatar: 'me.png',
    deps,
    state,
    refs,
    timeouts: { seat: 50, matchmaking: 100, socketConnect: 60 }
  });

  assert.equal(mockSocket.connectCalls, 1);
  assert.equal(mockSocket.registerRequests.length, 1);
  assert.equal(mockSocket.registerRequests[0].tpcAccountId, 'acct-4');
  assert.equal(
    mockSocket.seatRequests.length,
    1,
    'should keep waiting after temporary connect error'
  );
  mockSocket.seatRequests[0].cb({ success: false, message: 'busy' });
  await delay(0);
  assert.equal(state.snapshot.matchingError, 'busy');
  assert.equal(addCalls[0][2], 'stake');
});

test('runPoolRoyaleOnlineFlow restores the same seat after a mobile reconnect', async () => {
  const mockSocket = new MockSocket();
  const refs = createRefs();
  const state = createState();
  const addCalls = [];
  const started = [];

  await runPoolRoyaleOnlineFlow({
    stake: { token: 'TPG', amount: 100 },
    variant: 'uk',
    ballSet: 'uk',
    playType: 'regular',
    mode: 'online',
    tableSize: '9ft',
    deps: {
      ensureAccountId: () => Promise.resolve('acct-mobile'),
      getAccountBalance: () => Promise.resolve({ balance: 200 }),
      addTransaction: (...args) => {
        addCalls.push(args);
        return Promise.resolve();
      },
      getTelegramId: () => 'tg-mobile',
      getTelegramFirstName: () => 'Mobile',
      socket: mockSocket
    },
    state,
    refs,
    timeouts: { seat: 100, matchmaking: 500, register: 50 },
    onGameStart: (payload) => started.push(payload)
  });

  mockSocket.seatRequests[0].cb({
    success: true,
    tableId: 'tbl-mobile',
    players: [{ id: 'acct-mobile' }],
    ready: ['acct-mobile']
  });
  mockSocket.connected = false;
  mockSocket.emit('disconnect', 'transport close');
  assert.ok(state.snapshot.matchStatus.includes('Restoring'));

  mockSocket.connected = true;
  mockSocket.emit('connect');
  await delay(0);

  assert.equal(mockSocket.registerRequests.length, 2);
  assert.equal(mockSocket.seatRequests.length, 2);
  assert.equal(mockSocket.seatRequests[1].payload.tableId, 'tbl-mobile');
  assert.equal(mockSocket.seatRequests[1].payload.poolSeatRecovery, true);
  assert.equal(addCalls.length, 1, 'reconnect must not debit the stake twice');

  mockSocket.seatRequests[1].cb({
    success: true,
    tableId: 'tbl-mobile',
    started: false,
    players: [{ id: 'acct-mobile' }, { id: 'acct-opponent' }],
    ready: ['acct-mobile', 'acct-opponent']
  });
  mockSocket.emit('gameStart', {
    tableId: 'tbl-mobile',
    players: [{ id: 'acct-mobile' }, { id: 'acct-opponent' }]
  });
  await delay(0);

  assert.equal(started.length, 1);
  assert.equal(addCalls.length, 1);
  assert.equal(mockSocket.leaveRequests.length, 0);
});

test('runPoolRoyaleOnlineFlow tolerates null lobby players and accountId-only entries', async () => {
  const mockSocket = new MockSocket();
  const refs = createRefs();
  const state = createState();
  const started = [];

  const deps = {
    ensureAccountId: () => Promise.resolve('acct-20'),
    getAccountBalance: () => Promise.resolve({ balance: 200 }),
    addTransaction: () => Promise.resolve(),
    getTelegramId: () => 'tg-20',
    getTelegramFirstName: () => 'Mira',
    socket: mockSocket
  };

  await runPoolRoyaleOnlineFlow({
    stake: { token: 'TPG', amount: 50 },
    variant: 'uk',
    ballSet: 'uk',
    playType: 'regular',
    mode: 'online',
    tableSize: 'medium',
    avatar: 'me.png',
    deps,
    state,
    refs,
    timeouts: { seat: 50, matchmaking: 120 },
    onGameStart: (payload) => started.push(payload)
  });

  assert.equal(mockSocket.seatRequests.length, 1);
  mockSocket.seatRequests[0].cb({
    success: true,
    tableId: 'tbl-null-safe',
    players: [null, { accountId: 'acct-30', name: 'Opponent' }],
    ready: []
  });

  mockSocket.emit('lobbyUpdate', {
    tableId: 'tbl-null-safe',
    players: [null, { accountId: 'acct-30', name: 'Opponent' }]
  });

  mockSocket.emit('gameStart', {
    tableId: 'tbl-null-safe',
    players: [null, { accountId: 'acct-30', name: 'Opponent' }]
  });

  await delay(0);

  assert.equal(started.length, 1);
  assert.equal(state.snapshot.matchStatus, '');
  assert.equal(state.snapshot.matchingError, '');
});

test('runPoolRoyaleOnlineFlow refunds if register ack fails', async () => {
  class RejectRegisterSocket extends MockSocket {
    emit(event, payload, cb) {
      if (event === 'register') {
        this.registerRequests.push(payload);
        if (typeof cb === 'function')
          cb({ success: false, error: 'register_failed' });
        return true;
      }
      return super.emit(event, payload, cb);
    }
  }

  const mockSocket = new RejectRegisterSocket();
  const refs = createRefs();
  const state = createState();
  const addCalls = [];

  const deps = {
    ensureAccountId: () => Promise.resolve('acct-12'),
    getAccountBalance: () => Promise.resolve({ balance: 200 }),
    addTransaction: (...args) => {
      addCalls.push(args);
      return Promise.resolve();
    },
    getTelegramId: () => 'tg-12',
    getTelegramFirstName: () => 'Elena',
    socket: mockSocket
  };

  await runPoolRoyaleOnlineFlow({
    stake: { token: 'TPG', amount: 100 },
    variant: 'uk',
    ballSet: 'uk',
    playType: 'regular',
    mode: 'online',
    tableSize: 'medium',
    avatar: 'me.png',
    deps,
    state,
    refs,
    timeouts: { seat: 50, matchmaking: 100, register: 40 }
  });

  assert.equal(mockSocket.registerRequests.length, 3);
  assert.equal(mockSocket.seatRequests.length, 0);
  assert.equal(
    addCalls.length,
    2,
    'should debit then refund when register ack fails'
  );
  assert.equal(addCalls[1][2], 'stake_refund');
  assert.ok(state.snapshot.matchingError.includes('online session'));
});

test('runPoolRoyaleOnlineFlow retries register after transient ack failure', async () => {
  class FlakyRegisterSocket extends MockSocket {
    emit(event, payload, cb) {
      if (event === 'register') {
        this.registerRequests.push(payload);
        const attempt = this.registerRequests.length;
        if (typeof cb === 'function') {
          cb(
            attempt === 1
              ? { success: false, error: 'temporary_failure' }
              : { success: true }
          );
        }
        return true;
      }
      return super.emit(event, payload, cb);
    }
  }

  const mockSocket = new FlakyRegisterSocket();
  const refs = createRefs();
  const state = createState();

  await runPoolRoyaleOnlineFlow({
    stake: { token: 'TPG', amount: 100 },
    variant: 'uk',
    ballSet: 'uk',
    playType: 'regular',
    mode: 'online',
    tableSize: 'medium',
    avatar: 'me.png',
    deps: {
      ensureAccountId: () => Promise.resolve('acct-17'),
      getAccountBalance: () => Promise.resolve({ balance: 200 }),
      addTransaction: () => Promise.resolve(),
      getTelegramId: () => 'tg-17',
      getTelegramFirstName: () => 'Nora',
      socket: mockSocket
    },
    state,
    refs,
    timeouts: { seat: 50, matchmaking: 100, register: 40 }
  });

  assert.equal(
    mockSocket.registerRequests.length,
    2,
    'should retry register once after transient failure'
  );
  assert.equal(
    mockSocket.seatRequests.length,
    1,
    'should continue to seat after register retry succeeds'
  );
});

test('runPoolRoyaleOnlineFlow retries seat after identity mismatch and starts match', async () => {
  const mockSocket = new MockSocket();
  const refs = createRefs();
  const state = createState();
  const addCalls = [];
  const started = [];

  const deps = {
    ensureAccountId: () => Promise.resolve('acct-22'),
    getAccountBalance: () => Promise.resolve({ balance: 200 }),
    addTransaction: (...args) => {
      addCalls.push(args);
      return Promise.resolve();
    },
    getTelegramId: () => null,
    getTelegramFirstName: () => '',
    socket: mockSocket
  };

  await runPoolRoyaleOnlineFlow({
    stake: { token: 'TPG', amount: 100 },
    variant: 'uk',
    ballSet: 'uk',
    playType: 'regular',
    mode: 'online',
    tableSize: '9ft',
    avatar: 'me.png',
    deps,
    state,
    refs,
    timeouts: { seat: 50, matchmaking: 200, register: 60 },
    onGameStart: (payload) => started.push(payload)
  });

  assert.equal(mockSocket.seatRequests.length, 1);
  mockSocket.seatRequests[0].cb({ success: false, error: 'identity_mismatch' });
  await delay(750);

  assert.equal(
    mockSocket.registerRequests.length,
    2,
    'identity mismatch should trigger register retry'
  );
  assert.equal(
    mockSocket.seatRequests.length,
    2,
    'identity mismatch should trigger seat retry'
  );

  mockSocket.seatRequests[1].cb({
    success: true,
    tableId: 'tbl-identity',
    players: [
      { id: 'acct-22', name: 'TPG acct-22' },
      { id: 'acct-23', name: 'TPG acct-23' }
    ],
    ready: ['acct-22']
  });
  mockSocket.emit('gameStart', {
    tableId: 'tbl-identity',
    players: [
      { id: 'acct-22', name: 'TPG acct-22' },
      { id: 'acct-23', name: 'TPG acct-23' }
    ],
    currentTurn: 'acct-22'
  });
  await delay(0);

  assert.equal(started.length, 1);
  assert.equal(
    addCalls.length,
    1,
    'stake should remain debited when match starts'
  );
  assert.equal(state.snapshot.matchingError, '');
});

test('Pool quick match waits past the server rate limit and both players enter one table', async () => {
  const clients = [new MockSocket(), new MockSocket()];
  const refs = clients.map(createRefs);
  const started = [];
  const debits = [];
  for (const [index, client] of clients.entries()) {
    await runPoolRoyaleOnlineFlow({
      stake: { token: 'TPG', amount: 100 },
      mode: 'online',
      variant: 'uk',
      playType: 'regular',
      deps: {
        ensureAccountId: async () => String(index + 1),
        getAccountBalance: async () => ({ balance: 100 }),
        getTelegramId: () => 'tg',
        addTransaction: async (...args) => debits.push(args),
        socket: client
      },
      state: createState(),
      refs: refs[index],
      timeouts: { seat: 250, matchmaking: 4000 },
      onGameStart: (payload) => started.push(payload)
    });
  }
  const first = clients[0].seatRequests[0];
  const rateLimited = clients[1].seatRequests[0];
  assert.equal(first.payload.tableId, undefined);
  assert.equal(rateLimited.payload.tableId, undefined);
  assert.equal(first.payload.ready, true);
  assert.equal(rateLimited.payload.ready, true);
  const serverTableId = 'pool-shared-table';
  const roster = [{ id: '1' }, { id: '2' }];
  first.cb({ success: true, tableId: serverTableId, players: roster.slice(0, 1) });
  const rejectedAt = performance.now();
  rateLimited.cb({ success: false, error: 'rate_limited' });
  await delay(550);
  assert.equal(clients[1].seatRequests.length, 1, 'retry must follow the 500 ms server cooldown');
  await delay(200);
  assert.equal(clients[1].seatRequests.length, 2);
  assert.ok(performance.now() - rejectedAt >= 500);
  const retry = clients[1].seatRequests[1];
  retry.cb({ success: true, tableId: serverTableId, players: roster });

  for (const client of clients) {
    const packet = { tableId: serverTableId, players: roster, currentTurn: '2' };
    client.emit('gameStart', packet);
    client.emit('gameStarted', packet);
    assert.equal(client.leaveRequests.length, 0);
  }
  assert.deepEqual(started.map((payload) => payload.accountId), ['1', '2']);
  assert.ok(started.every((payload) => payload.tableId === serverTableId && payload.currentTurn === '2'));
  assert.deepEqual(debits.map((call) => call[1]), [-100, -100]);
});

test('Pool keeps the stake pending if the second seat acknowledgement is lost', async () => {
  const client = new MockSocket();
  const refs = createRefs();
  const state = createState();
  const amounts = [];
  await runPoolRoyaleOnlineFlow({
    stake: { token: 'TPG', amount: 100 },
    variant: 'uk',
    playType: 'regular',
    mode: 'online',
    deps: {
      ensureAccountId: async () => 'retry-account',
      getAccountBalance: async () => ({ balance: 100 }),
      getTelegramId: () => 'tg',
      addTransaction: async (_, amount) => amounts.push(amount),
      socket: client
    },
    state,
    refs,
    timeouts: { seat: 30 }
  });
  client.seatRequests[0].cb({ success: false, error: 'rate_limited' });
  await delay(800);
  assert.equal(client.seatRequests.length, 2);
  assert.equal(state.snapshot.matching, true);
  assert.match(state.snapshot.matchingError, /has not been refunded/);
  assert.deepEqual(amounts, [-100]);
  assert.equal(refs.seatTimeoutRef.current, null);
  await refs.cleanupRef.current();
  assert.deepEqual(amounts, [-100], 'manual cleanup cannot refund an unresolved seat');
});


test('Pool does not refund an uncertain reconnect and replays the same started match once', async () => {
  const client = new MockSocket();
  const refs = createRefs();
  const state = createState();
  const amounts = [];
  const starts = [];
  const input = {
    stake: { token: 'TPG', amount: 100 },
    variant: 'uk',
    mode: 'online',
    deps: {
      ensureAccountId: async () => 'recovery-account',
      getAccountBalance: async () => ({ balance: 100 }),
      getTelegramId: () => 'tg',
      addTransaction: async (_, amount) => amounts.push(amount),
      socket: client
    },
    state,
    refs,
    timeouts: { seat: 30, matchmaking: 60, register: 4 },
    onGameStart: (payload) => starts.push(payload)
  };
  await runPoolRoyaleOnlineFlow(input);
  client.seatRequests[0].cb({ success: true, tableId: 'pool-original', started: false });
  client.connected = false;
  client.emit('disconnect');
  const emit = client.emit.bind(client);
  client.emit = (event, payload, cb) => event === 'register'
    ? cb({ success: false })
    : emit(event, payload, cb);
  client.connected = true;
  client.emit('connect');
  await delay(540);
  assert.match(state.snapshot.matchingError, /has not been refunded/);
  assert.deepEqual(amounts, [-100]);
  assert.equal(client.seatRequests.length, 1);

  client.emit = emit;
  client.connected = false;
  client.emit('disconnect');
  client.connected = true;
  client.emit('connect');
  await delay(50);
  assert.equal(client.seatRequests[1].payload.poolSeatRecovery, true);
  assert.equal(client.seatRequests[1].payload.tableId, 'pool-original');
  assert.deepEqual(amounts, [-100], 'lost recovery ACK is still not proof of cancellation');

  const gameStart = { tableId: 'pool-original', players: [{ id: 'recovery-account' }, { id: 'other' }] };
  client.seatRequests[1].cb({ success: true, tableId: 'pool-original', started: true, gameStart });
  client.emit('gameStarted', gameStart);
  await delay(70);
  assert.equal(starts.length, 1);
  assert.deepEqual(amounts, [-100]);
  assert.equal(refs.stakeDebitRef.current, null);
});


test('a second mobile reconnect supersedes an unfinished register acknowledgement', async () => {
  class DelayedReconnectSocket extends MockSocket {
    registerReplies = [];
    deferRegister = false;
    emit(event, payload, cb) {
      if (event === 'register' && this.deferRegister) {
        this.registerRequests.push(payload);
        this.registerReplies.push(cb);
        return true;
      }
      return super.emit(event, payload, cb);
    }
  }
  const socket = new DelayedReconnectSocket();
  const refs = createRefs();
  const debits = [], started = [];
  const state = createState();
  await runPoolRoyaleOnlineFlow({
    stake: { token: 'TPG', amount: 100 }, variant: 'uk', playType: 'regular', mode: 'online',
    deps: { ensureAccountId: async () => 'acct-flap', getAccountBalance: async () => ({balance: 200}),
      getTelegramId: () => 'tg-flap', addTransaction: async (...args) => { debits.push(args); }, socket },
    state, refs, onGameStart: packet => started.push(packet),
    timeouts: { seat: 600, matchmaking: 1200, register: 600 }
  });
  const tableId = 'tbl-flap';
  const roster = [{id:'acct-flap'},{id:'acct-other'}];
  socket.seatRequests[0].cb({success:true, tableId, started:false, players:[roster[0]]});
  socket.deferRegister = true;
  for (let index = 0; index < 2; index++) {
    socket.connected = false;
    socket.emit('disconnect', 'transport close');
    socket.connect();
  }
  try {
    assert.equal(socket.registerReplies.length, 2, 'new transport must register even while old ACK is pending');
    socket.registerReplies[1]({success:true});
    await delay(0);
    socket.registerReplies[0]({success:true});
    await delay(0);
    assert.equal(socket.seatRequests.length, 2, 'only the current transport may restore the seat');
    assert.equal(socket.seatRequests[1].payload.tableId, tableId);
    assert.equal(socket.seatRequests[1].payload.poolSeatRecovery, true);
    socket.seatRequests[1].cb({success:true, tableId, started:true, players:roster,
      gameStart:{tableId, players:roster, currentTurn:'acct-other'}});
    assert.equal(started.length, 1);
    assert.equal(debits.length, 1);
    assert.equal(socket.leaveRequests.length, 0);
  } finally {
    socket.registerReplies.forEach(reply => reply({success:false}));
    await refs.cleanupRef.current?.({preserveSeat:true});
  }
});
