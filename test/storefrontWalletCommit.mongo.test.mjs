import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {buildStorefrontWalletUpdate,commitExistingStorefront} from '../bot/utils/storefrontWalletCommit.js';
const require=createRequire(new URL('../bot/package.json',import.meta.url));
test('real loopback Mongo preserves a concurrent ledger append and inventory grant',
 {skip:!process.env.WELCOME_TEST_MONGOD},async()=>{
 const {MongoMemoryReplSet}=require('mongodb-memory-server');
 const {MongoClient}=createRequire(require.resolve('mongodb-memory-server-core'))('mongodb');
 const repl=await MongoMemoryReplSet.create({binary:{systemBinary:process.env.WELCOME_TEST_MONGOD},
  instanceOpts:[{args:['--nounixsocket']}],replSet:{count:1,ip:'127.0.0.1',storageEngine:'wiredTiger'}});
 const client=new MongoClient(repl.getUri());
 try{
  await client.connect();
  const users=client.db('tpg_storefront_fixture').collection('users');
  const row={_id:'account',accountId:'account',telegramId:77,balance:20,transactions:[{amount:20}],
   poolRoyalInventory:{cue:['original']},snookerRoyalInventory:{},airHockeyInventory:{}};
  await users.insertOne(row);
  const load=()=>users.findOne({_id:row._id});
  let attempt=0;
  const result=await commitExistingStorefront({load,canAccess:()=>true,items:[{slug:'poolroyale',type:'cue',optionId:'new',price:5}],totalPrice:5,
   deliver:(staged,items)=>{
    staged.poolRoyalInventory={cue:[...staged.poolRoyalInventory.cue,items[0].optionId]};
    return {pool:items,snooker:[],airHockey:[],unsupported:[]};
   },
   commit:async change=>{
    const {filter,update}=buildStorefrontWalletUpdate(change);
    if(++attempt===1){
     await users.updateOne({_id:row._id},{$inc:{balance:30},$push:{transactions:{amount:30}},
      $addToSet:{'poolRoyalInventory.cue':'concurrent'}});
    }
    const write=await users.updateOne(filter,update);
    if(attempt===1)assert.equal(write.modifiedCount,0);
    return write.modifiedCount===1;
   }});
  assert.equal(result.status,200);
  const stored=await load();
  assert.equal(stored.balance,45);
  assert.deepEqual(stored.transactions.map(tx=>tx.amount),[20,30,-5]);
  assert.deepEqual(stored.poolRoyalInventory.cue,['original','concurrent','new']);
  assert.equal(attempt,2);
 }finally{await client.close();await repl.stop();}
});
