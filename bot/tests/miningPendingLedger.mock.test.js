import test from 'node:test';
import assert from 'node:assert/strict';
import User from '../models/User.js';
import {claimRewards,updateMiningRewards,MINING_SESSION_MS} from '../utils/miningUtils.js';
import {resolveAccountBalance} from '../utils/userUtils.js';

test('Mongoose Earn increment generates $inc rather than stale $set',()=>{
 const user=User.hydrate({_id:'507f1f77bcf86cd799439011',minedTPC:200,balance:0,referralCode:'test',transactions:[]});
 user.$inc('minedTPC',50);
 const changes=user.getChanges();
 assert.equal(changes.$inc.minedTPC,50);
 assert.equal(changes.$set?.minedTPC,undefined);
});

test('expired mining retains pending credits and racing claims retry the CAS (mock persistence)',async t=>{
 const state={_id:'507f1f77bcf86cd799439011',referralCode:'test',minedTPC:100,balance:0,isMining:true,lastMineAt:new Date(Date.now()-MINING_SESSION_MS-1000),transactions:[]};
 const hydrate=()=>User.hydrate(structuredClone(state));
 t.mock.method(User,'countDocuments',async()=>1);
 t.mock.method(User,'findById',async()=>hydrate());
 let injectCredit=true, guardRetry=0;
 t.mock.method(User,'findOneAndUpdate',async(filter,update)=>{
  if(filter.isMining){
   if(state.isMining!==filter.isMining||Number(state.lastMineAt)!==Number(filter.lastMineAt))return null;
  }
  if('minedTPC' in filter){
   if(injectCredit){state.minedTPC+=50;injectCredit=false;}
   if(state.minedTPC!==filter.minedTPC){guardRetry++;return null;}
  }
  assert.ok(!Object.hasOwn(update.$set||{},'minedTPC'));
  Object.assign(state,update.$set||{});
  for(const [k,v] of Object.entries(update.$inc||{}))state[k]+=v;
  if(update.$push?.transactions)state.transactions.push(update.$push.transactions);
  return hydrate();
 });
 const expired=[hydrate(),hydrate()];
 await Promise.all(expired.map(updateMiningRewards));
 assert.equal(state.minedTPC,100);
 assert.equal(state.balance,1000);
 assert.equal(state.transactions.length,1);
 const a=hydrate(),b=hydrate();
 const sums=await Promise.all([claimRewards(a),claimRewards(b)]);
 assert.ok(guardRetry>0);
 assert.equal(sums.reduce((n,v)=>n+v,0),150);
 assert.equal(state.minedTPC,0);
 assert.equal(state.balance,1150);
 assert.equal(state.transactions.filter(x=>x.type==='claim').length,1);
 assert.equal(resolveAccountBalance(hydrate()),1150);
 assert.equal(a.isModified('minedTPC'),false);
 assert.equal(b.isModified('balance'),false);
});
