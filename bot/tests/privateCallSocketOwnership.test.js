import test from 'node:test';
import assert from 'node:assert/strict';
import { createHmac, timingSafeEqual } from 'node:crypto';
import { createPrivateCallStore } from '../services/privateCallStore.js';
import { registerFriendCallAccept } from '../services/privateCallAcceptance.js';
import { createSocialSocketRegistry } from '../services/socialSocketRegistry.js';

const signedFixture = (accountId) => createHmac('sha256', 'fixture-only').update(accountId).digest('hex');

function fixture(bindRecipientSocket) {
  let time = 5000;
  const now = () => time;
  const io = { sockets: { sockets: new Map() } };
  const store = createPrivateCallStore({ now, ringingMs: 60_000, bindRecipientSocket });
  const registry = createSocialSocketRegistry({
    io, now, setTimer: () => 1, clearTimer: () => {},
    async resolveUser({ initData }) {
      const [accountId, mac] = initData.split(':');
      const expected = Buffer.from(signedFixture(accountId));
      const actual = Buffer.from(mac || '');
      if (actual.length !== expected.length || !timingSafeEqual(actual, expected)) throw new Error('invalid synthetic session');
      return { auth: { accountId }, user: { accountId }, expiresAt: now() + 120_000 };
    }
  });
  function device(id, accountId, mac = signedFixture(accountId)) {
    const handlers = new Map();
    const events = [];
    const socket = {
      id, connected: true, data: {}, handshake: { headers: {}, auth: { initData: accountId + ':' + mac } },
      on: (event, handler) => handlers.set(event, handler),
      emit: (event, payload) => events.push({ event, payload })
    };
    io.sockets.sockets.set(id, socket);
    registerFriendCallAccept(socket, {
      privateCalls: store, requireSocialSocket: registry.requireUser,
      emitSocialEvent: registry.emit, bindPrivateCallRecipientSocket: bindRecipientSocket
    });
    return { id, events, socket, accept: (roomId) => new Promise((resolve) => handlers.get('friendCall:accept')({ roomId }, resolve)) };
  }
  return {
    store, device, authenticate: registry.authenticate, advance: (ms) => { time += ms; },
    call: () => store.create({ accountId: 'caller' }, { accountId: 'recipient' }, 'video')
  };
}

test('two verified recipient devices answer once; only winning socket may join and retry', async () => {
  const f = fixture(true);
  const a = f.device('device-a', 'recipient'), b = f.device('device-b', 'recipient');
  const c = f.device('caller-device', 'caller');
  await Promise.all([a, b, c].map((d) => f.authenticate(d.socket)));
  const { roomId } = f.call();
  const receipts = await Promise.all([a.accept(roomId), b.accept(roomId)]);
  assert.equal(receipts.filter((x) => x.success).length, 1);
  const winner = receipts[0].success ? a : b;
  const sibling = winner === a ? b : a;
  assert.equal((await winner.accept(roomId)).success, true);
  assert.equal(c.events.filter((x) => x.event === 'friendCall:accepted').length, 1);
  assert.deepEqual(c.events[0].payload, { roomId });
  assert.equal(f.store.canJoin(roomId, 'caller', c.id), true);
  assert.equal(f.store.canJoin(roomId, 'recipient', winner.id), true);
  assert.equal(f.store.canJoin(roomId, 'recipient', sibling.id), false);
  assert.equal(f.store.end(roomId, 'recipient', 'ended', sibling.id), false);
  assert.equal(f.store.endForRecipientSocket('recipient', sibling.id), false);
  assert.equal(f.store.endForRecipientSocket('recipient', winner.id), true);
  assert.equal(f.store.get(roomId), null);
});

test('unverified, uninvolved or expired invitations cannot change room state', async () => {
  const f = fixture(true);
  const receipt = f.device('recipient-phone', 'recipient');
  const rejected = f.device('bad-fixture', 'recipient', 'invalid');
  const unrelated = f.device('other-phone', 'other-account');
  const { roomId } = f.call();
  assert.equal((await rejected.accept(roomId)).success, false);
  assert.equal((await unrelated.accept(roomId)).success, false);
  assert.equal(f.store.get(roomId).state, 'ringing');
  f.advance(60_000);
  assert.equal((await receipt.accept(roomId)).success, false);
  assert.equal(f.store.get(roomId), null);
});

test('flag-off retains existing user-based joins and repeat accepts', async () => {
  const f = fixture(false);
  const a = f.device('device-a', 'recipient'), b = f.device('device-b', 'recipient');
  const { roomId } = f.call();
  assert.equal((await a.accept(roomId)).success, true);
  assert.equal((await b.accept(roomId)).success, true);
  assert.equal(f.store.canJoin(roomId, 'recipient', b.id), true);
  assert.equal(f.store.endForRecipientSocket('recipient', a.id), false);
});
