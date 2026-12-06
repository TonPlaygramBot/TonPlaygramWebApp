import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createHmac } from 'node:crypto';
import * as nodeModule from 'node:module';
import { test } from 'node:test';
import express from 'express';
import mongoose from 'mongoose';

const MONGOD = process.env.SOCIAL_TEST_MONGOD;
const botToken = 'fixture-only-token-not-a-real-credential';

function sign(telegramId) {
  const params = new URLSearchParams({
    auth_date: String(Math.floor(Date.now() / 1000)),
    user: JSON.stringify({ id: telegramId })
  });
  const key = createHmac('sha256', 'WebAppData').update(botToken).digest();
  params.set('hash', createHmac('sha256', key)
    .update([...params.entries()].map(([k, v]) => `${k}=${v}`).sort().join('\n'))
    .digest('hex'));
  return params.toString();
}

test('signed Messenger directory through exact router and disposable Mongo', {
  skip: !MONGOD && 'set SOCIAL_TEST_MONGOD to a local MongoDB binary',
  timeout: 30000
}, async (t) => {
  const {MongoMemoryReplSet}=await import('mongodb-memory-server');
  const repl=await MongoMemoryReplSet.create({
    binary:{systemBinary:MONGOD},instanceOpts:[{args:['--nounixsocket']}],
    replSet:{count:1,ip:'127.0.0.1',storageEngine:'wiredTiger'}
  });
  t.after(async ()=>{await mongoose.disconnect();await repl.stop();});
  process.env.BOT_TOKEN = botToken;
  process.env.MESSENGER_DISCOVERY_ENABLED = 'true';
  delete process.env.GOOGLE_CLIENT_ID;
  delete process.env.GOOGLE_CLIENT_IDS;
  delete process.env.VITE_GOOGLE_CLIENT_ID;

  // The router and mounted auth/message middleware are imported unchanged.
  // Replace notification transports only to prohibit any external effects.
  assert.equal(typeof nodeModule.registerHooks, 'function', 'Use Node 22.15+ for this opt-in test');
  const hooks = nodeModule.registerHooks({ resolve(specifier, context, next) {
    const source = context.parentURL || '';
    if (source.endsWith('/routes/social.js')) {
      if (specifier === '../bot.js') return {
        shortCircuit: true,
        url: 'data:text/javascript,export default { telegram: { sendMessage() { throw Error("Telegram must not run in this fixture") } } }'
      };
      if (specifier === '../services/pushNotificationService.js') return {
        shortCircuit: true,
        url: 'data:text/javascript,export async function sendPushNotifications(tokens) { if (tokens.length) throw Error("Unexpected push token") }'
      };
    }
    return next(specifier, context);
  } });
  t.after(() => hooks.deregister());
  const { default: router } = await import('../routes/social.js');
  const { default: User } = await import('../models/User.js');
  const { default: FriendRequest } = await import('../models/FriendRequest.js');
  await mongoose.connect(repl.getUri(),{dbName:'directory_fixture'});
  await Promise.all([User.init(), FriendRequest.init()]);
  const handle = n => 'd_'+n.toString(36).padStart(32,'0');
  await User.collection.insertMany([
    { accountId: 'sender-fixture', telegramId: 90001, nickname: 'Nora self', messengerDirectoryHandle:handle(1), friends: [90003, 'friend-google'] },
    { accountId: 'second-device-owner', telegramId: 90002, nickname: 'Separate account' },
    { accountId: 'numeric-friend', telegramId: 90003, firstName: 'Provider Private', nickname:'Nora friend', messengerDirectoryHandle:handle(3) },
    { accountId: 'friend-google', googleId: 'oidc-friend', nickname:'Nora friend', messengerDirectoryHandle:handle(4) },
    { accountId: 'blocked-fixture', telegramId: 90004, nickname: 'Nora banned', messengerDirectoryHandle:handle(5), isBanned: true },
    { telegramId: 90005, nickname: 'Nora no identifier' },
    { accountId: 'nora-google', googleId: 'oidc-fixture', googleEmail: 'fixture@example.invalid', walletAddress: 'fixture-wallet', balance: 91, firstName: 'Nora', lastName: 'Google fixture', photo: 'private-photo-fixture',nickname:'Nora chosen',messengerDirectoryHandle:handle(6) },
    {accountId:'90002',nickname:'Colliding wallet text',firstName:'Colliding Provider'},
    { accountId: 'punctuation-fixture', nickname: 'Nora.* exact',messengerDirectoryHandle:handle(7) },
    ...Array.from({ length: 25 }, (_, i) => ({ accountId: `cap-fixture-${i}`, nickname: 'Page Cap', messengerDirectoryHandle:handle(100+i), referralCode: `cap-${i}` }))
  ].map((u, i) => ({ referralCode: `fixture-${i}`, ...u })));
  const app = express();
  const events=[];
  app.set('emitSocialEvent',(owners,event,metadata)=>events.push({owners,event,metadata}));
  app.use(express.json());
  app.use('/api/social', router);
  const server = app.listen(0, '127.0.0.1');
  t.after(() => new Promise(resolve => server.close(resolve)));
  await once(server, 'listening');

  async function post(path, body, credential, extra = {}) {
    const headers = { 'Content-Type': 'application/json', ...extra };
    if (credential) headers['x-telegram-init-data'] = credential;
    const res = await fetch(`http://127.0.0.1:${server.address().port}/api/social/${path}`, {
      method: 'POST', headers, body: JSON.stringify(body)
    });
    return { status: res.status, headers: res.headers, body: await res.json() };
  }
  const search = (query, credential, extra) => post('search', { query, directory: true }, credential, extra);
  const caller = sign(90001);
  await t.test('defaults unavailable when the directory release flag is absent', async () => {
    delete process.env.MESSENGER_DISCOVERY_ENABLED;
    try { assert.equal((await search('Nora',caller)).status,404); }
    finally { process.env.MESSENGER_DISCOVERY_ENABLED='true'; }
  });
  await t.test('requires a verified signed caller and refuses a banned caller', async () => {
    assert.equal((await search('Nora', null, { 'x-account-id': 'sender-fixture' })).status, 401);
    assert.equal((await search('Nora', 'invalid-fixture')).status, 401);
    assert.equal((await search('Nora', sign(90004))).status, 401);
  });
  await t.test('Mongo filtering, literal terms, projection and 20-result cap', async () => {
    const results = await search('nora', caller);
    assert.equal(results.status, 200);
    assert.match(results.headers.get('cache-control'), /\bno-store\b/);
    assert.deepEqual(results.body.map(x => x.directoryHandle).sort(), [handle(6),handle(7)].sort());
    assert.deepEqual(results.body.find(x => x.directoryHandle === handle(6)), {
      directoryHandle:handle(6),nickname:'Nora chosen'
    });
    assert.deepEqual((await search('.*', caller)).body.map(x => x.directoryHandle), [handle(7)]);
    assert.equal((await search('A', caller)).status, 400);
    assert.equal((await search('Page Cap', caller)).body.length, 20);
  });
  await t.test('directory request and pending reload never return account or Telegram routing values', async () => {
    const sent = await post('directory-request', {directoryHandle:handle(6)},caller);
    assert.equal(sent.status,200);
    assert.deepEqual(Object.keys(sent.body).sort(),['_id','status']);
    assert.equal(sent.body.status,'pending');
    assert.equal(await FriendRequest.countDocuments({from:90001,to:'nora-google',status:'pending',directoryOnly:true}),1);
    const reloaded=await post('requests',{telegramId:90001},caller);
    assert.equal(reloaded.status,200);
    const [entry]=reloaded.body;
    assert.equal(entry.direction,'outgoing');
    assert.equal(entry.displayName,'Nora chosen');
    assert.equal(entry.directoryHandle,handle(6));
    assert.ok(!JSON.stringify(entry).includes('nora-google'));
    assert.ok(!JSON.stringify(entry).includes('90001'));
  });
  await t.test('opt-out revokes the previous handle and re-enabling generates a distinct one', async () => {
    const second=sign(90002);
    assert.deepEqual((await post('directory-preference',{},second)).body,{discoverable:false});
    assert.deepEqual((await search('Separate account',sign(90003))).body,[]);
    assert.deepEqual((await post('directory-preference',{enabled:true},second)).body,{discoverable:true});
    const first=(await search('Separate account',sign(90003))).body[0]?.directoryHandle;
    assert.match(first,/^d_[A-Za-z0-9_-]{32}$/);
    assert.deepEqual((await post('directory-preference',{enabled:false},second)).body,{discoverable:false});
    assert.equal((await post('directory-request',{directoryHandle:first},caller)).status,404);
    assert.deepEqual((await post('directory-preference',{enabled:true},second)).body,{discoverable:true});
    const next=(await search('Separate account',sign(90003))).body[0]?.directoryHandle;
    assert.match(next,/^d_[A-Za-z0-9_-]{32}$/);
    assert.notEqual(first,next);
  });
  await t.test('signed recipient acceptance settles both friends atomically and routes redacted events', async () => {
    const sender=sign(90001),recipient=sign(90002);
    const handle=await User.collection.findOne({telegramId:90002});
    const request=await post('directory-request',{directoryHandle:handle.messengerDirectoryHandle},sender);
    assert.equal(request.status,200);
    assert.deepEqual(events.at(-1),{
      owners:['second-device-owner'],event:'friendRequest',
      metadata:{requestId:request.body._id,status:'pending'}
    });
    assert.equal((await post('accept',{requestId:request.body._id},sign(90003))).status,403);
    const updateOne=User.updateOne;
    User.updateOne=function(filter,update,options){
      if (String(filter._id)===String(handle._id) && options?.session && update.$addToSet?.friends) {
        return Promise.resolve({matchedCount:0});
      }
      return updateOne.call(this,filter,update,options);
    };
    try {
      assert.equal((await post('accept',{requestId:request.body._id},recipient)).status,409);
      assert.equal((await FriendRequest.findById(request.body._id)).status,'pending');
      assert.ok(!(await User.collection.findOne({telegramId:90001})).friends.includes(90002));
    } finally {User.updateOne=updateOne;}
    const accepted=await post('accept',{requestId:request.body._id},recipient);
    assert.equal(accepted.status,200);
    assert.deepEqual(accepted.body,{_id:request.body._id,status:'accepted'});
    assert.deepEqual(events.at(-1),{
      owners:['sender-fixture'],event:'friendRequestAccepted',
      metadata:{requestId:request.body._id,status:'accepted'}
    });
    assert.equal((await User.collection.findOne({accountId:'90002'})).friends,undefined);
    assert.ok((await User.collection.findOne({telegramId:90001})).friends.includes(90002));
    assert.ok((await User.collection.findOne({telegramId:90002})).friends.includes(90001));
    const count=events.length;
    assert.equal((await post('accept',{requestId:request.body._id},recipient)).status,200);
    assert.equal(events.length,count);
  });
  await t.test('shares limiter by verified account without penalizing a different account', async () => {
    for (let i = 0; i < 16; i++) assert.equal((await search('No match', caller)).status, 200);
    const blocked = await search('Nora', sign(90001), { 'user-agent': 'second-fixture-device' });
    assert.equal(blocked.status, 429);
    assert.ok(blocked.headers.get('retry-after'));
    assert.equal((await search('Nora', sign(90002))).status, 200);
  });
});
