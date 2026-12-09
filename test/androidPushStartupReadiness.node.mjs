import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import vm from 'node:vm';

const hook = readFileSync(new URL('../webapp/src/hooks/useNativePushNotifications.js', import.meta.url), 'utf8')
  .replace(/^import .*;$/gm, '')
  .replace('export default function', 'function') + '\nuseNativePushNotifications();';
const drain = () => new Promise((resolve) => setImmediate(resolve));

function mount({platform = 'android', gate = true, ready = true, receive = 'granted', request = 'granted', pending} = {}) {
  const events = [], listeners = new Map(), calls = [], removed = [];
  let dispose;
  vm.runInNewContext(hook, {
    useEffect(cb) { dispose = cb(); },
    Capacitor: { isNativePlatform: () => platform !== 'web', getPlatform: () => platform,
      isPluginAvailable: () => gate },
    registerPlugin: (name) => {
      assert.equal(name, 'PushReadiness');
      return { async status() { calls.push('status'); return {ready}; } };
    },
    PushNotifications: {
      async addListener(name, handler) {
        listeners.set(name, handler);
        if (pending) await pending;
        return { async remove() { removed.push(name); } };
      },
      async checkPermissions() { calls.push('check'); return {receive}; },
      async requestPermissions() { calls.push('request'); return {receive:request}; },
      async register() { calls.push('register'); }
    },
    getPlayerId: () => 'test-owner',
    async registerPushToken(token) { calls.push(JSON.parse(JSON.stringify(token))); },
    window: {dispatchEvent: (ev) => events.push(ev.name)},
    CustomEvent: class { constructor(name) { this.name = name; } },
    console: {warn: () => {}},
  });
  return {calls, events, listeners, removed, dispose};
}

test('normal web and Android without readiness bridge never call push plugin', async () => {
  for (const opts of [{platform:'web'}, {gate:false}]) {
    const m = mount(opts);
    await drain();
    assert.deepEqual(m.calls, []);
    assert.equal(m.listeners.size, 0);
  }
});

test('Android without initialized Firebase skips listeners, permission prompt and registration', async () => {
  const m = mount({ready:false});
  await drain();
  assert.deepEqual(m.calls, ['status']);
  assert.equal(m.listeners.size, 0);
});

test('configured Android preserves permission and native notification flow', async () => {
  const m = mount({receive:'prompt'});
  await drain();
  assert.deepEqual(m.calls, ['status','check','request','register']);
  assert.equal(m.listeners.size, 4);
  m.listeners.get('registration')({value:'test-token'});
  m.listeners.get('pushNotificationReceived')({data:{type:'gameInvite'}});
  m.listeners.get('pushNotificationActionPerformed')({notification:{data:{type:'friendCall'}}});
  m.listeners.get('pushNotificationReceived')({data:{type:'friendRequest'}});
  assert.deepEqual(m.calls.at(-1), {token:'test-token',platform:'android',accountId:'test-owner'});
  assert.deepEqual(m.events, ['game-invite-push','friend-call:incoming-push','friend-request:push']);
  m.dispose();
  m.listeners.get('pushNotificationReceived')({data:{type:'gameInvite'}});
  await drain();
  assert.equal(m.events.length, 3);
  assert.equal(m.removed.length, 4);
});

test('iOS does not use the Android gate; permission denial still skips registering', async () => {
  const m = mount({platform:'ios', gate:false, receive:'prompt', request:'denied'});
  await drain();
  assert.deepEqual(m.calls, ['check','request']);
});

test('unmount during pending listener registration removes late handles without requesting permissions', async () => {
  let release;
  const startup = new Promise((resolve) => { release = resolve; });
  const m = mount({pending:startup});
  await drain();
  m.dispose();
  release();
  await drain();
  assert.equal(m.listeners.size, 4);
  assert.equal(m.removed.length, 4);
  assert.deepEqual(m.calls, ['status']);
});
