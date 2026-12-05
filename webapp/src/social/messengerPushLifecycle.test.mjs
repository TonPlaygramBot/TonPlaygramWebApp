import assert from 'node:assert/strict';
import test from 'node:test';
import { createMessengerPushLifecycle } from './messengerPushLifecycle.mjs';

const a = { accountId: 'A', credentials: { telegramInitData: 'synthetic-signed-A' } };
const b = { accountId: 'B', credentials: { googleIdToken: 'synthetic-signed-B' } };
function fixture(overrides = {}) {
  let lease = null;
  const calls = [];
  const journal = {
    read: async () => lease,
    write: async next => {
      assert.ok(!('credentials' in next));
      lease = next;
    },
    clear: async () => { calls.push('clear'); lease = null; }
  };
  const input = {
    journal, makeRegistrationId: () => 'synthetic-registration',
    nextToken: async () => { calls.push('native-token'); return 'synthetic-token'; },
    bind: async leaseBody => { calls.push(['bind', leaseBody]); },
    revoke: async leaseBody => { calls.push(['revoke', leaseBody]); },
    unregister: async () => { calls.push('unregister'); },
    clearDelivered: async () => { calls.push('clear-tray'); },
    ...overrides
  };
  return { ...createMessengerPushLifecycle(input), calls, journal, recreate: () => createMessengerPushLifecycle(input) };
}

test('permission and network actions require an explicit opt-in and a signed session', async () => {
  const f = fixture();
  assert.deepEqual(await f.enable({ session: a, optIn: false }), { state: 'opt_in_required' });
  assert.deepEqual(await f.enable({ session: { accountId: 'A' }, optIn: true }), { state: 'sign_in_required' });
  assert.deepEqual(f.calls, []);
  assert.deepEqual(await f.enable({ session: a, optIn: true }), { state: 'enabled' });
  assert.equal(f.calls[1][1].credentials, a.credentials);
  assert.equal(f.calls[1][1].optIn, true);
  assert.equal((await f.journal.read()).phase, 'bound');
});

test('logout uses outgoing signed credentials and clears only after revoke, unregister and tray cleanup', async () => {
  const f = fixture();
  await f.enable({ session: a, optIn: true });
  assert.deepEqual(await f.beforeSignOut({ session: a }), { state: 'disabled' });
  assert.deepEqual(f.calls.slice(2), [
    ['revoke', { credentials: a.credentials, token: 'synthetic-token', registrationId: 'synthetic-registration' }],
    'unregister', 'clear-tray', 'clear'
  ]);
  assert.equal(await f.journal.read(), null);
});

test('a lost bind acknowledgement leaves enough journal state for logout after restart', async () => {
  const f = fixture({ bind: async () => { throw new Error('simulated disconnect'); } });
  await assert.rejects(f.enable({ session: a, optIn: true }), /simulated disconnect/);
  assert.equal((await f.journal.read()).phase, 'binding');
  assert.deepEqual(await f.recreate().beforeSignOut({ session: a }), { state: 'disabled' });
  assert.equal(await f.journal.read(), null);
});

test('offline revoke or a different owner cannot silently activate push for another account', async () => {
  const f = fixture({ revoke: async () => { throw new Error('offline'); } });
  await f.enable({ session: a, optIn: true });
  assert.deepEqual(await f.beforeSignOut({ session: a }), { state: 'cleanup_pending' });
  assert.deepEqual(f.calls.slice(-2), ['unregister','clear-tray']);
  assert.equal((await f.journal.read()).phase, 'revoking');
  assert.deepEqual(await f.recreate().enable({ session: b, optIn: true }), { state: 'cleanup_pending' });
  assert.deepEqual(await f.recreate().beforeSignOut({ session: b }), { state: 'cleanup_pending' });
  assert.equal((await f.journal.read()).accountId, 'A');
});
