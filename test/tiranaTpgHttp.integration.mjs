import test from 'node:test';
import assert from 'node:assert/strict';
import {createHmac, randomBytes, randomUUID} from 'node:crypto';
import {once} from 'node:events';
import {createRequire} from 'node:module';
const requireFromRouter=createRequire(new URL('../bot/routes/tiranaStore.js',import.meta.url));

const enabled = process.env.RUN_TIRANA_HTTP_INTEGRATION === '1';
const prefix = '/api/store/tirana-streets';

test('Tirana sandbox checkout through the signed Express router and disposable Mongo', {skip:!enabled, timeout:60_000}, async t => {
  const express=requireFromRouter('express');
  const [{default:User},{default:router}] = await Promise.all([
    import('../bot/models/User.js'), import('../bot/routes/tiranaStore.js')
  ]);
  const dbName = 'test_tirana_tpg_http_'+randomBytes(10).toString('hex');
  const uri = 'mongodb://127.0.0.1:27018/'+dbName+'?directConnection=true';
  const db = User.db;
  assert.equal(db.readyState,0,'do not run on a reused Mongo connection');
  const previous = Object.fromEntries(['NODE_ENV','TIRANA_TPG_SANDBOX_ENABLED','BOT_TOKEN'].map(k=>[k,process.env[k]]));
  const token = 'fixture-'+randomBytes(32).toString('hex');
  process.env.BOT_TOKEN = token;
  process.env.NODE_ENV = 'test';
  delete process.env.TIRANA_TPG_SANDBOX_ENABLED;
  const app = express();
  app.use(express.json());
  app.use(prefix,router);
  const server = app.listen(0,'127.0.0.1');
  t.after(async () => {
    try {
      server.closeAllConnections?.();
      if(server.listening) await new Promise((resolve,reject)=>server.close(err=>err?reject(err):resolve()));
    } finally {
      try {
        if(db.readyState===1 && db.host==='127.0.0.1' && db.name===dbName) await db.dropDatabase();
      } finally {
        try { if(db.readyState!==0) await db.close(); }
        finally {
          for(const [key,value] of Object.entries(previous)) {
            if(value===undefined) delete process.env[key]; else process.env[key]=value;
          }
        }
      }
    }
  });
  await once(server,'listening');
  const base='http://127.0.0.1:'+server.address().port+prefix;
  const request=async (path='',{body,headers={}}={})=>{
    const rsp=await fetch(base+path,{redirect:'error', headers:{...headers,...(body===undefined?{}:{'content-type':'application/json'})},
      ...(body===undefined?{}:{method:'POST',body:JSON.stringify(body)})});
    return {status:rsp.status, cache:rsp.headers.get('cache-control'),body:await rsp.json()};
  };
  const auth=(id,key=token)=>{
    const params=new URLSearchParams({auth_date:String(Math.floor(Date.now()/1000)),user:JSON.stringify({id,first_name:'Fixture'})});
    const canonical=[...params].map(([k,v])=>k+'='+v).sort().join('\n');
    const bytes=createHmac('sha256','WebAppData').update(key).digest();
    params.set('hash',createHmac('sha256',bytes).update(canonical).digest('hex'));
    return {'x-telegram-init-data':params.toString()};
  };
  const a={telegramId:81230,accountId:'tpg-http-a',balance:1_000_000},
    b={telegramId:81231,accountId:'tpg-http-b',balance:1_000_000};
  const headers=auth(a.telegramId);
  await t.test('default and missing-database requests are disabled before authentication',async()=>{
    assert.deepEqual(await request(),{status:503,cache:'private, no-store',body:{error:'tirana_purchases_disabled'}});
    process.env.TIRANA_TPG_SANDBOX_ENABLED='true';
    assert.equal((await request('',{headers})).status,503);
  });
  await db.openUri(uri,{serverSelectionTimeoutMS:8000});
  assert.equal(db.host,'127.0.0.1');
  assert.equal(db.name,dbName);
  await User.init();
  await User.create([a,b]);
  let item;
  const checkout=({requestId=randomUUID(),price=item.priceTPG,extra}={})=>{
    return {sku:item.sku,expectedPriceTPG:price,requestId,...extra};
  };
  await t.test('production mode and opt-out remain disabled with the fixture Mongo connected',async()=>{
    try {
      process.env.NODE_ENV='production';
      assert.equal((await request('',{headers})).status,503);
      process.env.NODE_ENV='test';
      delete process.env.TIRANA_TPG_SANDBOX_ENABLED;
      assert.equal((await request('',{headers})).status,503);
    } finally { process.env.NODE_ENV='test'; process.env.TIRANA_TPG_SANDBOX_ENABLED='true'; }
  });
  await t.test('reject unsigned and wrongly signed credentials and prevent mismatched account selection',async()=>{
    assert.equal((await request('',{headers:{'x-tpc-account-id':a.accountId}})).status,401);
    assert.equal((await request('',{headers:auth(a.telegramId,'invalid-fixture')})).status,401);
    assert.equal((await request('',{headers:{...headers,'x-tpc-account-id':b.accountId}})).status,404);
    const q=await request('',{headers});
    assert.equal(q.status,200);
    assert.equal(q.cache,'private, no-store');
    assert.equal(q.body.accountScope,a.accountId);
    assert.equal(q.body.balance,a.balance);
    assert.deepEqual(q.body.owned,[]);
    item=q.body.items.find(x=>x.sku==='tirana-armorCarrier');
    assert.ok(item?.priceTPG>0);
  });
  await t.test('malformed body and inaccurate checkout quote leave the balance and ledger unchanged',async()=>{
    assert.equal((await request('/purchase',{headers,body:checkout({extra:{accountId:b.accountId}})})).status,400);
    const stale=await request('/purchase',{headers,body:checkout({price:item.priceTPG+1})});
    assert.equal(stale.status,409);
    const account=await User.findOne({accountId:a.accountId}).lean();
    assert.equal(account.balance,a.balance);
    assert.equal(account.transactions.length,0);
  });
  await t.test('parallel and delayed receipt replay debit once and keep ownership scoped',async()=>{
    const body=checkout();
    const send=(currentHeaders=headers)=>request('/purchase',{headers:currentHeaders,body});
    const responses=await Promise.all([send(),send()]);
    assert.deepEqual(responses.map(x=>x.status),[200,200]);
    const [first,second]=responses.map(x=>x.body);
    assert.equal(first.receipt.transactionId,second.receipt.transactionId);
    assert.equal(responses.filter(x=>x.body.replayed===false).length,1);
    const retry=await send(auth(a.telegramId));
    assert.equal(retry.status,200);
    assert.equal(retry.body.replayed,true);
    assert.equal(retry.body.receipt.transactionId,first.receipt.transactionId);
    const view=await request('',{headers:auth(a.telegramId)});
    const other=await request('',{headers:auth(b.telegramId)});
    assert.deepEqual(view.body.owned,[item.sku]);
    assert.deepEqual(other.body.owned,[]);
    assert.equal(other.body.balance,b.balance);
    const account=await User.findOne({accountId:a.accountId}).lean();
    assert.equal(account.balance,a.balance-item.priceTPG);
    assert.equal(account.transactions.length,1);
    assert.equal(account.tiranaStoreEntitlements[0].transactionId,first.receipt.transactionId);
  });
});
