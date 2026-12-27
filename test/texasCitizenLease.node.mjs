import test from 'node:test';import assert from 'node:assert/strict';import * as T from '../webapp/node_modules/three/build/three.module.js';
import {createTexasCitizenLease,texasCitizenSeatEligible,TEXAS_CITIZEN} from '../webapp/src/pages/Games/shared/texasCitizenLease.mjs';
const players=[{isHuman:true},{isHuman:false}],renderer={capabilities:{isWebGL2:true,maxTextureSize:8192}},valid={localAi:true,defaultFit:true,players,renderer,environment:{deviceMemory:8,hardwareConcurrency:8}};
const bytes=new Uint8Array(TEXAS_CITIZEN.bytes);
function fake(){const calls={requests:0,verifies:0,claims:0,closed:0,fetches:0,parses:0,discarded:[]};const source=new T.Group(),clone=new T.Group();
 const reservation={request(){calls.requests++;return TEXAS_CITIZEN},async verifyBytes(b){calls.verifies++;return b.byteLength===bytes.byteLength},claim(){calls.claims++;return true},close(){calls.closed++}};
 const fetcher=async()=>{calls.fetches++;return new Response(bytes,{headers:{'Content-Length':String(bytes.length)}})};
 const parse=async()=>{calls.parses++;return source};
 const discard=root=>calls.discarded.push(root.children.slice());
 return{calls,source,clone,opts:{reservation,fetcher,parse,discard}};
}
test('only local human against one to seven AI opponents and a capable renderer can be admitted',()=>{
 for(let count=2;count<=8;count++){
   const table=Array.from({length:count},(_,i)=>({isHuman:i===0}));
   assert.equal(texasCitizenSeatEligible({...valid,players:table}),true);
   table.at(-1).isOnlineRemote=true;
   assert.equal(texasCitizenSeatEligible({...valid,players:table}),false);
 }
 for(const bad of [{localAi:false},{defaultFit:false},{players:[players[0]]},{players:[...players,...Array(7).fill(players[1])]},{players:[...players,players[0]]},{players:[players[0],{isHuman:false,isOnlineRemote:true}]},{players:[{isHuman:false},players[1]]},{renderer:{capabilities:{isWebGL2:false,maxTextureSize:8192}}},{renderer:{capabilities:{isWebGL2:true,maxTextureSize:2048}}},{environment:{connection:{saveData:true}}},{environment:{deviceMemory:2}},{environment:{hardwareConcurrency:2}}])assert.equal(texasCitizenSeatEligible({...valid,...bad}),false);
});
test('one request, one parsed source, attach clone, teardown envelope dedups',async()=>{const f=fake(),lease=createTexasCitizenLease(f.opts);assert.equal(await lease.load(false),null);assert.equal(f.calls.fetches,0);assert.equal(await lease.load(true),f.source);assert.equal(await lease.load(true),null);assert.equal(lease.adopt(f.clone),true);assert.equal(lease.adopt(new T.Group()),false);lease.close();lease.close();assert.deepEqual(f.calls.discarded,[[f.source,f.clone]]);assert.equal(f.calls.fetches,1);assert.equal(f.calls.claims,1);assert.equal(lease.active(),false);});
test('wrong byte length never parses and never retries',async()=>{const f=fake();f.opts.fetcher=async()=>new Response(new Uint8Array(4));const lease=createTexasCitizenLease(f.opts);assert.equal(await lease.load(true),null);assert.equal(f.calls.verifies,0);assert.equal(f.calls.parses,0);assert.equal(await lease.load(true),null);});
test('wrong SHA or rig fails and retires source exactly once',async()=>{let f=fake();f.opts.reservation.verifyBytes=async()=>false;let lease=createTexasCitizenLease(f.opts);assert.equal(await lease.load(true),null);assert.equal(f.calls.parses,0);f=fake();f.opts.reservation.claim=()=>false;lease=createTexasCitizenLease(f.opts);assert.equal(await lease.load(true),null);assert.deepEqual(f.calls.discarded,[[f.source]]);});
test('late parse after close is immediately discarded, no resurrection',async()=>{const f=fake();let started,resolved;const begin=new Promise(r=>started=r);const finish=new Promise(r=>resolved=r);f.opts.parse=async()=>{started();return finish};const lease=createTexasCitizenLease(f.opts);const pending=lease.load(true);await begin;lease.close();assert.equal(await pending,null);resolved(f.source);await new Promise(r=>setTimeout(r,0));assert.equal(f.calls.discarded.length,1);assert.equal(lease.active(),false);});
test('catalog mismatch never fetches',async()=>{const f=fake();f.opts.reservation.request=()=>({...TEXAS_CITIZEN,sha256:'wrong'});const lease=createTexasCitizenLease(f.opts);assert.equal(await lease.load(true),null);assert.equal(f.calls.fetches,0);});
