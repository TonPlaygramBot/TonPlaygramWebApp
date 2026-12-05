import assert from 'node:assert/strict';
import test from 'node:test';
import { subscribeMessengerCallPush } from './messengerCallPushRelay.mjs';

const room='friend-call-39da464a-9d07-4edf-b47d-7d3fef57c105';
function fixture({ enabled=true, native=true, id='com.tonplaygram.messenger', appReady }={}) {
  const subscriptions=new Map(), results=[], calls=[];
  let now=1;
  const relay=subscribeMessengerCallPush({
    enabled, capacitor:{isNativePlatform:()=>native,getPlatform:()=>'android'},
    app:{getInfo:async()=>{calls.push('app'); if(appReady) await appReady; return {id};}},
    push:{addListener:async (type,handler)=>{
      subscriptions.set(type,handler);
      return {remove:async()=>subscriptions.delete(type)};
    }},
    dispatch:event=>results.push(event),clock:()=>now
  });
  return {relay, subscriptions,results,calls, advance:ms=>{now+=ms;}};
}

test('default-off browser and non-Messenger Android do not attach listeners',async()=>{
  for(const options of [{enabled:false},{native:false},{id:'com.tonplaygram.app'}]){
    const f=fixture(options);
    assert.equal(await f.relay.ready,false);
    assert.equal(f.subscriptions.size,0);
  }
});

test('native receive and tap forward only opaque IDs and suppress adjacent duplicates',async()=>{
  const f=fixture();
  assert.equal(await f.relay.ready,true);
  const onTap=f.subscriptions.get('pushNotificationActionPerformed');
  const onReceived=f.subscriptions.get('pushNotificationReceived');
  const data={type:'friendCall',roomId:room,callerName:'not trusted',url:'https://denied.example'};
  onReceived({data});
  onTap({notification:{data}});
  onReceived({data:{type:'friendCall',roomId:'https://denied.example/'}});
  onTap({notification:{data:{type:'friendRequest',roomId:room}}});
  assert.deepEqual(f.results,[{roomId:room}]);
  f.advance(4000);
  onTap({notification:{data}});
  assert.deepEqual(f.results,[{roomId:room},{roomId:room}]);
});

test('sign-out teardown removes both listeners and ignores a queued native callback',async()=>{
  const f=fixture();
  await f.relay.ready;
  const late=f.subscriptions.get('pushNotificationReceived');
  await f.relay.stop();
  assert.equal(f.subscriptions.size,0);
  late({data:{type:'friendCall',roomId:room}});
  assert.deepEqual(f.results,[]);
});

test('a sign-out before asynchronous platform check finishes cannot leak a listener',async()=>{
  let release;
  const f=fixture({appReady:new Promise(resolve=>{release=resolve;})});
  await f.relay.stop();
  release();
  assert.equal(await f.relay.ready,false);
  assert.equal(f.subscriptions.size,0);
});
