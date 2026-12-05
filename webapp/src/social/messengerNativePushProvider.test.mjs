import assert from 'node:assert/strict';
import test from 'node:test';
import { makeMessengerNativePushProvider } from './messengerNativePushProvider.mjs';

function fixture({native=true,id='com.tonplaygram.messenger',offline=false}={}) {
  const calls=[];
  const listeners=new Map();
  let record=null;
  const config={
    Capacitor:{isNativePlatform:()=>native,getPlatform:()=>'android'},
    app:{getInfo:async()=>{calls.push('app');return {id};}},
    push:{
      checkPermissions:async()=>({receive:'granted'}),
      requestPermissions:async()=>{throw new Error('already granted');},
      addListener:async(event,handler)=>{listeners.set(event,handler);return {remove:async()=>listeners.delete(event)};},
      register:async()=>{calls.push('register');listeners.get('registration')?.({value:'synthetic-token'});},
      removeAllDeliveredNotifications:async()=>{calls.push('clear-tray');}
    },
    journal:{
      read:async()=>({record}),
      invalidateToken:async()=>{calls.push('unregister');},
      write:async(input)=>{record=input.record;},
      clear:async()=>{record=null;calls.push('clear-journal');}
    },
    apiOrigin:'https://staging.example.test',
    getCredentials:()=>({telegramInitData:'synthetic-signed-fixture'}),
    request:async (url,req)=>{
      assert.equal(url.origin,'https://staging.example.test');
      assert.equal(req.headers['X-Telegram-Init-Data'],'synthetic-signed-fixture');
      assert.equal(req.credentials,'omit');
      const endpoint=url.pathname.split('/').at(-1);
      calls.push(endpoint);
      if (offline && endpoint==='revoke') throw new Error('offline');
      if (endpoint==='session') return {ok:true,json:async()=>({accountId:'native-owner'})};
      if (endpoint==='revoke') return {ok:true,status:204};
      assert.ok(!req.body.includes('synthetic-signed-fixture'));
      return {ok:true,json:async()=>({registered:true})};
    }
  };
  return {config,calls,listeners,journal:config.journal};
}

test('does not touch browser or game app notifications',async()=>{
  const web=fixture({native:false});
  assert.equal(await makeMessengerNativePushProvider(web.config),null);
  assert.deepEqual(web.calls,[]);
  const game=fixture({id:'com.tonplaygram.app'});
  assert.equal(await makeMessengerNativePushProvider(game.config),null);
  assert.deepEqual(game.calls,['app']);
});

test('standalone opt-in and logout use signed owner API and release local notifications',async()=>{
  const f=fixture();
  const p=await makeMessengerNativePushProvider(f.config);
  assert.deepEqual(f.calls,['app']);
  assert.equal((await p.enable()).state,'enabled');
  assert.deepEqual(f.calls,['app','session','register','bind']);
  assert.equal(f.listeners.size,0);
  assert.equal((await f.journal.read()).record.accountId,'native-owner');
  assert.equal((await p.beforeSignOut()).state,'disabled');
  assert.deepEqual(f.calls.slice(4),['session','revoke','unregister','clear-tray','clear-journal']);
  assert.equal((await p.enable()).state,'sign_in_required');
  assert.equal((await f.journal.read()).record,null);
});

test('failed server revocation still clears the device but preserves a cleanup journal',async()=>{
  const f=fixture({offline:true});
  const p=await makeMessengerNativePushProvider(f.config);
  await p.enable();
  assert.equal((await p.beforeSignOut()).state,'cleanup_pending');
  assert.deepEqual(f.calls.slice(-3),['revoke','unregister','clear-tray']);
  assert.equal((await f.journal.read()).record.phase,'revoking');
});

test('a native journal failure still clears delivered/device notifications',async()=>{
  const f=fixture();
  f.config.journal.read=async()=>{throw new Error('keystore unavailable');};
  const p=await makeMessengerNativePushProvider(f.config);
  assert.equal((await p.beforeSignOut()).state,'cleanup_pending');
  assert.deepEqual(f.calls,['app','session','unregister','clear-tray']);
});

test('unconfirmed native token deletion does not clear the journal', async()=>{
  const f=fixture();
  f.config.journal.invalidateToken=async()=>{ throw new Error('device unavailable'); };
  const p=await makeMessengerNativePushProvider(f.config);
  await p.enable();
  assert.equal((await p.beforeSignOut()).state,'cleanup_pending');
  assert.equal((await f.journal.read()).record.phase,'revoking');
});
