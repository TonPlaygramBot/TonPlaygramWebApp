import test from 'node:test';
import assert from 'node:assert/strict';
import {buildStorefrontWalletUpdate,commitExistingStorefront} from '../bot/utils/storefrontWalletCommit.js';
const row={_id:'fixture',accountId:'fixture',telegramId:47,balance:20,transactions:[{amount:31}],
 poolRoyalInventory:{cue:['original']},snookerRoyalInventory:{},airHockeyInventory:{}};
const item={slug:'poolroyale',type:'cue',optionId:'new',price:9};
const frozen=()=>new Date('2026-12-05T10:00:00Z');
function deliver(u,items){
  u.poolRoyalInventory={cue:[...u.poolRoyalInventory.cue,...items.map(x=>x.optionId)]};
  return {pool:items,snooker:[],airHockey:[],unsupported:[]};
}
const base={canAccess:()=>true,deliver,items:[item],totalPrice:item.price,clock:frozen};
test('preserves effective balance, receipt shape, date and one atomic fulfillment',async()=>{
  let writes=0;
  const result=await commitExistingStorefront({...base,load:async()=>row,commit:async change=>{
    writes++;
    const {filter,update}=buildStorefrontWalletUpdate(change);
    assert.equal(filter.balance,20);
    assert.equal(filter.telegramId,47);
    assert.equal(filter.$expr.$and[1].$eq[1],31);
    assert.deepEqual(filter.$expr.$and[2].$eq[1].$literal,{cue:['original']});
    assert.equal(update.$set.balance,22);
    assert.deepEqual(update.$set.poolRoyalInventory.cue,['original','new']);
    assert.deepEqual(update.$push.transactions,{amount:-9,type:'storefront',token:'TPG',status:'delivered',date:frozen(),
      detail:'Storefront purchase',items:[JSON.stringify(item)]});
    return true;
  }});
  assert.equal(writes,1);assert.deepEqual(row.poolRoyalInventory.cue,['original']);
  assert.deepEqual(result.body,{balance:22,date:frozen(),paymentToken:'TPG',delivery:{pool:1,snooker:0,airHockey:0,unsupported:0}});
});
test('confirmed CAS miss reloads and preserves concurrent inventory grant and balance receipt',async()=>{
  let loads=0,writes=0;
  const refreshed={...row,balance:24,transactions:[{amount:24}],poolRoyalInventory:{cue:['original','concurrent']}};
  const result=await commitExistingStorefront({...base,load:async()=>(++loads===1?row:refreshed),commit:async change=>{
    if(++writes===1)return false;
    assert.deepEqual(change.staged.poolRoyalInventory.cue,['original','concurrent','new']);
    assert.equal(change.next,15);
    return true;
  }});
  assert.equal(result.body.balance,15);assert.equal(loads,2);
});
test('ambiguous driver error is never retried; insufficient and malformed ledgers do not write',async()=>{
  let writes=0;
  await assert.rejects(commitExistingStorefront({...base,load:async()=>row,commit:async()=>{
    writes++;throw new Error('ambiguous');
  }}),/ambiguous/);
  assert.equal(writes,1);
  const insufficient=await commitExistingStorefront({...base,load:async()=>({...row,balance:0,transactions:[]}),commit:()=>assert.fail()});
  assert.equal(insufficient.body.error,'insufficient balance');
  const bad=await commitExistingStorefront({...base,load:async()=>({...row,transactions:null}),commit:()=>assert.fail()});
  assert.equal(bad.body.error,'wallet_reconciliation_required');
});
