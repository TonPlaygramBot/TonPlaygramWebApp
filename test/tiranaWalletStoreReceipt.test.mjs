import assert from 'node:assert/strict';
import test from 'node:test';
import {makeTiranaWalletStoreReceipt} from '../bot/utils/tiranaStoreReceipt.js';
import {mergeStoreTransactions} from '../webapp/src/utils/storeTransactions.js';
const date=new Date('2026-12-05T12:00:00Z');
test('paid gear takes the normal Wallet Store projection without a local cache entry',()=>{
 const row=makeTiranaWalletStoreReceipt({transactionId:'fixture-only',date,priceTPG:1800,type:'equipment',optionId:'scope4x'});
 const history=mergeStoreTransactions([row],'signed-fixture-account');
 assert.equal(history.length,1);
 assert.equal(history[0].type,'store');
 assert.equal(history[0].amount,-1800);
 assert.equal(history[0].token,'TPG');
 assert.equal(history[0].status,'delivered');
 assert.equal(history[0].game,undefined);
 assert.equal(history[0].detail,'Tirana Streets Store purchase');
 assert.deepEqual(JSON.parse(history[0].items[0]),{slug:'tiranastreets',type:'equipment',optionId:'scope4x',price:1800});
});
