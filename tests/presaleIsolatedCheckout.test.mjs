import assert from 'node:assert/strict';
import test from 'node:test';
import { createIsolatedPresaleCheckout as make } from '../bot/presale/isolatedCheckout.mjs';
const initial = { purpose: 'isolated-presale-checkout', enabled: true, opensAt: 100, closesAt: 200,
  offerVersion: 'fixture_1', paymentPolicyId: 'payment_1', deliveryPolicyId: 'delivery_1',
  paymentUnits: '1500000000', tokenUnits: '72057594037927936' };
const signedFixtureIdentity = { purpose: 'verified-isolated-presale-buyer', buyerId: 'account_a', recipientBindingId: 'wallet_a' };
const request = { idempotencyKey: 'fixture_retry' };
const setup = (fixtureConfig = initial, at = 100) => {
  const calls = [];
  const checkout = make({ ledger: { async create(row) { calls.push(row); return { _id: 'fixture_order' }; } },
    fixtureConfig, now: () => at });
  return { checkout, calls };
};
test('disabled or invalid fixture and out-of-window calls never create orders', async () => {
  for (const [fixture, at] of [[{}, 140], [{...initial, purpose:'production'}, 140],
    [{...initial, enabled:false}, 140], [{...initial, paymentUnits:'01'}, 140], [initial, 99], [initial, 200]]) {
    const { checkout, calls } = setup(fixture, at);
    assert.deepEqual(await checkout({signedFixtureIdentity, request}), { status: 'closed', canPay: false, canDeliver: false });
    assert.equal(calls.length, 0);
  }
});
test('rejects client-owned amounts and identities instead of using them', async () => {
  const { checkout, calls } = setup();
  assert.equal((await checkout({request, signedFixtureIdentity: { buyerId: 'account_a' }})).status, 'fixture_identity_required');
  for (const key of ['paymentUnits', 'tokenUnits', 'buyerId', 'recipientBindingId', 'offerVersion']) {
    assert.equal((await checkout({signedFixtureIdentity, request: {...request, [key]:'untrusted'}})).status, 'invalid_request');
  }
  assert.equal(calls.length, 0);
});
test('pins quote and buyer, forwards retries, and exposes no payable instructions', async () => {
  const cfg = {...initial};
  const { checkout, calls } = setup(cfg);
  cfg.tokenUnits = '1';
  for (let i=0; i<2; i++) assert.deepEqual(await checkout({ signedFixtureIdentity, request }), {
    status: 'fixture_order_created', orderId: 'fixture_order', canPay: false, canDeliver: false
  });
  assert.equal(calls.length, 2);
  assert.deepEqual(calls[0], calls[1]);
  assert.deepEqual(calls[0], { buyerId:'account_a', recipientBindingId:'wallet_a', idempotencyKey:'fixture_retry',
    offerVersion:'fixture_1', paymentPolicyId:'payment_1', deliveryPolicyId:'delivery_1',
    paymentUnits:'1500000000', tokenUnits:'72057594037927936' });
});
