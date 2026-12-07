import test from 'node:test';
import assert from 'node:assert/strict';
import { createPresaleRehearsal } from '../bot/presale/presaleRehearsal.mjs';

const orderId = 'a'.repeat(64), transactionHash = 'b'.repeat(64), payerAddress = '0:'+'c'.repeat(64);
const identity = { kind:'authenticated-presale-fixture', buyerId:'fixture:u1' };
const input = { orderId, transactionHash };
const order = { _id:orderId, buyerId:identity.buyerId, recipientBindingId:'fixture-recipient',
  paymentUnits:'5000000000', tokenUnits:'10000', offerVersion:'fixture-v2', paymentPolicyId:'pay', deliveryPolicyId:'deliver' };
const policy = { purpose:'isolated-presale-evidence', id:'pay', offerVersion:order.offerVersion,
  provider:'toncenter-v3', network:'mainnet', assetId:'native-ton', collectorId:'0:'+'d'.repeat(64),
  payerBindingId:'fixture-payer', opensAt:10, closesAt:20 };
const result = { status:'provider_matched', trust:'toncenter-indexer-not-trustless-proof',
  provider:policy.provider, network:policy.network, receiptHash:transactionHash, masterchainSeqno:99,
  orderReference:orderId, paidUnits:order.paymentUnits, blockTime:15 };
function setup(observed=result, config={}) {
  const calls=[];
  const run=createPresaleRehearsal({ enabled:true, ledger:{
    async get(id){ assert.equal(id,orderId); return order; },
    async recordObservation(id,e){ calls.push('observe-db'); assert.equal(id,orderId); assert.equal(e.receiptHash,transactionHash); },
    async reconcileFixtureEvidence(id,p,e){ calls.push('reconcile'); assert.deepEqual(p,policy); assert.equal(e.blockTime,15); },
    async rehearseWebAppCredit(id,p){ calls.push('credit-fixture'); assert.equal(p.id,'deliver'); return { units:order.tokenUnits }; },
  }, async observe(params){ calls.push('provider'); assert.deepEqual(params,{ transactionHash, expected:{
    payerAddress, collectorAddress:policy.collectorId, orderReference:orderId, paymentUnits:order.paymentUnits, opensAt:10, closesAt:20 } }); return observed; },
  async resolveBinding(){return { policy,payerAddress,recipientBindingId:order.recipientBindingId };}, ...config });
  return {run,calls};
}
test('disabled and rejected requests never call a provider', async () => {
  assert.equal((await createPresaleRehearsal()(identity,input)).status,'closed');
  const {run,calls}=setup();
  assert.equal((await run({...identity,buyerId:'fixture:other'},input)).status,'order_unavailable');
  assert.equal((await run(identity,{...input,paidUnits:'5000000000'})).status,'invalid_request');
  assert.deepEqual(calls,[]);
});
test('only an exact provider match reaches the isolated credit path', async () => {
  for (const patch of [{ status:'provider_unavailable' },{ paidUnits:'1000000000' },
    { receiptHash:'d'.repeat(64) },{ masterchainSeqno:0 },{ blockTime:20 },{ network:'testnet' },{ orderReference:'d'.repeat(64) }]) {
    const {run,calls}=setup({...result,...patch});
    assert.equal((await run(identity,input)).status,'payment_unverified');
    assert.deepEqual(calls,['provider']);
  }
  const {run,calls}=setup();
  assert.deepEqual(await run(identity,input),{ status:'fixture_credited', canPay:false, canDeliver:false, units:'10000' });
  assert.deepEqual(calls,['provider','observe-db','reconcile','credit-fixture']);
});
