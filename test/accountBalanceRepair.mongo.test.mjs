import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {accountBalanceRepairFilter,resolveAccountReadSnapshot} from '../bot/utils/accountBalanceRepair.js';
const require=createRequire(new URL('../bot/package.json',import.meta.url));
test('real Mongo CAS reconciles a genuine shortfall and preserves a concurrent wallet write',
 {skip:!process.env.WELCOME_TEST_MONGOD},async()=>{
 const {MongoMemoryReplSet}=require('mongodb-memory-server');
 const {MongoClient}=createRequire(require.resolve('mongodb-memory-server-core'))('mongodb');
 const repl=await MongoMemoryReplSet.create({binary:{systemBinary:process.env.WELCOME_TEST_MONGOD},
  instanceOpts:[{args:['--nounixsocket']}],replSet:{count:1,ip:'127.0.0.1',storageEngine:'wiredTiger'}});
 const client=new MongoClient(repl.getUri());
 try{
  await client.connect();
  const users=client.db('tpg_read_cas_fixture').collection('users');
  const row={_id:'account',accountId:'account',telegramId:71,balance:20,transactions:[{amount:31}]};
  const reload=()=>users.findOne({_id:row._id});
  const repair=(user,prior,target)=>users.updateOne(accountBalanceRepairFilter(user,prior,target),{$set:{balance:target}});
  const read=(initial,atomicRepair=repair)=>resolveAccountReadSnapshot({initial,atomicRepair,reload,
    canRead:user=>user.telegramId===71,resolveBalance:user=>Math.max(user.balance,user.transactions.reduce((a,b)=>a+b.amount,0))});
  await users.insertOne(row);
  assert.equal((await read(await reload())).balance,31);
  assert.equal((await reload()).balance,31);
  await users.replaceOne({_id:row._id},row);
  let raced=false;
  const fresh=await read(await reload(),async(...args)=>{
   if(raced)return repair(...args);
   raced=true;
   await users.updateOne({_id:row._id},{$inc:{balance:52},$push:{transactions:{amount:52}}});
   const stale=await repair(...args);
   assert.equal(stale.modifiedCount,0);
   return stale;
  });
  // The new read may now repair 72 persisted to 83 represented by the full
  // ledger. No stale repair can discard the new 52 TPG or its transaction.
  assert.equal(fresh.balance,83);
  assert.equal((await reload()).balance,83);
  assert.deepEqual((await reload()).transactions.map(r=>r.amount),[31,52]);
  await users.replaceOne({_id:row._id},row);
  const stale=await reload();
  await users.updateOne({_id:row._id},{$push:{transactions:{amount:-11}}});
  assert.equal((await repair(stale,20,31)).modifiedCount,0);
  assert.equal((await reload()).balance,20);
 }finally{await client.close();await repl.stop();}
});
