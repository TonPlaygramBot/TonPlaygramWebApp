import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { randomUUID } from 'node:crypto';
import { mkdtemp,realpath,rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import mongoose from 'mongoose';
import User from '../bot/models/User.js';
import { createPresaleWalletCredit } from '../bot/presale/presaleWalletCredit.mjs';
import { TPG_PRESALE_PILOT_TERMS as terms } from '../bot/presale/presalePilotTerms.mjs';

test('closed default, finalized receiver payment credits actual Wallet only once and rolls back on failure',
  {timeout:120_000},async () => {
    assert.deepEqual(await createPresaleWalletCredit()('ignored'),{status:'closed'});
    assert.ok(process.env.MONGOMS_SYSTEM_BINARY);
    const binary=await realpath(process.env.MONGOMS_SYSTEM_BINARY);
    process.env.MONGOMS_RUNTIME_DOWNLOAD='false';
    process.env.MONGOMS_VERSION='7.0.14';
    const require=createRequire(process.env.TPG_PRESALE_TEST_DEPS || import.meta.url);
    const {MongoMemoryReplSet}=require('mongodb-memory-server');
    const dir=await mkdtemp(join(tmpdir(),'presale-credit-'));
    const repl=new MongoMemoryReplSet({binary:{version:'7.0.14',systemBinary:binary},
      instanceOpts:[{dbPath:dir,args:['--nounixsocket']}],
      replSet:{count:1,ip:'127.0.0.1',storageEngine:'wiredTiger'}});
    try {
      await repl.start();
      await mongoose.connect(repl.getUri(),{dbName:'presale_wallet_credit_fixture'});
      const conn=User.db.db;
      assert.equal((await conn.admin().command({serverStatus:1})).version,'7.0.14');
      const users=await User.create([{accountId:randomUUID(),balance:12.25},{accountId:randomUUID(),balance:41}]);
      const collector='0:'+'1'.repeat(64), payer='0:'+'2'.repeat(64), hash='3'.repeat(64);
      const order='4'.repeat(64), duplicate='5'.repeat(64), unavailable='6'.repeat(64), late='7'.repeat(64);
      const orders=conn.collection('tpg_presale_checkout_orders');
      const locks=conn.collection('tpg_presale_wallet_credit_keys');
      const row=(id,buyerAccountId,transactionHash,receivedAt=150)=>({_id:id,buyerAccountId,status:'payment_finalized',
        verifiedPayerAddress:payer,collectorAddress:collector,offerVersion:terms.offerVersion,
        tokenUnits:terms.tokenUnits,paymentUnits:terms.paymentUnits,opensAt:100,closesAt:200,
        finalizedReceipt:{network:'ton-mainnet',asset:'native-ton',transactionHash,orderReference:id,payerAddress:payer,
          collectorAddress:collector,paymentUnits:terms.paymentUnits,finalized:true,success:true,bounced:false,masterchainSeqno:20,receivedAt}});
      await orders.insertMany([
        row(order,users[0].accountId,hash),row(duplicate,users[1].accountId,hash),
        row(unavailable,randomUUID(),'a'.repeat(64)),row(late,users[1].accountId,'b'.repeat(64),200),
      ]);
      const credit=createPresaleWalletCredit({User,activation:'authorized-standalone-ton-presale',collectorAddress:collector});
      assert.equal((await credit(late)).status,'payment_pending');
      const concurrent=await Promise.all(Array.from({length:8},()=>credit(order)));
      assert.equal(concurrent.filter(x=>x.applied).length,1);
      assert.ok(concurrent.every(x=>x.status==='credited'));
      await assert.rejects(credit(duplicate),/already assigned/);
      await assert.rejects(credit(unavailable),/could not be reconciled/);
      const [winner,other]=await Promise.all(users.map(user=>User.findById(user._id).lean()));
      assert.equal(winner.balance,10012.25);
      assert.equal(winner.transactions.length,1);
      assert.equal(winner.transactions[0].txHash,hash);
      assert.equal(other.balance,41);
      assert.equal(other.transactions.length,0);
      assert.equal(await locks.countDocuments(),2);
    } finally {
      await mongoose.disconnect();
      await repl.stop({doCleanup:false});
      await rm(dir,{recursive:true,force:true});
    }
  });
