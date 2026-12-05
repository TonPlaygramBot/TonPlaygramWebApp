import { test } from 'node:test';
import assert from 'node:assert/strict';
import { evaluateTonPaymentEvidence as evaluate } from '../bot/presale/tonPaymentEvidence.mjs';

const h = c => c.repeat(64);
const order = {
  network: 'ton-mainnet', asset: 'ton-native', payer: '0:' + h('a'), receiver: '0:' + h('b'),
  reference: h('c'), amountNano: '9007199254740993', opensAt: 100, expiresAt: 200,
};
const observed = {
  ...order, kind: 'receiver-internal-transfer', transactionHash: h('d'),
  inboundMessageHash: h('e'), receiverLt: '1000010', observedAt: 150,
  executed: true, bounced: false, aborted: false, masterchainFinal: true,
};
const classify = (a = {}, b = {}, orderChange = {}, readers = ['alpha', 'beta']) =>
  evaluate({ order: { ...order, ...orderChange }, expectedReaders: readers,
    observations: [{ ...observed, reader: 'alpha', ...a }, { ...observed, reader: 'beta', ...b }] });

test('both readers agree on exact atomic units beyond Number precision; no delivery status', () => {
  assert.deepEqual(classify(), { status: 'matched-for-review', receipt: {
    network: 'ton-mainnet', receiver: order.receiver, transactionHash: h('d'),
    inboundMessageHash: h('e'), receiverLt: '1000010',
  } });
});
test('missing, duplicate, or unconfigured reader cannot accept payment', () => {
  assert.equal(classify({}, {reader:'alpha'}).reason, 'two-configured-readers-required');
  assert.equal(classify({}, {reader:'other'}).reason, 'two-configured-readers-required');
  assert.equal(evaluate({order, expectedReaders:['alpha','beta'], observations:[]}).status, 'blocked');
});
test('wrong network, payer, destination, asset, order reference and amount all fail closed', () => {
  for (const change of [{network:'ton-testnet'},{payer:order.receiver},{receiver:order.payer},
    {asset:'unexpected-jetton'},{reference:h('f')},{amountNano:'9007199254740992'},
    {amountNano:'9007199254740994'},{amountNano:9007199254740992}]) {
    assert.equal(classify(change, change).reason, 'receipt-does-not-match-order');
  }
});
test('exclusive cutoff, expired and not-yet-open transfers are not matched', () => {
  for (const observedAt of [99,200,201]) {
    assert.equal(classify({observedAt},{observedAt}).reason, 'outside-order-window');
  }
  assert.equal(classify({observedAt:100},{observedAt:100}).status, 'matched-for-review');
});
test('pending, bounced, aborted and missing flags are blocked on either reader', () => {
  for (const change of [{masterchainFinal:false},{bounced:true},{aborted:true},{executed:false},{bounced:undefined}]) {
    assert.equal(classify({}, change).reason, 'success-and-finality-not-established');
  }
});
test('separate receipts or varying inclusion times cannot form one matching pair', () => {
  for (const change of [{transactionHash:h('f')},{inboundMessageHash:h('f')},
    {receiverLt:'1000011'},{observedAt:151}]) assert.equal(classify({},change).reason,'readers-disagree');
});
test('invalid frozen orders stop before interpreting external evidence', () => {
  for (const change of [{network:'ton-testnet'},{expiresAt:100},{amountNano:'00'},
    {receiver:order.payer},{reference:'a'}]) assert.equal(classify({}, {}, change).reason,'invalid-frozen-order');
});
