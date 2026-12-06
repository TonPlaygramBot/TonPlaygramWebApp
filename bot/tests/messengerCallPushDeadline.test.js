import test from 'node:test';
import assert from 'node:assert/strict';
import { createPushDispatcher } from '../services/pushNotificationService.js';
import { createPrivateCallStore } from '../services/privateCallStore.js';

function fixture({ enabled = true, auth = () => {} } = {}) {
  let time = 1_800_000_000_000;
  const store = createPrivateCallStore({ now: () => time });
  const call = store.create({ accountId: 'fixture-a' }, { accountId: 'fixture-b' }, 'video');
  const captured = [];
  const legacy = [];
  const apple = [];
  let authCount = 0;
  const advance = (ms) => { time += ms; };
  const send = createPushDispatcher({
    env: { MESSENGER_CALL_FCM_STAGING_ENABLED: enabled ? 'true' : undefined, FCM_V1_PROJECT_ID: 'fixture-staging' },
    now: () => time,
    getAccessToken: async () => { authCount++; auth({ advance, store, call }); return 'fixture-OAuth'; },
    request: async (url, options) => { captured.push({ url, options }); return { ok: true }; },
    sendLegacyAndroid: async (...args) => { legacy.push(args); return true; },
    sendApple: async (...args) => { apple.push(args); return true; }
  });
  const notification = { title: 'Incoming video call', body: 'A friend is calling' };
  const data = { type: 'friendCall', roomId: call.roomId, expiresAt: call.expiresAt, fromAccountId: 'must-not-leak' };
  const tokens = [{ platform: 'android', token: 'fixture-device' }];
  const ring = (fields = data) => send(tokens, notification, fields, {
    isRinging: () => store.get(call.roomId)?.state === 'ringing'
  });
  return { advance, ring, captured, authCount: () => authCount, data, send, legacy, apple, notification };
}

test('at 35s the room has 25s remaining, with absolute expiry and minimal metadata', async () => {
  const f = fixture();
  f.advance(35000);
  assert.equal(await f.ring(), 1);
  const envelope = JSON.parse(f.captured[0].options.body).message;
  assert.equal(envelope.android.ttl, '25s');
  assert.equal(envelope.android.notification.channel_id, 'incoming_calls');
  assert.equal(envelope.android.notification.tag, 'tpg-messenger-call:' + f.data.roomId);
  assert.deepEqual(envelope.data, { type: 'friendCall', roomId: f.data.roomId, expiresAt: String(f.data.expiresAt) });
});

test('OAuth delay spends the same window and TTL floors partial seconds', async () => {
  const f = fixture({ auth: ({ advance }) => advance(1420) });
  f.advance(35000);
  assert.equal(await f.ring(), 1);
  assert.equal(JSON.parse(f.captured[0].options.body).message.android.ttl, '23s');
});

test('past deadline, invalid metadata and expiry during OAuth never dispatch', async () => {
  const f = fixture({ auth: ({ advance }) => advance(25000) });
  assert.equal(await f.ring({ ...f.data, expiresAt: String(f.data.expiresAt) }), 0);
  assert.equal(await f.ring({ ...f.data, expiresAt: f.data.expiresAt + 1000 }), 0);
  assert.equal(await f.ring({ ...f.data, roomId: 'malformed' }), 0);
  assert.equal(f.authCount(), 0);
  f.advance(35000);
  assert.equal(await f.ring(), 0);
  assert.equal(f.authCount(), 1);
  assert.equal(await f.ring(), 0);
  assert.equal(f.authCount(), 1);
  assert.equal(f.captured.length, 0);
});

test('cancel or answer during OAuth does not dispatch a stale ring', async () => {
  for (const transition of ['end', 'accept']) {
    const f = fixture({ auth: ({ store, call }) => {
      if (transition === 'end') store.end(call.roomId, 'fixture-a');
      else store.accept(call.roomId, 'fixture-b');
    } });
    assert.equal(await f.ring(), 0);
    assert.equal(f.captured.length, 0);
  }
});

test('non-call data passes through unchanged and flag off does not acquire OAuth', async () => {
  for (const enabled of [true, false]) {
    const f = fixture({ enabled });
    const tokens = [{ platform: 'android', token: 'fixture-legacy' }, { platform: 'ios', token: 'fixture-apple' }];
    const data = { type: 'friendRequest', requestId: 'fixture-request', count: 2, nested: { unchanged: true } };
    assert.equal(await f.send(tokens, f.notification, data), 2);
    assert.equal(f.legacy[0][2], data);
    assert.equal(f.apple[0][2], data);
    if (!enabled) {
      assert.equal(await f.ring(), 1);
      assert.deepEqual(f.legacy[1][2], { type: 'friendCall', roomId: f.data.roomId, expiresAt: f.data.expiresAt });
    }
    assert.equal(f.authCount(), 0);
    assert.equal(f.captured.length, 0);
  }
});
