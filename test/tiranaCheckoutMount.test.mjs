import test from 'node:test';
import assert from 'node:assert/strict';
import {mountTiranaSandboxCheckout,TIRANA_SANDBOX_CHECKOUT_PATH} from '../bot/utils/mountTiranaSandboxCheckout.js';

test('production and test without explicit opt-in do not mount or load checkout',()=>{
 const never=()=>assert.fail('must not mount or load the router');
 for(const env of [{NODE_ENV:'production',TIRANA_TPG_SANDBOX_ENABLED:'true'},{NODE_ENV:'test'},{}])
   assert.equal(mountTiranaSandboxCheckout({use:never},{env,loadRouter:never}),false);
});
test('test server mounts normal checkout path and passes signed headers unchanged to router',async()=>{
 let handler, loads=0, calls=0;
 const router=(req,res)=>{calls++;assert.equal(req.headers['x-telegram-init-data'],'signed-fixture');res.statusCode=204;};
 const app={use(path,fn){assert.equal(path,TIRANA_SANDBOX_CHECKOUT_PATH);handler=fn;}};
 const env={NODE_ENV:'test',TIRANA_TPG_SANDBOX_ENABLED:'true'};
 const ok=mountTiranaSandboxCheckout(app,{env,loadRouter:async()=>{loads++;return {default:router};}});
 assert.equal(ok,true);assert.equal(loads,0);
 const req={headers:{'x-telegram-init-data':'signed-fixture'}}, a={},b={};
 await Promise.all([handler(req,a,assert.fail),handler(req,b,assert.fail)]);
 assert.deepEqual([a.statusCode,b.statusCode,loads,calls],[204,204,1,2]);
});
