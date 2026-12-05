import { createHash } from 'node:crypto';
import {makeTiranaWalletStoreReceipt} from './tiranaStoreReceipt.js';

const REQUEST = /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i;
export const SANDBOX_AMMO = Object.freeze({sku:'synthetic-training-ammo',rounds:8,priceTPG:7,capacity:240});
const MAX_RECEIPTS = 1000;
const fail = (status,error) => ({status,body:{error}});
const readReserve = account => Object.hasOwn(account,'tiranaAmmoReserve') ? account.tiranaAmmoReserve : 0;

export async function readStoreAmmo(load) {
 const account = await load();
 if (!account || account.isBanned) return fail(404,'account_unavailable');
 const reserve=readReserve(account);
 if (!Number.isSafeInteger(reserve) || reserve<0 || reserve>SANDBOX_AMMO.capacity) return fail(409,'ammo_reconciliation_required');
 return {status:200,body:{purpose:'synthetic_reserve_test_only',usableInGameplay:false,reserve,capacity:SANDBOX_AMMO.capacity,pack:SANDBOX_AMMO}};
}

export async function commitStoreAmmo({load,resolveBalance,atomicApply,requestId,action,sku,clock=()=>new Date()}) {
 if (typeof requestId!=='string'||!REQUEST.test(requestId)||!['purchase','consume'].includes(action)||
   (action==='purchase'?sku!==SANDBOX_AMMO.sku:sku!==undefined)) return fail(400,'invalid_ammo_request');
 const key=requestId.toLowerCase();
 for (let attempt=0;attempt<4;attempt++) {
  const account=await load();
  if (!account||account.isBanned) return fail(404,'account_unavailable');
  const reserve=readReserve(account),receipts=account.tiranaAmmoReceipts??[];
  if (!Number.isSafeInteger(reserve)||reserve<0||reserve>SANDBOX_AMMO.capacity||!Array.isArray(receipts))
   return fail(409,'ammo_reconciliation_required');
  const gearReceipts=account.tiranaStoreEntitlements??[];
  if (!Array.isArray(gearReceipts)) return fail(409,'wallet_reconciliation_required');
  if (gearReceipts.some(receipt=>receipt.requestId===key)) return fail(409,'request_conflict');
  const old=receipts.find(r=>r.requestId===key);
  if (old) {
   if (old.action!==action||old.sku!==sku) return fail(409,'request_conflict');
   return {status:200,body:{receipt:old,reserve,balance:account.balance,replayed:true}};
  }
  if (receipts.length>=MAX_RECEIPTS) return fail(409,'sandbox_receipt_limit');
  const purchase=action==='purchase',delta=purchase?SANDBOX_AMMO.rounds:-1,charge=purchase?SANDBOX_AMMO.priceTPG:0;
  if (reserve+delta<0) return fail(409,'out_of_ammo');
  if (reserve+delta>SANDBOX_AMMO.capacity) return fail(409,'reserve_full');
  if (purchase && (!Number.isFinite(account.balance)||account.balance<0||resolveBalance(account)!==account.balance))
   return fail(409,'wallet_reconciliation_required');
  if (purchase && account.balance<charge) return fail(409,'insufficient_balance');
  const date=clock();
  const transactionId=purchase?'tirana-ammo:'+createHash('sha256').update(JSON.stringify([account.accountId,key])).digest('hex'):undefined;
  const receipt={requestId:key,action,delta,date,...(purchase?{sku,transactionId,charge}:{})};
  const transaction=purchase?makeTiranaWalletStoreReceipt({
   transactionId,date,priceTPG:charge,type:'sandbox-ammo',optionId:SANDBOX_AMMO.sku,syntheticReserve:true
  }):null;
  const committed=await atomicApply({account,priorReserve:reserve,priorReceiptCount:receipts.length,receipt,transaction});
  if (committed) return {status:200,body:{receipt,reserve:committed.tiranaAmmoReserve,balance:committed.balance,replayed:false}};
 }
 return fail(409,'retry_same_request');
}
