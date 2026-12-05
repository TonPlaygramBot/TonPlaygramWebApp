import test from 'node:test';
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { mountTiranaRoyalePreview, TIRANA_ROYALE_PREVIEW_NAMESPACE } from '../services/tiranaRoyalePreviewSocket.js';
import { resolveSocialUser, verifySocialCredentials } from '../middleware/socialAuth.js';

const secret = 'test-only-royale-fixture';
const enabled = { NODE_ENV:'test', TIRANA_ROYALE_SIGNED_PREVIEW:'1' };
function proof(id, time) {
  const params = new URLSearchParams({ auth_date:String(Math.floor(time / 1000)), user:JSON.stringify({ id }) });
  const message = [...params.entries()].map(([k,v]) => k + '=' + v).sort().join('\n');
  const key = createHmac('sha256','WebAppData').update(secret).digest();
  params.set('hash',createHmac('sha256',key).update(message).digest('hex'));
  return { initData:params.toString() };
}

function harness() {
  let middleware, onConnection;
  const active = new Set();
  const io = { of(path){
    assert.equal(path,TIRANA_ROYALE_PREVIEW_NAMESPACE);
    return {
      use(fn){ middleware=fn; },
      on(name,fn){ assert.equal(name,'connection'); onConnection=fn; },
      disconnectSockets(){ for(const sock of active) sock.disconnect(); },
    };
  }};
  async function connect(auth) {
    const handlers = new Map();
    const s = { handshake:{auth}, notices:[], disconnected:false,
      on(name,fn){ handlers.set(name,fn); },
      once(name,fn){ handlers.set(name,fn); },
      emit(name,payload){ this.notices.push({name,payload}); },
      disconnect(){
        if(this.disconnected) return;
        this.disconnected = true;
        active.delete(this);
        handlers.get('disconnect')?.();
      },
      act(name,body=null){ let result; handlers.get('royale:'+name)(body,r=>{ result=r; }); return result; },
    };
    await new Promise((resolve,reject)=>middleware(s,error=>error ? reject(error):resolve()));
    active.add(s);
    onConnection(s);
    return s;
  }
  return {io,connect};
}
function fixture(t) {
  const {io,connect}=harness();
  let time = 1_850_000_000_000;
  const accounts = new Map([[101,{accountId:'test-A'}],[102,{accountId:'test-B'}],[103,{accountId:'test-C',isBanned:true}]]);
  const preview = mountTiranaRoyalePreview(io, {
    env:enabled, now:()=>time,
    resolveUser: credentials => resolveSocialUser(credentials, {
      verify: input => verifySocialCredentials(input, {now:time,botToken:secret,maxAgeSeconds:120}),
      findUser: async ({telegramId})=>accounts.get(telegramId),
    }),
  });
  t.after(()=>preview.close());
  return { connect, sign:id=>proof(id,time), advance:ms=>{time+=ms;} };
}
test('production stays off even with opt-in, and default never opens a namespace',()=>{
  const io={of(){throw new Error('unexpected namespace');}};
  assert.equal(mountTiranaRoyalePreview(io,{env:{}}),null);
  assert.equal(mountTiranaRoyalePreview(io,{env:{...enabled,NODE_ENV:'production'}}),null);
});
test('requires real signed identity and rejects compatibility claims, tampering, bans and expiry',async t=>{
  const {connect,sign,advance}=fixture(t);
  await assert.rejects(connect({accountId:'test-A'}), /reauthentication_required/);
  const auth=sign(101);
  const tampered={initData:auth.initData.slice(0,-1)+(auth.initData.endsWith('a')?'b':'a')};
  await assert.rejects(connect(tampered), /reauthentication_required/);
  await assert.rejects(connect(sign(103)), /reauthentication_required/);
  const real=await connect({...auth,accountId:'test-B'});
  assert.equal(real.act('create').ok,true);
  advance(120_001);
  assert.equal(real.act('read').error,'reauthentication_required');
  assert.equal(real.disconnected,true);
  await assert.rejects(connect(auth), /reauthentication_required/);
});
test('two signed seats, server-owned readiness/start and reconnect without exposing identity or lease',async t=>{
  const {connect,sign}=fixture(t);
  const a=await connect(sign(101)),b=await connect(sign(102));
  const created=a.act('create');
  assert.equal(created.ok,true);
  const {code}=created.room;
  const joined=b.act('join',{code,accountId:'test-A',seatId:created.seatId});
  assert.notEqual(joined.seatId,created.seatId);
  assert.equal(a.notices.at(-1).payload.room.seats.length,2);
  assert.equal(a.notices.at(-1).payload.seatId,created.seatId);
  assert.equal(b.act('start').error,'not_host');
  assert.equal(a.act('start').error,'not_all_ready');
  assert.equal(a.act('ready',{ready:true}).ok,true);
  assert.equal(b.act('ready',{ready:true}).ok,true);
  assert.equal(a.act('start').room.phase,'round');
  const replacement=await connect(sign(102));
  const resumed=replacement.act('join',{code});
  assert.equal(resumed.seatId,joined.seatId);
  assert.equal(resumed.room.phase,'round');
  assert.equal(b.disconnected,true);
  assert.equal(b.act('read').error,'not_seated');
  assert.doesNotMatch(JSON.stringify([resumed,...a.notices,...b.notices]),/accountId|lease|test-A|test-B|initData/);
  assert.equal(a.act('read').room.seats.length,2);
});
test('bounds repetitive actions per transport',async t=>{
  const {connect,sign,advance}=fixture(t);
  const a=await connect(sign(101));
  for(let i=0;i<12;i++) assert.equal(a.act('read').error,'not_seated');
  assert.equal(a.act('create').error,'rate_limited');
  advance(1000);
  assert.equal(a.act('create').ok,true);
});
