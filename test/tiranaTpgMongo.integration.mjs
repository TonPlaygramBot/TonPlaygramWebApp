import test from 'node:test';
import assert from 'node:assert/strict';
import {randomBytes} from 'node:crypto';

const enabled=process.env.RUN_TIRANA_MONGO_INTEGRATION==='1';
const id=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
const configEnv={NODE_ENV:'test', TIRANA_TPG_SANDBOX_ENABLED:'true'};

test('synthetic Tirana checkout survives database races and a real disconnect/reconnect', {skip:!enabled,timeout:60_000}, async t=>{
 const [{default:User},{verifiedSelfBalanceFilter},{resolveAccountBalance},
  {checkoutTiranaStore,tiranaStoreSandboxEnabled},{applyTiranaStoreDebit},
  {commitStoreAmmo,readStoreAmmo,SANDBOX_AMMO},{applyTiranaAmmoChange}] = await Promise.all([
   import('../bot/models/User.js'), import('../bot/utils/selfBalanceIdentity.js'), import('../bot/utils/userUtils.js'),
   import('../bot/utils/tiranaStoreCheckout.js'),import('../bot/utils/tiranaStoreMongo.js'),
   import('../bot/utils/tiranaStoreAmmo.js'),import('../bot/utils/tiranaStoreAmmoMongo.js')
 ]);
 // Constant loopback address; do not read any platform Mongo URL or config from the environment.
 const dbName='test_tirana_tpg_'+randomBytes(12).toString('hex');
 const uri='mongodb://127.0.0.1:27018/'+dbName+'?directConnection=true';
 const db=User.db;
 assert.equal(db.readyState,0,'the runner must not reuse a preconfigured account connection');
 const connect=async()=>{
  await db.openUri(uri,{serverSelectionTimeoutMS:8000});
  assert.equal(db.name,dbName);
  assert.equal(db.host,'127.0.0.1');
  assert.equal(tiranaStoreSandboxEnabled(configEnv,db),true);
 };
 t.after(async()=>{
  try {
   if(db.readyState===1 && db.name===dbName && db.host==='127.0.0.1') await db.dropDatabase();
  } finally { if(db.readyState!==0) await db.close(); }
 });
 await connect();
 await User.init();
 const a={telegramId:81001,accountId:'tpg-synthetic-telegram',balance:40},
  b={googleId:'tpg-synthetic-google',accountId:'tpg-synthetic-google',balance:40},
  c={telegramId:81003,accountId:'tpg-synthetic-race',balance:SANDBOX_AMMO.priceTPG},
  d={telegramId:81004,accountId:'tpg-synthetic-cross-kind',balance:40};
 await User.create([a,b,c,d]);
 const catalogue=new Map([['synthetic-portable',{entitlementId:'synthetic-item',priceTPG:12,type:'virtual-item'}]]);
 const forClaims=(claims)=>{
  const owner=verifiedSelfBalanceFilter(claims);
  assert.ok(owner);
  const load=()=>User.findOne(owner).lean();
  const io={load,resolveBalance:resolveAccountBalance,atomicApply:change=>applyTiranaAmmoChange(User,owner,change),
   atomicDebit:change=>applyTiranaStoreDebit(User,owner,change),catalog:catalogue};
  return {io,load,view:()=>readStoreAmmo(load),gear:n=>checkoutTiranaStore({...io,sku:'synthetic-portable',requestId:id(n)}),
   pack:n=>commitStoreAmmo({...io,action:'purchase',sku:SANDBOX_AMMO.sku,requestId:id(n)}),
   use:n=>commitStoreAmmo({...io,action:'consume',requestId:id(n)})};
 };
 let player=forClaims({telegramId:a.telegramId});
 await t.test('parallel gear and ammo retries debit once each; receipts match durable state',async()=>{
  const [first,second]=await Promise.all([player.gear(1),player.gear(1)]);
  assert.equal(first.status,200);assert.equal(second.status,200);
  assert.equal(first.body.receipt.transactionId,second.body.receipt.transactionId);
  assert.equal([first,second].filter(r=>r.body.replayed===false).length,1);
  const packs=await Promise.all([player.pack(2),player.pack(2)]);
  assert.equal(packs.filter(r=>r.body.replayed===false).length,1);
  assert.equal(packs.filter(r=>r.body.replayed===true).length,1);
  const s=await player.load();
  assert.equal(s.balance,40-12-SANDBOX_AMMO.priceTPG);
  assert.equal(s.transactions.length,2);
  assert.equal(s.tiranaAmmoReserve,SANDBOX_AMMO.rounds);
  assert.equal(s.tiranaStoreEntitlements[0].transactionId,s.transactions[0].transactionId);
  assert.equal(s.tiranaAmmoReceipts[0].transactionId,s.transactions[1].transactionId);
  assert.equal(s.transactions[0].amount,-s.tiranaStoreEntitlements[0].priceTPG);
  assert.equal(s.transactions[1].amount,-s.tiranaAmmoReceipts[0].charge);
  assert.equal(s.transactions[0].game,undefined);
  assert.equal(s.transactions[1].game,undefined);
  assert.deepEqual(JSON.parse(s.transactions[0].items[0]),{slug:'tiranastreets',type:'virtual-item',optionId:'synthetic-item',price:12});
  assert.deepEqual(JSON.parse(s.transactions[1].items[0]),{slug:'tiranastreets',type:'sandbox-ammo',optionId:SANDBOX_AMMO.sku,price:SANDBOX_AMMO.priceTPG});
 });
 await t.test('signed Google and Telegram claims isolate reserves and receipt ids',async()=>{
  const other=forClaims({googleId:b.googleId});
  assert.equal((await other.view()).body.reserve,0);
  assert.equal((await other.use(3)).body.error,'out_of_ammo');
  const result=await other.pack(2);
  assert.equal(result.status,200);
  const first=await player.load();
  assert.notEqual(result.body.receipt.transactionId,first.tiranaAmmoReceipts[0].transactionId);
  assert.equal(first.tiranaAmmoReserve,SANDBOX_AMMO.rounds);
 });
 await t.test('losing the checkout reply followed by an actual driver reconnect cannot charge again',async()=>{
  const write=player.io.atomicApply;
  player.io.atomicApply=async change=>{
   const committed=await write(change);
   assert.ok(committed);
   throw new Error('simulated transport lost the response after Mongo acknowledged the commit');
  };
  await assert.rejects(player.pack(4),/lost the response/);
  await db.close();
  await connect();
  player=forClaims({telegramId:a.telegramId});
  const replay=await player.pack(4);
  assert.equal(replay.status,200);assert.equal(replay.body.replayed,true);
  const s=await player.load();
  assert.equal(s.balance,40-12-2*SANDBOX_AMMO.priceTPG);
  assert.equal(s.transactions.length,3);
  assert.equal(s.tiranaAmmoReserve,2*SANDBOX_AMMO.rounds);
 });
 await t.test('parallel gear and ammo cannot claim the same checkout request ID',async()=>{
  const cross=forClaims({telegramId:d.telegramId});
  const [gear,pack]=await Promise.all([cross.gear(70),cross.pack(70)]);
  assert.equal([gear,pack].filter(r=>r.status===200).length,1);
  assert.equal([gear,pack].filter(r=>r.body.error==='request_conflict').length,1);
  const snapshot=await cross.load();
  assert.equal(snapshot.transactions.length,1);
  assert.equal(snapshot.balance,40-(gear.status===200?12:SANDBOX_AMMO.priceTPG));
  assert.equal(snapshot.tiranaStoreEntitlements.length+snapshot.tiranaAmmoReceipts.length,1);
  const replay=gear.status===200?await cross.gear(70):await cross.pack(70);
  assert.equal(replay.body.replayed,true);
 });
 await t.test('stale conflicting requests cannot overspend or consume the same last unit',async()=>{
  const race=forClaims({telegramId:c.telegramId});
  const buys=await Promise.all([race.pack(10),race.pack(11),race.pack(12)]);
  assert.equal(buys.filter(x=>x.status===200).length,1);
  assert.equal(buys.filter(x=>x.body.error==='insufficient_balance').length,2);
  for(let i=0;i<SANDBOX_AMMO.rounds-1;i++) assert.equal((await race.use(i+30)).status,200);
  const last=await Promise.all([race.use(60),race.use(61),race.use(62)]);
  assert.equal(last.filter(x=>x.status===200).length,1);
  assert.equal(last.filter(x=>x.body.error==='out_of_ammo').length,2);
  const s=await race.load();assert.equal(s.balance,0);assert.equal(s.transactions.length,1);assert.equal(s.tiranaAmmoReserve,0);
 });
});
