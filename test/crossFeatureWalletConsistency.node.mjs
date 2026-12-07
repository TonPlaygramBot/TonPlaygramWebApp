import assert from 'node:assert/strict';
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { createRequire } from 'node:module';
import { isAbsolute } from 'node:path';
import { pathToFileURL } from 'node:url';
import test from 'node:test';
import { applyTiranaStoreDebit } from '../bot/utils/tiranaStoreMongo.js';
import { checkoutTiranaStore } from '../bot/utils/tiranaStoreCheckout.js';

test('Welcome credit between Tirana checkout read and write keeps both exact Wallet entries', {timeout:60_000}, async () => {
  const { MONGOMS_SYSTEM_BINARY: binary, TPG_WALLET_TEST_DEPS: packages, TPG_WALLET_WELCOME_SERVICE: welcome } = process.env;
  for (const p of [binary, packages, welcome]) assert.ok(p && isAbsolute(p), 'explicit fixture dependencies required');
  const {claimWelcomeBonus} = await import(pathToFileURL(welcome));
  process.env.MONGOMS_RUNTIME_DOWNLOAD='false';
  const require = createRequire(packages);
  const {MongoMemoryReplSet}=require('mongodb-memory-server');
  const {MongoClient}=require('mongodb');
  const repl=await MongoMemoryReplSet.create({
    binary:{version:'7.0.14',systemBinary:binary},
    instanceOpts:[{args:['--nounixsocket']}],
    replSet:{count:1,ip:'127.0.0.1',storageEngine:'wiredTiger'}
  });
  const dbName='test_tirana_tpg_wallet_cross_'+randomBytes(8).toString('hex');
  let client;
  try {
    const mongoUri=repl.getUri(dbName);
    assert.equal(new URL(mongoUri).hostname,'127.0.0.1');
    client=await MongoClient.connect(mongoUri);
    const db=client.db(dbName), usersCollection='users', users=db.collection(usersCollection);
    assert.equal((await db.admin().buildInfo()).version,'7.0.14');
    // Thin native-driver adapter: exercise the exact production-shaped filter/update;
    // this fixture makes no claim about Mongoose casting, validation, or HTTP auth.
    const WalletModel={findOneAndUpdate:(filter,update,options)=>({lean:async()=>{
      const result=await users.findOneAndUpdate(filter,update,{returnDocument:'after',
        includeResultMetadata:true,projection:options.projection});
      return result.value;
    }})};
    const buyer={accountId:'cross-wallet-buyer',telegramId:8920023};
    await users.insertMany([{...buyer,balance:8_000,transactions:[]},
      {accountId:'cross-wallet-other',telegramId:8920024,balance:9_000,transactions:[]}]);
    const now=new Date(), at=n=>new Date(now.getTime()+n), campaignId='cross-wallet';
    const proofId=createHash('sha256').update(JSON.stringify([campaignId,buyer.accountId])).digest('hex');
    await db.collection('welcome_bonus_campaigns').insertOne({_id:campaignId,state:'open',termsApproved:true,
      startsAt:at(-30_000),endsAt:at(30_000),claimEndsAt:at(60_000),includeExisting:true,
      cap:20_000,credited:0,joinAmount:5_000,inviteAmount:5_000});
    await db.collection('welcome_bonus_eligibility').insertOne({_id:proofId,campaignId,accountId:buyer.accountId,
      signedJoin:true,joinedAt:at(-10_000),ledgerResolved:true,joinPreviouslyCredited:false,invitePreviouslyCredited:false});
    const grant=()=>claimWelcomeBonus({client,db,usersCollection,campaignId,selector:{telegramId:buyer.telegramId},now});
    const sku='tirana-fixture-gear', price=750, requestId=randomUUID();
    let debitAttempts=0;
    const buyArgs={catalog:new Map([[sku,{priceTPG:price,entitlementId:'fixture-gear',type:'virtual-item'}]]),
      load:()=>users.findOne(buyer),resolveBalance:row=>Math.max(row.balance, row.transactions.reduce((n,t)=>n+t.amount,0)),sku,requestId,clock:()=>now,
      atomicDebit: async candidate => {
        ++debitAttempts;
        if (debitAttempts===1) {
          assert.equal(candidate.account.balance,8_000);
          assert.deepEqual(await grant(),{status:'claimed',credited:5_000});
          assert.equal(await applyTiranaStoreDebit(WalletModel,buyer,candidate),null,'stale balance must not commit');
          return null;
        }
        assert.equal(candidate.account.balance,13_000);
        return applyTiranaStoreDebit(WalletModel,buyer,candidate);
      }
    };
    const bought=await checkoutTiranaStore(buyArgs);
    assert.equal(bought.status,200);
    assert.equal(debitAttempts,2);
    assert.equal(bought.body.balance,12_250);
    assert.equal((await checkoutTiranaStore(buyArgs)).body.replayed,true);
    assert.equal(debitAttempts,2);
    assert.deepEqual(await grant(),{status:'up_to_date',credited:0});
    const wallet=await users.findOne(buyer);
    assert.equal(wallet.balance,12_250);
    assert.deepEqual(wallet.transactions.map(t=>[t.type,t.amount]),[['airdrop',5_000],['storefront',-750]]);
    assert.equal(wallet.tiranaStoreEntitlements.length,1);
    assert.equal(wallet.tiranaStoreEntitlements[0].transactionId,wallet.transactions[1].transactionId);
    assert.equal(await db.collection('welcome_bonus_receipts').countDocuments({campaignId}),1);
    assert.equal((await db.collection('welcome_bonus_campaigns').findOne({_id:campaignId})).credited,5_000);
    const other=await users.findOne({telegramId:8920024});
    assert.equal(other.balance,9_000);
    assert.deepEqual(other.transactions,[]);
  } finally {
    await client?.close();
    await repl.stop();
  }
});
