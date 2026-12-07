import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { createPrivateKey,createPublicKey,sign,randomBytes,randomUUID,createHash } from 'node:crypto';
import { mkdtemp,readFile,realpath,rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import mongoose from 'mongoose';
import { beginCell,Cell,contractAddress,storeStateInit,Address } from 'ton-core';
import User from '../bot/models/User.js';
import { openPresaleOrders } from '../bot/presale/presaleOrders.mjs';
import { createStandaloneTonPayerVerifier,normalizeStandaloneTonWallet } from '../bot/presale/standaloneTonPayer.mjs';
import { TPG_PRESALE_PILOT_TERMS as terms } from '../bot/presale/presalePilotTerms.mjs';
const domain='presale.tonplaygram.example', network='-239';
const sha=x=>createHash('sha256').update(x).digest();
const code=Cell.fromBase64((await readFile(new URL('./fixtures/presale-wallet-v4r2.b64',import.meta.url),'utf8')).trim());
const NOW=Math.floor(Date.now()/1000);
function prove(nonce,label){
 const seed=sha('public composed-presale fixture '+label);
 const k=createPrivateKey({key:Buffer.concat([Buffer.from('302e020100300506032b657004220420','hex'),seed]),format:'der',type:'pkcs8'});
 const pub=createPublicKey(k).export({format:'der',type:'spki'}).subarray(-32);
 const walletCode=code;
 const data=beginCell().storeUint(0,32).storeUint(698983191,32).storeBuffer(pub).storeBit(false).endCell();
 const a=contractAddress(0,{code:walletCode,data});
 const init=beginCell().store(storeStateInit({code:walletCode,data})).endCell().toBoc().toString('base64');
 const suffix=Buffer.alloc(8);suffix.writeBigUInt64LE(BigInt(NOW));
 const dlen=Buffer.alloc(4);dlen.writeUInt32LE(domain.length);
 const msg=sha(Buffer.concat([Buffer.from('ton-proof-item-v2/'),Buffer.alloc(4),a.hash,dlen,Buffer.from(domain),suffix,Buffer.from(nonce)]));
 const sig=sign(null,sha(Buffer.concat([Buffer.from('ffff746f6e2d636f6e6e656374','hex'),msg])),k);
 return {account:{address:a.toRawString(),chain:network,walletStateInit:init}, proof:{timestamp:NOW,domain:{value:domain,lengthBytes:domain.length},payload:nonce,signature:sig.toString('base64')}};
}
test('standalone proof reserves the final pack once, only for the linked Wallet', {timeout:120000}, async () => {
  assert.deepEqual(await (await openPresaleOrders()).issue(null), {status:'closed'});
  const binary=await realpath(process.env.MONGOMS_SYSTEM_BINARY);
  process.env.MONGOMS_RUNTIME_DOWNLOAD='false';
  const load=createRequire(process.env.TPG_PRESALE_TEST_DEPS || import.meta.url);
  const {MongoMemoryReplSet}=load('mongodb-memory-server');
  const dir=await mkdtemp(join(tmpdir(),'presale-orders-'));
  const repl=new MongoMemoryReplSet({binary:{version:'7.0.14',systemBinary:binary},
    instanceOpts:[{dbPath:dir,args:['--nounixsocket']}],
    replSet:{count:1,ip:'127.0.0.1',storageEngine:'wiredTiger'}});
  try {
    await repl.start();
    await mongoose.connect(repl.getUri(),{dbName:'presale_orders_fixture'});
    const collector='0:'+'1'.repeat(64), opensAt=NOW-100, closesAt=NOW+1000;
    const expected=await Promise.all(['linked','second'].map(label=>
      User.create({accountId:randomUUID(),balance:22,walletAddress:
        Address.parseRaw(prove('0'.repeat(64),label).account.address).toString()})));
    const [a,b]=expected.map(user=>({kind:'authenticated-standalone-webapp',accountId:user.accountId,
      sessionKey:randomBytes(32).toString('hex')}));
    const service=await openPresaleOrders({User,activation:'authorized-standalone-ton-presale',collectorAddress:collector,
      opensAt,closesAt,verifyPayer:createStandaloneTonPayerVerifier('https://'+domain),
      normalizeWalletAddress:normalizeStandaloneTonWallet,now:()=>NOW*1000});
    const db=User.db.db, allocation=db.collection('tpg_presale_allocation');
    await allocation.insertOne({_id:terms.offerVersion,collectorAddress:collector,opensAt,closesAt,
      cap:terms.maximumPacks,reserved:terms.maximumPacks-1});
    const signed=await service.issue(a);
    const {account,proof}=prove(signed.payload,'linked');
    assert.equal((await service.reserve(b,account,proof,2500)).status,'wallet_proof_invalid');
    assert.equal((await service.reserve({...a,sessionKey:b.sessionKey},account,proof,2500)).status,'wallet_proof_invalid');
    assert.equal((await service.reserve(a,{...account,chain:'-3'},proof,2500)).status,'wallet_proof_invalid');
    assert.equal((await service.reserve(a,account,{...proof,domain:{value:'not-ours.example',lengthBytes:16}},2500)).status,'wallet_proof_invalid');
    const impostor=prove((await service.issue(a)).payload,'second');
    assert.equal((await service.reserve(a,impostor.account,impostor.proof,2500)).status,'linked_wallet_required');
    for (const invalid of [0,10001,1.5,'2500',NaN]) {
      assert.equal((await service.reserve(a,account,proof,invalid)).status,'invalid_quantity');
    }
    const burst=await Promise.all(Array.from({length:6},()=>service.reserve(a,account,proof,2500)));
    const success=burst.filter(x=>x.status==='awaiting_payment');
    assert.equal(success.length,1);
    assert.equal(burst.filter(x=>x.status==='wallet_proof_invalid').length,5);
    assert.equal(success[0].paymentUnits,'1250000000');
    assert.equal(success[0].tokenUnits,'2500');
    const repeat=prove((await service.issue(a)).payload,'linked');
    assert.deepEqual(await service.reserve(a,repeat.account,repeat.proof,2500),success[0]);
    const last=prove((await service.issue(b)).payload,'second');
    assert.deepEqual(await service.reserve(b,last.account,last.proof,10000),{status:'allocation_unavailable'});
    const row=await db.collection('tpg_presale_checkout_orders').findOne({_id:success[0].orderId});
    assert.equal(row.buyerAccountId,a.accountId);
    assert.equal(row.verifiedPayerAddress,account.address);
    assert.equal(await db.collection('tpg_presale_checkout_orders').countDocuments(),1);
    assert.equal((await allocation.findOne({_id:terms.offerVersion})).reserved,terms.maximumPacks);
    assert.ok((await User.find({}).lean()).every(user=>user.balance===22));
  } finally {
    await mongoose.disconnect();
    await repl.stop({doCleanup:false});
    await rm(dir,{recursive:true,force:true});
  }
});
