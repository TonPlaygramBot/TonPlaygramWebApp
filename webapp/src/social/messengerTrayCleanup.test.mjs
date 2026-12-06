import test from 'node:test';
import assert from 'node:assert/strict';
import { subscribeMessengerTrayCleanup } from './messengerTrayCleanup.mjs';

const room = 'friend-call-12345678-1234-1234-1234-123456789abc';
const sibling = 'friend-call-12345678-1234-1234-1234-123456789def';
const tag = 'tpg-messenger-call:' + room;
const tick = () => new Promise((resolve) => setImmediate(resolve));

function fixture({ enabled = true, native = true, platform = 'android', appId = 'com.tonplaygram.messenger', list } = {}) {
  const handlers = new Map(), removed = [];
  let lookups = 0;
  const stop = subscribeMessengerTrayCleanup({
    enabled,
    capacitor: { isNativePlatform: () => native, getPlatform: () => platform },
    app: { getInfo: async () => ({ id: appId }) },
    socket: { on: (name, cb) => handlers.set(name, cb), off: (name) => handlers.delete(name) },
    push: {
      getDeliveredNotifications: async () => {
        lookups++;
        return list ? list() : { notifications: [
          { id: 0, tag }, { id: 0, tag: 'tpg-messenger-call:' + sibling },
          { id: 1, tag: 'friend-request', data: { roomId: room } },
          { id: 2, tag: null }, null
        ] };
      },
      removeDeliveredNotifications: async (params) => { removed.push(params); }
    }
  });
  return { stop, removed, lookups: () => lookups, handlers, emit: (event, payload) => handlers.get(event)?.(payload) };
}

test('signed cancellation/expiry and answered elsewhere clear only the exact Android tag', async () => {
  for (const event of ['friendCall:ended', 'friendCall:accepted']) {
    const f = fixture();
    await tick();
    f.emit(event, { roomId: room });
    await tick();
    assert.deepEqual(f.removed, [{ notifications: [{ id: 0, tag }] }]);
    f.stop();
    assert.equal(f.handlers.size, 0);
  }
});

test('no cleanup for malformed room IDs or when disabled, browser, iOS or main-app package', async () => {
  for (const options of [{ enabled: false }, { native: false }, { platform: 'ios' }, { appId: 'com.tonplaygram' }, {}]) {
    const f = fixture(options);
    await tick();
    f.emit('friendCall:ended', { roomId: options.appId || options.platform || 'bad-room' });
    await tick();
    assert.equal(f.lookups(), 0);
    assert.equal(f.removed.length, 0);
    f.stop();
  }
});

test('disconnect or teardown invalidates pending delivery list; no cross-session cancellation', async () => {
  for (const reset of ['disconnect', 'social:authentication-required', 'stop']) {
    let release;
    const list = new Promise((resolve) => { release = resolve; });
    const f = fixture({ list: () => list });
    await tick();
    f.emit('friendCall:ended', { roomId: room });
    if (reset === 'stop') f.stop();
    else f.emit(reset);
    release({ notifications: [{ id: 0, tag }] });
    await tick();
    assert.equal(f.removed.length, 0);
    f.stop();
  }
});
