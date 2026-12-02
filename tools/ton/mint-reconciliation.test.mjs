import { test } from 'node:test';
import assert from 'node:assert/strict';
import { reviewMintReconciliation as check } from './mint-reconciliation.mjs';
const h = x => x.repeat(64);
const intent = { network: 'ton-mainnet', intentId:h('1'), submissionHash:h('2'),
  master:'0:'+h('3'), masterCodeHash:h('4'), receiverWallet:'0:'+h('5'), receiverCodeHash:h('6'),
  amountUnits:'9007199254740993', supplyBefore:'10', balanceBefore:'4' };
const report = { ...intent, masterTxHash:h('7'), receiverTxHash:h('8'), mintMessageHash:h('9'),
  anchorHash:h('a'), outcome:'delivered', finality:'verified', masterReceiverTrace:'verified',
  supplyAfter:'9007199254741003', balanceAfter:'9007199254740997' };
const run = (a={},b={},change={}) => check({intent:{...intent,...change},
  readers:['first','second'],reports:[{...report,reader:'first',...a},{...report,reader:'second',...b}]});
test('exact finalized delivery becomes eligible for reconciliation, never dispatch', () => {
  assert.deepEqual(run(), {status:'eligible-for-reconciliation',nextMintBlocked:true,
    masterTxHash:h('7'), receiverTxHash:h('8')});
});
test('missing reader or reused reader cannot advance', () => {
  assert.equal(check({intent,readers:['first','second'],reports:[]}).reason,'two-configured-reports-required');
  assert.equal(run({}, {reader:'first'}).reason,'two-configured-reports-required');
});
test('timeout, rejection, bounce and uncertain finality all retain hold', () => {
  for (const c of [{outcome:'timeout'},{outcome:'rejected'},{outcome:'bounced'},
    {finality:'unknown'},{masterReceiverTrace:'unknown'}]) {
    const result=run(c,c);
    assert.equal(result.reason,'final-delivery-not-proven');
    assert.equal(result.nextMintBlocked,true);
  }
});
test('wrong receiver, code version or submission cannot satisfy a persisted mint', () => {
  for (const change of [{receiverWallet:'0:'+h('b')},{receiverCodeHash:h('b')},{submissionHash:h('b')}])
    assert.equal(run(change,change).reason,'report-does-not-match-intent');
});
test('different transaction, asset trace or chain anchor keeps the lock', () => {
  for (const change of [{receiverTxHash:h('b')},{mintMessageHash:h('b')},{anchorHash:h('b')}])
    assert.equal(run({},change).reason,'reports-disagree');
});
test('reported supply alone or receiver balance alone cannot confirm', () => {
  for (const change of [{balanceAfter:intent.balanceBefore},{supplyAfter:intent.supplyBefore}])
    assert.equal(run(change,change).reason,'supply-or-receiver-balance-mismatch');
});
test('blocks a proposed cap overrun and imprecise amounts', () => {
  assert.equal(run({}, {}, {supplyBefore:'10000000000000000000'}).reason,'invalid-persisted-intent');
  assert.equal(run({}, {}, {amountUnits:9007199254740992}).reason,'invalid-persisted-intent');
  assert.equal(check(null).reason,'invalid-persisted-intent');
});
