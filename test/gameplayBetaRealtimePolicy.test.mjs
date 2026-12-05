import assert from 'node:assert/strict';
import test from 'node:test';
import {denyGameplayBetaRealtimeHttp,gameplayBetaLocalOnlyRealtime} from '../bot/utils/gameplayBetaRealtimePolicy.js';
const opts={TONPLAYGRAM_GAMEPLAY_BETA_FINANCE_GUARD:'true'};
test('default Socket.IO options remain unchanged and local-only also disables Colyseus startup',()=>{
 assert.deepEqual(gameplayBetaLocalOnlyRealtime({}),{localOnly:false,socketOptions:{}});
 assert.deepEqual(gameplayBetaLocalOnlyRealtime({TONPLAYGRAM_GAMEPLAY_BETA_FINANCE_GUARD:'1'}),{localOnly:false,socketOptions:{}});
 assert.equal(gameplayBetaLocalOnlyRealtime(opts).localOnly,true);
});
test('all Engine.IO handshake transports stop before online game event dispatch',()=>{
 const {socketOptions}=gameplayBetaLocalOnlyRealtime(opts);
 for(const transport of ['polling','websocket']){
  let calls=0;
  socketOptions.allowRequest({url:'/socket.io/?transport='+transport},(error,allow)=>{
   calls++;assert.equal(error,'gameplay_beta_local_only');assert.equal(allow,false);
  });
  assert.equal(calls,1);
 }
});
test('online Chess HTTP gateway responds unavailable',()=>{
 const trace={};
 const res={set:(key,value)=>{trace[key]=value;return res},status:code=>{trace.status=code;return res},json:body=>{trace.body=body}};
 denyGameplayBetaRealtimeHttp({},res);
 assert.equal(trace.status,403);
 assert.equal(trace['Cache-Control'],'no-store');
 assert.equal(trace.body.code,'gameplay_beta_local_only');
});
