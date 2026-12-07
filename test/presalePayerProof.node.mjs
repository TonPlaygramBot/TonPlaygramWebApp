import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {createPrivateKey,createPublicKey,sign,randomBytes} from 'node:crypto';
import {mkdtemp,readFile,realpath,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {beginCell,Cell,contractAddress,storeStateInit} from '@ton/core';
import {openIsolatedPayerProof} from '../bot/presale/isolatedPayerProof.mjs';
import {createIsolatedBoundOrder} from '../bot/presale/isolatedBoundOrder.mjs';
import {openIsolatedPresaleOrders} from '../bot/presale/isolatedMongoOrders.mjs';
import {createPresaleRehearsal} from '../bot/presale/presaleRehearsal.mjs';
import {createHash,createHmac,timingSafeEqual} from 'node:crypto';
import {createServer} from 'node:http';
import {once} from 'node:events';
import {runPresaleBrowser} from './fixtures/runPresaleBrowser.mjs';
import {createIsolatedPresaleHttp} from '../bot/presale/isolatedPresaleHttp.mjs';
const domain='checkout.example.invalid', network='fixture-ton';
const sha=x=>createHash('sha256').update(x).digest();
// Run explicitly with installed Mongo fixture dependencies and an existing 7.0.14 binary.
const binaryPath=process.env.MONGOMS_SYSTEM_BINARY;
if (!binaryPath) throw new Error('Set MONGOMS_SYSTEM_BINARY to the local MongoDB 7.0.14 binary');
const binary=await realpath(binaryPath);
const load=createRequire(process.env.TPG_PRESALE_TEST_DEPS || import.meta.url);
process.env.MONGOMS_RUNTIME_DOWNLOAD='false';
process.env.MONGOMS_SYSTEM_BINARY=binary;
process.env.MONGOMS_VERSION='7.0.14';
const {MongoMemoryReplSet}=load('mongodb-memory-server'), {MongoClient}=load('mongodb');
// Canonical code cell from ton-org/ton WalletContractV4; expected hash pinned in the verifier.
const code=Cell.fromBase64((await readFile(new URL('./fixtures/presale-wallet-v4r2.b64',import.meta.url),'utf8')).trim());
// Published code cell from ton-org/ton WalletContractV5R1, independently hash-checked.
const v5=Cell.fromBoc(Buffer.from((await readFile(new URL('./fixtures/presale-wallet-v5r1.hex', import.meta.url),'utf8')).trim(),'hex'))[0];
assert.equal(v5.hash().toString('hex'),'20834b7b72b112147e1b2fb457b84e74d1a30f04f737d4f62a668e9552d2b72f');
const NOW=Math.floor(Date.now()/1000);
function prove(nonce,label,{walletCode=code, useV5=false, auth=true, walletId, extensions=false}={}){
 const seed=sha('public composed-presale fixture '+label);
 const k=createPrivateKey({key:Buffer.concat([Buffer.from('302e020100300506032b657004220420','hex'),seed]),format:'der',type:'pkcs8'});
 const pub=createPublicKey(k).export({format:'der',type:'spki'}).subarray(-32);
 const cfg=beginCell();
 if (useV5) cfg.storeBit(auth);
 const data=cfg.storeUint(0,32).storeUint(walletId ?? (useV5 ? 0x7fffff11 : 698983191),32).storeBuffer(pub).storeBit(extensions).endCell();
 const a=contractAddress(0,{code:walletCode,data});
 const init=beginCell().store(storeStateInit({code:walletCode,data})).endCell().toBoc().toString('base64');
 const suffix=Buffer.alloc(8);suffix.writeBigUInt64LE(BigInt(NOW));
 const dlen=Buffer.alloc(4);dlen.writeUInt32LE(domain.length);
 const msg=sha(Buffer.concat([Buffer.from('ton-proof-item-v2/'),Buffer.alloc(4),a.hash,dlen,Buffer.from(domain),suffix,Buffer.from(nonce)]));
 const sig=sign(null,sha(Buffer.concat([Buffer.from('ffff746f6e2d636f6e6e656374','hex'),msg])),k);
 return {account:{address:a.toRawString(),chain:network,walletStateInit:init}, proof:{timestamp:NOW,domain:{value:domain,lengthBytes:domain.length},payload:nonce,signature:sig.toString('base64')}};
}
test('wallet payer proof is session-bound, expiring and consumed atomically across clients', {timeout:120000}, async () => {
  const suffix=randomBytes(8).toString('hex'), name='tpg_fixture_'+suffix;
  const path=await mkdtemp(join(await realpath(tmpdir()),'tpg-payer-'));
  const repl=new MongoMemoryReplSet({binary:{version:'7.0.14',systemBinary:binary},
    instanceOpts:[{dbPath:path,args:['--nounixsocket']}],
    replSet:{count:1,name,ip:'127.0.0.1',storageEngine:'wiredTiger'}});
  let client, otherClient;
  try {
    await repl.start();
    const uri=repl.getUri();
    client=await MongoClient.connect(uri);
    otherClient=await MongoClient.connect(uri);
    const state=(await client.db('admin').command({getCmdLineOpts:1})).parsed;
    assert.equal(state.storage.dbPath,path);
    const stat=await client.db('admin').command({serverStatus:1});
    assert.equal(stat.version,'7.0.14');
    assert.equal(Number(stat.pid),repl.servers[0].instanceInfo.instance.mongodProcess.pid);
    let at=NOW*1000;
    const opts={client,databaseName:'tpg_presale_isolated_payer_'+suffix,purpose:'isolated-presale-payer-proof',now:()=>at};
    await assert.rejects(openIsolatedPayerProof({...opts,databaseName:'production'}), /disposable/);
    const first=await openIsolatedPayerProof(opts);
    const second=await openIsolatedPayerProof({...opts,client:otherClient});
    const buyer={kind:'authenticated-presale-fixture',buyerId:'fixture:buyer',sessionId:'a'.repeat(64)};
    const {account,proof}=prove(await first.issue(buyer),'payer');
    assert.equal(await first.bind({...buyer,buyerId:'fixture:other'},account,proof),null);
    assert.equal(await first.bind({...buyer,sessionId:'b'.repeat(64)},account,proof),null);
    assert.equal(await first.bind(buyer,{...account,address:'0:'+'c'.repeat(64)},proof),null);
    assert.equal(await first.bind(buyer,{...account,publicKey:'c'.repeat(64)},proof),null);
    assert.equal(await first.bind(buyer,{...account,chain:'-239'},proof),null);
    assert.equal(await first.bind(buyer,account,{...proof,domain:{...proof.domain,lengthBytes:1}}),null);
    assert.equal(await first.bind(buyer,account,{...proof,signature:Buffer.alloc(64).toString('base64')}),null);
    const race=await Promise.all(Array.from({length:8},(_,i)=>(i%2?first:second).bind(buyer,account,proof)));
    assert.deepEqual(race.filter(Boolean),[{buyerId:buyer.buyerId,payerAddress:account.address}]);
    await client.close();
    const reopened=await openIsolatedPayerProof({...opts,client:otherClient});
    assert.equal(await reopened.bind(buyer,account,proof),null);
    const challenge=await second.issue(buyer);
    for (const options of [
      {walletCode:v5,useV5:true,auth:false},
      {walletCode:v5,useV5:true,walletId:0x7ffffffd},
      {walletCode:v5,useV5:true,extensions:true},
      {walletCode:beginCell().storeBit(1).endCell(),useV5:true},
    ]) {
      const candidate=prove(challenge,'w5',options);
      assert.equal(await second.bind(buyer,candidate.account,candidate.proof),null);
    }
    const modern=prove(challenge,'w5',{walletCode:v5,useV5:true});
    assert.deepEqual(await second.bind(buyer,modern.account,modern.proof),{buyerId:buyer.buyerId,payerAddress:modern.account.address});
    assert.equal(await second.bind(buyer,modern.account,modern.proof),null);
    const orderDb='tpg_presale_isolated_pilot_bound_'+suffix;
    const ledgerParams={databaseName:orderDb,purpose:'isolated-presale-preparation',pilotMode:true};
    const ledger=await openIsolatedPresaleOrders({...ledgerParams,client:otherClient});
    const createOrders=(orders,proofs)=>createIsolatedBoundOrder({ledger:orders,payerProof:proofs,
      purpose:'isolated-presale-bound-order',opensAt:NOW*1000-1,closesAt:NOW*1000+60_000,now:()=>at});
    const flow=createOrders(ledger,second);
    const restored={...buyer,sessionId:'d'.repeat(64)};
    assert.deepEqual(await flow.recover(restored),{status:'order_unavailable',canPay:false,canDeliver:false});
    assert.equal((await flow.reserve(restored,modern)).status,'payer_proof_required');
    const choices=await Promise.all(['one','two'].map(async label=>prove(await second.issue(buyer),label,{walletCode:v5,useV5:true})));
    const placed=await Promise.all(choices.map(choice=>flow.reserve(buyer,choice)));
    assert.equal(placed[0].orderId,placed[1].orderId);
    assert.match(placed[0].orderId,/^[a-f0-9]{64}$/);
    assert.ok(placed.every(entry=>!entry.canPay&&!entry.canDeliver));
    const order=await ledger.get(placed[0].orderId);
    assert.ok(choices.some(choice=>choice.account.address===order.fixturePayerAddress));
    const db=otherClient.db(orderDb);
    assert.equal(await db.collection('presale_fixture_pilot_reservations').countDocuments(),1);
    assert.equal((await db.collection('presale_meta').findOne({_id:'pilot_capacity'})).reserved,1);
    const restartedClient=await MongoClient.connect(uri);
    try {
      const restarted=await openIsolatedPresaleOrders({...ledgerParams,client:restartedClient});
      const restoredFlow=createOrders(restarted,second);
      assert.deepEqual(await restoredFlow.recover(restored),{status:'fixture_order_recovered',orderId:order._id,
        orderStatus:'awaiting_verified_payment',canPay:false,canDeliver:false});
      assert.equal((await restoredFlow.recover({...restored,buyerId:'fixture:other'})).status,'order_unavailable');
      const hash='f'.repeat(64);
      let lookup=0, payerAddress=choices.find(choice=>choice.account.address!==order.fixturePayerAddress).account.address;
      const settle=createPresaleRehearsal({enabled:true,ledger:restarted,
        resolveBinding:async()=>({payerAddress,recipientBindingId:order.recipientBindingId,policy:{
          purpose:'isolated-presale-evidence',id:order.paymentPolicyId,offerVersion:order.offerVersion,
          provider:'toncenter-v3',network:'mainnet',assetId:'native-ton',collectorId:'0:'+'4'.repeat(64),
          payerBindingId:payerAddress,opensAt:NOW-10,closesAt:NOW+10,
        }}),
        observe:async ({expected})=>{
          lookup++;
          assert.equal(expected.payerAddress,order.fixturePayerAddress);
          return {status:'provider_matched',trust:'toncenter-indexer-not-trustless-proof',provider:'toncenter-v3',
            network:'mainnet',receiptHash:hash,orderReference:order._id,paidUnits:'5000000000',blockTime:NOW,masterchainSeqno:1};
        },
      });
      const request={orderId:order._id,transactionHash:hash};
      assert.equal((await settle(restored,request)).status,'binding_unavailable');
      assert.equal(lookup,0);
      payerAddress=order.fixturePayerAddress;
      assert.equal((await settle(restored,request)).units,'10000');
      assert.equal((await settle(restored,request)).units,'10000');
      assert.equal(await db.collection('presale_receipts').countDocuments(),1);
      assert.equal(await db.collection('presale_fixture_wallet_history').countDocuments(),1);
      assert.equal((await ledger.getOutbox(order._id)).status,'blocked');
    } finally { await restartedClient.close(); }
    const key=randomBytes(32);
    const mac=value=>createHmac('sha256',key).update(value).digest();
    const cookie=(owner, session)=>{const value=owner+':'+session;return 'fixture_session='+value+':'+mac(value).toString('hex');};
    const getSignedFixtureIdentity=req=>{
      const match=/^fixture_session=(fixture:[a-z0-9-]+):([a-f0-9]{64}):([a-f0-9]{64})$/.exec(req.headers.cookie ?? '');
      if(!match || !timingSafeEqual(mac(match[1]+':'+match[2]),Buffer.from(match[3],'hex'))) return null;
      return {kind:'authenticated-presale-fixture',buyerId:match[1],sessionId:match[2]};
    };
    let handle;
    const mobileHtml=await readFile(new URL('./fixtures/presale-mobile-rehearsal.html',import.meta.url));
    const srv=createServer((req,res)=>{
      if (req.method==='GET' && ['/_fixture/presale/mobile-preview','/_fixture/presale/fake-wallet'].includes(req.url)) {
        res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store'});
        return res.end(req.url.endsWith('mobile-preview') ? mobileHtml : '<title>Fake wallet away page</title>');
      }
      return handle(req,res);
    });
    srv.listen(0,'127.0.0.1');
    await once(srv,'listening');
    const origin='http://127.0.0.1:'+srv.address().port;
    try {
      handle=createIsolatedPresaleHttp({purpose:'isolated-presale-loopback-http',origin,getSignedFixtureIdentity,
        orders:flow,payerProof:second});
      const sessionCookie=cookie('fixture:http-buyer','8'.repeat(64));
      const resumedCookie=cookie('fixture:http-buyer','9'.repeat(64));
      const send=async(path,{body,site=origin,identity=sessionCookie,extras={}}={})=>{
        const res=await fetch(origin+'/_fixture/presale/'+path,{method:body===undefined?'GET':'POST',
          headers:{cookie:identity,origin:site,...extras,...body===undefined?{}:{'content-type':'application/json'}},
          ...body===undefined?{}:{body:JSON.stringify(body)}});
        assert.equal(res.headers.get('cache-control'),'no-store');
        return {status:res.status,value:await res.json()};
      };
      assert.equal((await send('challenge',{body:{},site:'https://foreign.invalid'})).status,403);
      assert.equal((await send('challenge',{body:{},extras:{'x-forwarded-for':'127.0.0.1'}})).status,403);
      assert.equal((await send('challenge',{body:{},identity:sessionCookie.slice(0,-1)+'z'})).status,401);
      assert.equal((await send('order',{identity:resumedCookie})).status,404);
      const challenge=(await send('challenge',{body:{}})).value.payload;
      const proofHttp=prove(challenge,'http-w5',{walletCode:v5,useV5:true});
      assert.equal((await send('order',{body:{...proofHttp,buyerId:'fixture:buyer'}})).status,400);
      const bad=await send('order',{body:{...proofHttp,account:{...proofHttp.account,chain:'-239'}}});
      assert.deepEqual(bad,{status:422,value:{status:'wallet_not_verified',canPay:false,canDeliver:false}});
      const placedHttp=await send('order',{body:proofHttp});
      assert.equal(placedHttp.status,200);
      assert.equal(placedHttp.value.canPay,false);
      assert.equal(placedHttp.value.canDeliver,false);
      const recovered=await send('order',{identity:resumedCookie});
      assert.equal(recovered.value.orderId,placedHttp.value.orderId);
      assert.equal((await send('order',{identity:cookie('fixture:other','9'.repeat(64))})).status,404);
      if (process.env.TPG_PRESALE_CHROMIUM) {
        const other=cookie('fixture:other','9'.repeat(64));
        await runPresaleBrowser({binary:process.env.TPG_PRESALE_CHROMIUM, origin, cookie:sessionCookie,
          resumed:resumedCookie, other, orderId:placedHttp.value.orderId,
          inviteProof:{...proofHttp,account:{...proofHttp.account,chain:'-239'}},
        });
        console.log('Chromium portrait: recover, wallet-away/return, reload, other account, unsupported wallet, no payment controls passed.');
      }
      assert.equal(await db.collection('presale_fixture_pilot_reservations').countDocuments(),2);
      assert.equal(await db.collection('presale_receipts').countDocuments(),1);
    } finally {
      await new Promise((resolve,reject)=>srv.close(error=>error?reject(error):resolve()));
    }
    const exp=prove(await second.issue(buyer),'expired');
    at+=120_000;
    assert.equal(await second.bind(buyer,exp.account,exp.proof),null);
  } finally {
    await client?.close();
    await otherClient?.close();
    await repl.stop({doCleanup:false});
    await rm(path,{recursive:true,force:true});
  }
});
