import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Address } from '@ton/core';
import { reviewTreasurySigners } from './custody-role-config.mjs';

const raw = n => '0:' + n.repeat(64);
const good = () => ({ schemaVersion: 1, purpose: 'review-only', network: 'ton-mainnet', threshold: 2, signers: [raw('a'), raw('b'), raw('c')] });
test('keeps reviewed signer order and all financial actions disabled', () => {
  const x = good(), r = reviewTreasurySigners(x);
  assert.deepEqual(r.signers, x.signers);
  assert.ok(Object.isFrozen(r.signers));
  assert.equal(r.deploymentEnabled, false);
  assert.equal(r.mintEnabled, false);
  assert.equal(r.spendingEnabled, false);
});
test('rejects duplicate account across friendly and raw aliases', () => {
  const x = good(); x.signers[2] = Address.parseRaw(x.signers[0]).toString({bounceable:false});
  assert.throws(() => reviewTreasurySigners(x), /duplicate/);
});
test('rejects test-only and zero addresses', () => {
  for (const address of [Address.parseRaw(raw('d')).toString({testOnly:true}), raw('0')]) {
    const x = good(); x.signers[1] = address;
    assert.throws(() => reviewTreasurySigners(x), /workchain-0/);
  }
});
test('rejects missing, sparse, extra and accessor slots', () => {
  const values = [[raw('a'),raw('b')], [raw('a'),,raw('c')], [raw('a'),raw('b'),raw('c'),raw('d')]];
  const accessor = good().signers; Object.defineProperty(accessor,'1',{get(){ throw Error('must not be called'); }});
  for (const signers of [...values, accessor]) assert.throws(() => reviewTreasurySigners({...good(),signers}), /treasurySetup/);
});
test('rejects a one-approval threshold and runtime mode', () => {
  assert.throws(() => reviewTreasurySigners({...good(),threshold:1}), /two approvals/);
  assert.throws(() => reviewTreasurySigners({...good(),purpose:'production'}), /review-only/);
});
test('rejects secret fields without echoing supplied data', () => {
  const x = {...good(), privateKey:'nonsecret-fixture-value'};
  assert.throws(() => reviewTreasurySigners(x), e => /unexpected field/.test(e.message) && !e.message.includes(x.privateKey));
});
