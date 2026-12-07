import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {mkdtemp,realpath,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createPresaleReconciler} from '../bot/presale/presaleReconciliation.mjs';
import {TPG_PRESALE_PILOT_TERMS as terms} from '../bot/presale/presalePilotTerms.mjs';

test('background payment recovery survives worker restart without a browser and holds ambiguity', {timeout:120000}, async () => {
  const load=createRequire(process.env.TPG_PRESALE_TEST_DEPS||import.meta.url);
  const {MongoClient}=load('mongodb'), {MongoMemoryReplSet}=load('mongodb-memory-server');
  const binary=await realpath(process.env.MONGOMS_SYSTEM_BINARY), dir=await mkdtemp(join(tmpdir(),'tpg-reconcile-'));
  process.env.MONGOMS_RUNTIME_DOWNLOAD='false';
  const repl=new MongoMemoryReplSet({binary:{version:'7.0.14',systemBinary:binary},
    instanceOpts:[{dbPath:dir,args:['--nounixsocket']}],replSet:{count:1,ip:'127.0.0.1',storageEngine:'wiredTiger'}});
  let client;
  try {
    await repl.start();client=await MongoClient.connect(repl.getUri());
    const orders=client.db('presale_reconciliation_fixture').collection('tpg_presale_checkout_orders');
    const collectorAddress='0:'+'1'.repeat(64);
    let clock=1_800_000_000_000;
    const row=(id,extra)=>({_id:id.repeat(64),offerVersion:terms.offerVersion,collectorAddress,status:'awaiting_payment',
      opensAt:clock/1000-10,...extra});
    const older=new Date(clock-3000), withPrompt={paymentPresentedAt:older};
    await orders.insertMany([row('1',withPrompt),row('2',{status:'payment_finalized'}),
      row('3',withPrompt),row('4',{}),row('5',withPrompt),
      row('6',{...withPrompt,collectorAddress:'0:'+'2'.repeat(64)}),
      row('7',{...withPrompt,reconcileLease:'old-worker',reconcileLeaseUntil:new Date(clock+5000)})]);
    const calls=[];
    const settle=async({orderId})=>{
      const key=orderId[0];calls.push(key);
      if(key==='3')return {status:'payment_lookup_requires_review'};
      if(key==='5'&&calls.filter(x=>x==='5').length===1)return {status:'provider_unavailable'};
      return {status:'credited'};
    };
    const create=()=>createPresaleReconciler({orders,collectorAddress,settle,now:()=>clock});
    const one=create(),two=create();await one.initialize();
    await Promise.all([one.runOnce(),two.runOnce()]);
    assert.deepEqual([...calls].sort(),['1','2','3','5']);
    assert.deepEqual((await orders.find({creditedAt:{$exists:true}}).sort({_id:1}).toArray()).map(x=>x._id[0]),['1','2']);
    assert.equal((await orders.findOne({_id:'3'.repeat(64)})).reconcileLastStatus,'payment_lookup_requires_review');
    assert.ok((await orders.findOne({_id:'3'.repeat(64)})).reconcileReviewAt);
    clock+=121_000; // provider back and dead worker's lease recovered
    const reboot=create();
    assert.equal(await reboot.runOnce(),2);
    assert.deepEqual([...calls].sort(),['1','2','3','5','5','7']);
    assert.deepEqual((await orders.find({creditedAt:{$exists:true}}).sort({_id:1}).toArray()).map(x=>x._id[0]),['1','2','5','7']);
    assert.equal(await reboot.runOnce(),0);
  } finally {
    await client?.close();await repl.stop({doCleanup:false});await rm(dir,{recursive:true,force:true});
  }
});
