import { createHash } from 'node:crypto';
import {makeTiranaWalletStoreReceipt} from './tiranaStoreReceipt.js';

const KEY = /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i;
const MAX_TRIES = 4;
export const TIRANA_WALLET_ECONOMY = Object.freeze({
 currency:'TPG', settlement:'webapp_in_app', gear:'available',
 ammo:'awaiting_server_sku_and_consumption', healing:'awaiting_server_sku', armor:'awaiting_server_sku',
 missionRewards:'awaiting_verified_events'
});

const failure = (status, error) => ({status, body:{error}});

export function tiranaStoreSandboxEnabled(env = process.env, mongo = {}) {
  // A separate synthetic Mongo database only. A production process or
  // unknown/default database cannot activate this unfinished checkout.
  return env.NODE_ENV === 'test' && env.TIRANA_TPG_SANDBOX_ENABLED === 'true' &&
    mongo.readyState === 1 && ['localhost','127.0.0.1','::1'].includes(mongo.host) &&
    /^test_tirana_tpg_[a-z0-9_]{1,48}$/i.test(mongo.name ?? '');
}

export async function quoteTiranaStore({catalog, load, resolveBalance}) {
 const account = await load();
 if (!account || account.isBanned) return failure(404,'account_unavailable');
 const balance = resolveBalance(account);
 return {status:200,body:{accountId:account.accountId,economy:TIRANA_WALLET_ECONOMY,balance, spendable: Number.isFinite(account.balance) && account.balance === balance && account.tiranaStreetsInventory == null ? balance : null,
   items:[...catalog.values()],
   owned: (account.tiranaStoreEntitlements ?? []).map(receipt=>receipt.sku)}};
}

export async function checkoutTiranaStore({catalog, load, atomicDebit, resolveBalance, sku, requestId, expectedPriceTPG, clock = () => new Date()}) {
 if (typeof sku !== 'string' || typeof requestId !== 'string' || !KEY.test(requestId) ||
     (expectedPriceTPG!==undefined&&(!Number.isSafeInteger(expectedPriceTPG)||expectedPriceTPG<=0)))
   return failure(400, 'invalid_checkout');
 const normalizedId = requestId.toLowerCase();
 for (let i = 0; i < MAX_TRIES; i++) {
   const account = await load();
   if (!account || account.isBanned) return failure(404, 'account_unavailable');
   const receipts = account.tiranaStoreEntitlements ?? [];
   const ammoReceipts = account.tiranaAmmoReceipts ?? [];
   if (!Array.isArray(receipts) || !Array.isArray(ammoReceipts))
     return failure(409, 'wallet_reconciliation_required');
   if (ammoReceipts.some(receipt => receipt.requestId === normalizedId)) return failure(409,'request_conflict');
   const old = receipts.find(item => item.requestId === normalizedId);
   if (old) {
     if (old.sku !== sku || (expectedPriceTPG!==undefined&&old.priceTPG!==expectedPriceTPG)) return failure(409, 'request_conflict');
     return {status:200,body:{receipt:old,balance:account.balance,replayed:true}};
   }
   const item = catalog.get(sku);
   if (!item || !Number.isSafeInteger(item.priceTPG) || item.priceTPG <= 0)
     return failure(404, 'item_unavailable');
   if (expectedPriceTPG!==undefined&&expectedPriceTPG!==item.priceTPG) return failure(409,'price_changed');
   if (receipts.some(x => x.sku === sku)) return failure(409, 'already_owned');
   // Do not bill for gear whose legacy ownership has not been migrated.
   if (account.tiranaStreetsInventory != null) return failure(409, 'ownership_review_required');
   const balance = account.balance;
   // The legacy wallet display may derive a higher figure. Never turn that
   // display-only reconciliation into spendable TPG or credit it here.
   if (!Number.isFinite(balance) || balance < 0 || resolveBalance(account) !== balance)
     return failure(409, 'wallet_reconciliation_required');
   if (balance < item.priceTPG) return failure(409, 'insufficient_balance');
   const id = 'tirana-store:' + createHash('sha256').update(JSON.stringify([account.accountId, normalizedId])).digest('hex');
   const date = clock();
   const receipt = {requestId:normalizedId, sku, entitlementId:item.entitlementId,
      priceTPG:item.priceTPG, transactionId:id, date};
   // One conditional single-document wallet update must commit both entries or neither.
   // Any thrown/ambiguous database outcome is reported as a failed response, not a grant.
   const updated = await atomicDebit({account,receipt,transaction:makeTiranaWalletStoreReceipt({
     transactionId:id,date,priceTPG:item.priceTPG,type:item.type??'virtual-item',optionId:item.entitlementId
   })});
   if (updated) return {status:200,body:{receipt,balance:updated.balance,replayed:false}};
 }
 return failure(409, 'checkout_retry_same_request');
}
