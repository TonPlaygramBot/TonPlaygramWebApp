import assert from 'node:assert/strict';
import test from 'node:test';
import {matchPresaleEvidence as check} from '../bot/presale/presaleEvidenceBinding.mjs';
const order={_id:'a'.repeat(64),paymentPolicyId:'policy',offerVersion:'offer',paymentUnits:'100',recipientBindingId:'buyer_wallet'};
const policy={id:'policy',purpose:'isolated-presale-evidence',offerVersion:'offer',provider:'fixture',network:'mainnet',assetId:'asset',collectorId:'collector',payerBindingId:'payer',opensAt:100,closesAt:200};
const evidence={orderReference:order._id,receiptHash:'f'.repeat(64),provider:'fixture',network:'mainnet',assetId:'asset',collectorId:'collector',payerBindingId:'payer',recipientBindingId:'buyer_wallet',paidUnits:'100',confirmation:'finalized',execution:'succeeded',blockTime:125};
test('matches only the exact bound payment',()=>{
  assert.deepEqual(check(order,policy,evidence),{matched:true,reason:'match'});
  for(const field of ['orderReference','provider','network','assetId','collectorId','payerBindingId','recipientBindingId','paidUnits']){
    const value=field==='paidUnits'?'101':field==='orderReference'?'b'.repeat(64):'other';
    assert.equal(check(order,policy,{...evidence,[field]:value}).reason,'wrong_payment',field);
  }
});
test('holds pending, failed, bounced or out-of-window observations',()=>{
  assert.equal(check(order,policy,{...evidence,confirmation:'observed'}).reason,'not_final_success');
  assert.equal(check(order,policy,{...evidence,execution:'bounced'}).reason,'not_final_success');
  for(const blockTime of [99,200,201])assert.equal(check(order,policy,{...evidence,blockTime}).reason,'outside_offer_window');
  assert.deepEqual(check(order,policy,{...evidence,blockTime:100}),{matched:true,reason:'match'});
});
test('rejects tampered policy and ambiguous integer amount',()=>{
  assert.equal(check(order,{...policy,purpose:'production'},evidence).reason,'invalid_policy');
  assert.equal(check(order,{...policy,offerVersion:'wrong'},evidence).reason,'invalid_policy');
  for(const paidUnits of [100,'0100','100.0','1e2','0','-100'])
    assert.equal(check(order,policy,{...evidence,paidUnits}).reason,'invalid_evidence');
});
