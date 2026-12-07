import assert from 'node:assert/strict';
import {createHmac,randomBytes} from 'node:crypto';
import {createRequire} from 'node:module';
import {once} from 'node:events';
import test from 'node:test';
import {mountTiranaSandboxCheckout} from '../bot/utils/mountTiranaSandboxCheckout.js';
import {mergeStoreTransactions} from '../webapp/src/utils/storeTransactions.js';
import {createTiranaVirtualCheckout} from '../webapp/src/games/tiranastreets-november/weaponStoreCheckout.mjs';

const enabled=process.env.RUN_TIRANA_MONGO_INTEGRATION==='1';
const require=createRequire(new URL('../bot/package.json',import.meta.url));
const fixtureKey='synthetic-tirana-checkout-token-not-a-real-bot';
function signedTelegram(id){
 const fields=new URLSearchParams({auth_date:String(Math.floor(Date.now()/1000)),user:JSON.stringify({id})});
 const secret=createHmac('sha256','WebAppData').update(fixtureKey).digest();
 fields.set('hash',createHmac('sha256',secret).update([...fields.entries()].map(([k,v])=>k+'='+v).sort().join('\n')).digest('hex'));
 return fields.toString();
}

test('actual signed Express purchase, persisted debit and ownership restoration through Mongoose',
 {skip:!enabled,timeout:45_000},async t=>{
 const express=require('express');
 const {default:User}=await import('../bot/models/User.js');
 assert.equal(User.db.readyState,0);
 const envKeys=['NODE_ENV','TIRANA_TPG_SANDBOX_ENABLED','BOT_TOKEN'];
 const prior=Object.fromEntries(envKeys.map(key=>[key,process.env[key]]));
 process.env.NODE_ENV='test';
 process.env.TIRANA_TPG_SANDBOX_ENABLED='true';
 process.env.BOT_TOKEN=fixtureKey;
 const database='test_tirana_tpg_http_'+randomBytes(8).toString('hex');
 const db=User.db;
 const uri='mongodb://127.0.0.1:27018/'+database+'?directConnection=true';
 const connect=async()=>{
  await db.openUri(uri,{serverSelectionTimeoutMS:8000});
  assert.equal(db.host,'127.0.0.1');
  assert.equal(db.name,database);
 };
 let server;
 t.after(async()=>{
  try{
   if(server?.listening)await new Promise(resolve=>server.close(resolve));
   if(db.readyState===1&&db.name===database&&db.host==='127.0.0.1')await db.dropDatabase();
  }finally{
   if(db.readyState!==0)await db.close();
   for(const key of envKeys){
    if(prior[key]===undefined)delete process.env[key];else process.env[key]=prior[key];
   }
  }
 });
 await connect();
 await User.init();
 const buyer={accountId:'fixture-gear-buyer',telegramId:8920001,balance:6000};
 const other={accountId:'fixture-gear-other',telegramId:8920002,balance:6000};
 await User.create([buyer,other]);
 const app=express();
 app.disable('x-powered-by');
 app.use(express.json({limit:'4kb'}));
 assert.equal(mountTiranaSandboxCheckout(app),true);
 const {default:storeRoutes}=await import('../bot/routes/store.js');
 app.use('/api/store',storeRoutes);
 app.use((_err,_req,res,_next)=>res.status(500).json({error:'checkout_fixture_failed'}));
 server=app.listen(0,'127.0.0.1');
 await once(server,'listening');
 const origin='http://127.0.0.1:'+server.address().port;
 const signedHeaders={
  'X-Telegram-Init-Data':signedTelegram(buyer.telegramId),'X-Tpc-Account-Id':buyer.accountId
 };
 const readBalance=()=>fetch(origin+'/api/store/tirana-streets/balance',{headers:signedHeaders});
 assert.notEqual((await fetch(origin+'/api/store/tirana-streets/balance')).status,200);
 const wrongAccount=await fetch(origin+'/api/store/tirana-streets/balance',{headers:{
  ...signedHeaders,'X-Tpc-Account-Id':other.accountId
 }});
 assert.equal(wrongAccount.status,409);
 const legacyPurchase=await fetch(origin+'/api/store/tirana-streets/purchase',{
  method:'POST',headers:{...signedHeaders,'Content-Type':'application/json'},body:'{}'
 });
 assert.equal(legacyPurchase.status,404);
 const startingBalance=await readBalance();
 assert.equal(startingBalance.status,200);
 assert.equal(startingBalance.headers.get('Cache-Control'),'private, no-store');
 assert.deepEqual(await startingBalance.json(),{balance:buyer.balance});
 const retryId='00000000-0000-4000-8000-000000009012';
 let loseReplyOnce=false;
 function clientFor(user,storageMap){
  const request=async(path,{method='GET',body}={})=>{
   const reply=await fetch(origin+path,{method,headers:{
    'Content-Type':'application/json','X-Telegram-Init-Data':signedTelegram(user.telegramId),
    'X-Tpc-Account-Id':user.accountId
   },body:body===undefined?undefined:JSON.stringify(body)});
   assert.equal(reply.headers.get('Cache-Control'),'private, no-store');
   const json=await reply.json();
   if(method==='POST'&&loseReplyOnce){
    loseReplyOnce=false;
    assert.equal(reply.status,200);
    return {error:'synthetic response lost after commit'};
   }
   assert.equal(reply.status,200,JSON.stringify(json));
   return json;
  };
  return createTiranaVirtualCheckout({sessionId:()=>user.accountId,
   storage:{getItem:k=>storageMap.get(k)??null,setItem:(k,v)=>storageMap.set(k,v),removeItem:k=>storageMap.delete(k)},
   uuid:()=>retryId,get:path=>request(path),post:(path,body)=>request(path,{method:'POST',body})});
 }
 const pending=new Map();
 const buyerClient=clientFor(buyer,pending);
 const quote=await buyerClient.quote();
 assert.equal(quote.accountId,buyer.accountId);
 assert.equal(quote.balanceTPG,buyer.balance);
 assert.deepEqual(quote.ownedWeaponIds,[]);
 const virtualMolotov=quote.items.filter(x=>x.entitlementId==='polyMolotov01Attack');
 assert.equal(virtualMolotov.length,1);
 assert.equal(virtualMolotov[0].priceTPG,100);
 assert.equal(virtualMolotov[0].delivery,'one_time_unlock');
 const offer=quote.items.find(x=>x.entitlementId==='scope4x');
 assert.ok(offer,'the established server catalogue must provide the fixture gear SKU');
 loseReplyOnce=true;
 await assert.rejects(buyerClient.buy(quote,offer.sku),/Purchase not confirmed/);
 await db.close();
 await connect();
 const reopened=clientFor(buyer,pending);
 const bought=await reopened.buy(quote,offer.sku);
 assert.deepEqual(bought.ownedWeaponIds,[offer.entitlementId]);
 assert.equal(bought.balanceTPG,buyer.balance-offer.priceTPG);
 assert.equal(pending.size,0);
 const cleanClient=clientFor(buyer,new Map());
 assert.deepEqual((await cleanClient.quote()).ownedWeaponIds,[offer.entitlementId]);
 assert.deepEqual((await clientFor(other,new Map()).quote()).ownedWeaponIds,[]);
 const row=await User.findOne({accountId:buyer.accountId}).lean();
 assert.equal(row.balance,buyer.balance-offer.priceTPG);
 const paidBalance=await readBalance();
 assert.equal(paidBalance.status,200);
 assert.deepEqual(await paidBalance.json(),{balance:buyer.balance-offer.priceTPG});
 assert.equal(row.transactions.length,1);
 assert.equal(row.tiranaStoreEntitlements.length,1);
 const history=mergeStoreTransactions(row.transactions,buyer.accountId);
 assert.equal(history.length,1);
 assert.equal(history[0].type,'store');
 assert.equal(history[0].game,undefined);
 assert.equal(history[0].detail,'Tirana Streets Store purchase');
 assert.deepEqual(JSON.parse(history[0].items[0]),{
  slug:'tiranastreets',type:offer.type,optionId:offer.entitlementId,price:offer.priceTPG
 });
 assert.equal(row.transactions[0].amount,-offer.priceTPG);
 assert.equal(row.transactions[0].transactionId,row.tiranaStoreEntitlements[0].transactionId);
 assert.equal(row.tiranaStoreEntitlements[0].entitlementId,offer.entitlementId);
 assert.equal((await User.findOne({accountId:other.accountId}).lean()).balance,other.balance);
});
