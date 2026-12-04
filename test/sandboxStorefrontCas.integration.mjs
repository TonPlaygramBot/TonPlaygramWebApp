import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {randomBytes} from 'node:crypto';
import {createServer,connect} from 'node:net';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {setTimeout as delay} from 'node:timers/promises';
import {purchaseSandboxStorefront as purchase} from '../bot/utils/sandboxStorefrontCas.js';

const requireFromBot=createRequire(new URL('../bot/package.json',import.meta.url));
async function loopbackPort(){
 const binding=createServer();
 binding.listen({host:'127.0.0.1',port:0});
 await once(binding,'listening');
 const port=binding.address().port;
 await new Promise((resolve,reject)=>binding.close(error=>error?reject(error):resolve()));
 return port;
}
test('shared fixture CAS uses the intended predicates and update against isolated real MongoDB', {
 skip:process.env.RUN_STOREFRONT_CAS_MONGO!=='1', timeout:40_000
},async t=>{
 const executable=process.env.STOREFRONT_CAS_MONGOD;
 assert.ok(executable?.startsWith('/'),'provide an absolute path to a known mongod binary');
 const {MongoClient}=requireFromBot('mongodb');
 const port=await loopbackPort();
 const dbpath=await mkdtemp(join(tmpdir(),'storefront-cas-mongo-'));
 const child=spawn(executable,['--dbpath',dbpath,'--bind_ip','127.0.0.1','--port',String(port),
  '--nounixsocket','--setParameter','diagnosticDataCollectionEnabled=false'],{stdio:['ignore','pipe','pipe']});
 let tail='';const absorb=chunk=>{tail=(tail+chunk.toString()).slice(-2000);};
 child.stdout.on('data',absorb);child.stderr.on('data',absorb);
 const exited=new Promise(resolve=>{child.once('exit',resolve);child.once('error',resolve);});
 const client=new MongoClient('mongodb://127.0.0.1:'+port+'/?directConnection=true',{serverSelectionTimeoutMS:1000});
 t.after(async()=>{
  try{await client.close();}finally{
   if(child.pid&&child.exitCode===null&&child.signalCode===null)child.kill('SIGTERM');
   await exited;
   await rm(dbpath,{recursive:true,force:true});
  }
 });
 let ready=false;
 for(let attempt=0;attempt<100;attempt++){
  if(!child.pid||child.exitCode!==null||child.signalCode!==null)break;
  ready=await new Promise(resolve=>{
   const socket=connect(port,'127.0.0.1');
   socket.once('connect',()=>{socket.destroy();resolve(true);});
   socket.once('error',()=>{socket.destroy();resolve(false);});
  });
  if(ready)break;
  await delay(100);
 }
 assert.equal(ready,true,'private fixture Mongo must start: '+tail);
 await client.connect();
 const status=await client.db('admin').command({serverStatus:1});
 assert.equal(Number(status.pid),child.pid,'do not use an unrelated process on the selected port');
 const database='test_storefront_cas_'+randomBytes(10).toString('hex');
 const collection=client.db(database).collection('users');
 const accountId='fixture-'+randomBytes(8).toString('hex');
 await collection.insertOne({accountId,balance:25,transactions:[],poolRoyalInventory:{cue:['earned']}});
 const User={db:{host:'127.0.0.1',name:database,readyState:1},
   findOne:q=>({lean:()=>collection.findOne(q)}),
   findOneAndUpdate:(q,u)=>({lean:()=>collection.findOneAndUpdate(q,u,{returnDocument:'after',includeResultMetadata:false})})};
 const line={slug:'poolroyale',type:'cue',optionId:'fixture-sky',price:7};
 const catalog=new Map([['poolroyale:cue:fixture-sky',line]]);
 const deliver=(scratch)=>{
   scratch.poolRoyalInventory.cue.push(line.optionId);
   scratch.snookerRoyalInventory??={};
   scratch.airHockeyInventory??={};
   return {pool:[line],snooker:[],airHockey:[],unsupported:[]};
 };
 const run=()=>purchase({User,env:{NODE_ENV:'test',STOREFRONT_CAS_SANDBOX_ENABLED:'true'},catalog,deliver,
  resolvedAccountId:accountId,requestId:'00000000-0000-4000-8000-000000000037',items:[line],expectedTPG:7});
 const outcomes=await Promise.all([run(),run(),run()]);
 assert.equal(outcomes.every(x=>x.status===200),true);
 assert.equal(outcomes.filter(x=>x.body.replayed===false).length,1);
 const saved=await collection.findOne({accountId});
 assert.equal(saved.balance,18);
 assert.deepEqual(saved.poolRoyalInventory,{cue:['earned','fixture-sky']});
 assert.equal(saved.transactions.length,1);
 assert.deepEqual(saved.transactions[0].items,[line]);
 assert.equal((await run()).body.transactionId,saved.transactions[0].transactionId);
});
