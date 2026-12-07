import assert from 'node:assert/strict';
import test from 'node:test';
import { createTonCenterPresaleObserver as make } from '../bot/presale/tonCenterStagingObserver.mjs';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const core = process.env.TPG_TON_CORE_TEST_ENTRY
  ? createRequire(fileURLToPath(import.meta.url))(process.env.TPG_TON_CORE_TEST_ENTRY)
  : createRequire(fileURLToPath(import.meta.url))('@ton/core');
const { Cell, beginCell } = core;
const collectorAddress = '0:' + '1'.repeat(64);
const payerAddress = '0:' + '2'.repeat(64);
const transactionHash = 'a'.repeat(64);
const expected = { payerAddress, orderReference: 'f'.repeat(64), paymentUnits: '5500000000', opensAt: 100, closesAt: 200 };
const body = beginCell().storeUint(0, 32).storeStringTail(expected.orderReference).endCell();
const base = () => ({
  account: collectorAddress, hash: Buffer.from(transactionHash, 'hex').toString('base64'), now: 125, mc_block_seqno: 44,
  orig_status: 'active', end_status: 'active', description: { type: 'ord', aborted: false, destroyed: false,
    credit_ph: {credit: expected.paymentUnits}, compute_ph: { skipped: false, success: true, exit_code: 0 } },
  in_msg: { source: payerAddress, destination: collectorAddress, value: expected.paymentUnits, bounced: false,
    hash: 'd'.repeat(64), message_content: { body: body.toBoc().toString('base64'), hash: body.hash().toString('base64') } },
  out_msgs: []
});
function setup({mutate, block, head = 44, enabled = true} = {}) {
  const calls = [];
  const observe = make({ enabled, collectorAddress, Cell, async fetchImpl(url, opts) {
    assert.equal(url.origin, 'https://toncenter.com');
    assert.equal(opts.method, 'GET');
    assert.equal(opts.redirect, 'error');
    calls.push(url);
    if (url.pathname.endsWith('/masterchainInfo')) return {ok:true,json:async()=>({last:{workchain:-1,seqno:head}})};
    assert.equal(url.pathname, '/api/v3/transactions');
    assert.equal(url.searchParams.get('account'), collectorAddress);
    assert.equal(url.searchParams.get('hash'), transactionHash);
    const tx = base();
    mutate?.(tx);
    const scoped = url.searchParams.has('mc_seqno');
    if (scoped) assert.equal(url.searchParams.get('mc_seqno'), '44');
    return {ok:true,json:async()=>({transactions: scoped && block ? block(tx) : [tx]})};
  } });
  return { observe, calls };
}
test('disabled makes zero requests; exact payment is read-only indexer observation', async () => {
  const off = setup({ enabled:false });
  assert.deepEqual(await off.observe({transactionHash,expected}),{status:'closed'});
  assert.equal(off.calls.length,0);
  const stage = setup();
  assert.deepEqual(await stage.observe({transactionHash,expected,receipt:{paidUnits:'1'}}),{
      status:'provider_matched',trust:'toncenter-indexer-not-trustless-proof',provider:'toncenter-v3',network:'mainnet',
      receiptHash:transactionHash,masterchainSeqno:44,orderReference:expected.orderReference,paidUnits:expected.paymentUnits,blockTime:125
  });
  assert.equal(stage.calls.length,3);
});
test('never matches mismatched sender, collector, integer amount, failed/bounced/jetton transfers or fake comments', async () => {
  const mutations = [
    t=>t.account=payerAddress, t=>t.in_msg.destination=payerAddress, t=>t.in_msg.source=collectorAddress,
    t=>t.in_msg.value='5500000001', t=>t.in_msg.value=5500000000, t=>t.in_msg.bounced=true,
    t=>t.description.aborted=true, t=>t.description.compute_ph.exit_code=4, t=>t.description.bounce={type:'ok'},
    t=>t.out_msgs=[{bounced:true}], t=>t.now=200, t=>t.in_msg.value_extra_currencies={'1':'42'},
    t=>{t.in_msg.message_content.hash='e'.repeat(64);t.in_msg.message_content.decoded={comment:expected.orderReference};},
    t=>{const jetton=beginCell().storeUint(0x7362d09c,32).storeStringTail(expected.orderReference).endCell();
      t.in_msg.message_content={body:jetton.toBoc().toString('base64'),hash:jetton.hash().toString('hex')};},
    t=>{const other=beginCell().storeUint(0,32).storeStringTail('b'.repeat(64)).endCell();
      t.in_msg.message_content={body:other.toBoc().toString('base64'),hash:other.hash().toString('hex')};}
  ];
  for (const mutate of mutations) {
    const s = setup({mutate});
    assert.deepEqual(await s.observe({transactionHash,expected}),{status:'payment_not_matched'});
    assert.equal(s.calls.length,1);
  }
});
test('holds data until provider shows consistent masterchain inclusion', async () => {
  for (const options of [{head:43},{block:()=>[]},{block:t=>[{...t,mc_block_seqno:43}]},
    {block:t=>[{...t,in_msg:{...t.in_msg,hash:'e'.repeat(64)}}]},
    {mutate:t=>delete t.mc_block_seqno}]) {
    const s = setup(options);
    assert.equal((await s.observe({transactionHash,expected})).status,'masterchain_not_confirmed');
  }
});
