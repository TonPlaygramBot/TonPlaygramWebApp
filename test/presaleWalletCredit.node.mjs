import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { randomUUID } from 'node:crypto';
import { mkdtemp,realpath,rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import mongoose from 'mongoose';
import User from '../bot/models/User.js';
import { createPresaleReceiptSettlement } from '../bot/presale/presaleReceiptSettlement.mjs';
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
      const {Cell,beginCell}=require(process.env.TPG_TON_CORE_TEST_ENTRY || '@ton/core');
      const second='8'.repeat(64), receiverHash='c'.repeat(64);
      const pending=row(second,users[1].accountId,receiverHash);
      delete pending.finalizedReceipt;
      pending.status='awaiting_payment';
      pending.paymentPresentedAt=new Date(170_000);
      pending.paymentRequestExpiresAt=190;
      pending.tokenUnits='2500';
      pending.paymentUnits='1250000000';
      await orders.insertOne(pending);
      const body=beginCell().storeUint(0,32).storeStringTail(second).endCell();
      let lookups=0, chainAmount='1250000001', masterchain=43, lookupMode='normal', receivedAt=201;
      let caseOrder=second, caseHash=receiverHash, caseBody=body;
      const fetchImpl=async(url,opts)=>{
        lookups++;
        assert.equal(url.origin,'https://toncenter.com');
        assert.equal(opts.method,'GET');
        if (url.pathname.endsWith('/masterchainInfo')) return {ok:true,json:async()=>({last:{workchain:-1,seqno:masterchain}})};
        const transaction={
          account:collector,hash:caseHash,now:receivedAt,mc_block_seqno:44,orig_status:'active',end_status:'active',
          description:{type:'ord',aborted:false,destroyed:false,
            credit_ph:{credit:pending.paymentUnits},compute_ph:{skipped:false,success:true,exit_code:0}},
          in_msg:{source:payer,destination:collector,value:chainAmount,bounced:false,hash:'d'.repeat(64),
            message_content:{body:caseBody.toBoc().toString('base64'),hash:caseBody.hash().toString('base64')}},
          out_msgs:[],
        };
        if (url.pathname.endsWith('/transactionsByMessage')) {
          assert.equal(url.searchParams.get('body_hash'),caseBody.hash().toString('hex'));
          assert.equal(url.searchParams.get('direction'),'in');
          assert.equal(url.searchParams.get('opcode'),'0');
          const distractor={...transaction,hash:'e'.repeat(64),in_msg:{...transaction.in_msg,source:'0:'+'3'.repeat(64)}};
          const transactions=lookupMode === 'ambiguous' ? [transaction,{...transaction,hash:'f'.repeat(64)}] :
            lookupMode === 'saturated' ? Array(10).fill(distractor) : [distractor,transaction];
          return {ok:true,json:async()=>({transactions})};
        }
        assert.equal(url.searchParams.get('hash'),caseHash);
        return {ok:true,json:async()=>({transactions:[transaction]})};
      };
      const settle=createPresaleReceiptSettlement({User,activation:'authorized-standalone-ton-presale',collectorAddress:collector,Cell,beginCell,fetchImpl});
      const request={orderId:second,transactionHash:receiverHash};
      assert.deepEqual(await createPresaleReceiptSettlement()(request),{status:'closed'});
      assert.equal((await settle(request)).status,'payment_not_matched');
      chainAmount=pending.paymentUnits;
      assert.equal((await settle(request)).status,'masterchain_not_confirmed');
      assert.equal((await orders.findOne({_id:second})).status,'awaiting_payment');
      assert.equal((await User.findById(users[1]._id).lean()).balance,41);
      masterchain=44;
      const noHash={orderId:second};
      lookupMode='ambiguous';
      assert.equal((await settle(noHash)).status,'payment_lookup_requires_review');
      lookupMode='saturated';
      assert.equal((await settle(noHash)).status,'payment_lookup_requires_review');
      lookupMode='normal';
      const burst=await Promise.all(Array.from({length:6},()=>settle(noHash)));
      assert.equal(burst.filter(x=>x.applied===true).length,1);
      assert.ok(burst.every(x=>x.status==='credited'));
      assert.equal((await orders.findOne({_id:second})).finalizedReceipt.source,'toncenter-v3-indexer');
      const lookupsBeforeRetry=lookups;
      assert.equal((await settle(noHash)).applied,false);
      assert.equal((await settle({...request,transactionHash:'e'.repeat(64)})).status,'payment_conflict');
      assert.equal(lookups,lookupsBeforeRetry);
      const delivered=await User.findById(users[1]._id).lean();
      assert.equal(delivered.balance,2541);
      assert.equal(delivered.transactions.length,1);
      assert.equal(delivered.transactions[0].amount,2500);
      assert.equal(await locks.countDocuments(),4);
      caseOrder='9'.repeat(64);caseHash='f'.repeat(64);receivedAt=1091;
      caseBody=beginCell().storeUint(0,32).storeStringTail(caseOrder).endCell();
      await orders.insertOne({...pending,_id:caseOrder});
      const lateResult=await settle({orderId:caseOrder});
      assert.deepEqual(lateResult,{status:'late_payment_requires_review'});
      const lateRow=await orders.findOne({_id:caseOrder});
      assert.equal(lateRow.status,'awaiting_payment');
      assert.equal(lateRow.latePaymentEvidence.transactionHash,caseHash);
      assert.equal((await User.findById(users[1]._id).lean()).balance,2541);
      assert.equal(await locks.countDocuments(),4);
    } finally {
      await mongoose.disconnect();
      await repl.stop({doCleanup:false});
      await rm(dir,{recursive:true,force:true});
    }
  });
