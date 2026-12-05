import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { createHmac } from 'node:crypto';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import * as nodeModule from 'node:module';
import { createServer } from 'node:net';
import { setTimeout as wait } from 'node:timers/promises';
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

async function localPort() {
  const s = createServer();
  s.listen(0, '127.0.0.1');
  await once(s, 'listening');
  const { port } = s.address();
  await new Promise((resolve, reject) => s.close(error => error ? reject(error) : resolve()));
  return port;
}

test('existing signed friend request refresh returns mixed identifiers through real router', {
  skip: !MONGOD && 'set SOCIAL_TEST_MONGOD to a local MongoDB binary',
  timeout: 30000
}, async (t) => {
  const dir = await mkdtemp(join(tmpdir(), 'social-directory-http-'));
  const port = await localPort();
  const child = spawn(MONGOD, [
    '--nounixsocket', '--dbpath', dir, '--bind_ip', '127.0.0.1', '--port', String(port),
    '--logpath', join(dir, 'mongod.log')
  ], { stdio: 'ignore' });
  const childExit = once(child, 'close');
  // Capture early executable errors so readiness attempts cannot hang.
  childExit.catch(() => {});
  t.after(async () => {
    await mongoose.disconnect();
    child.kill('SIGTERM');
    try { await childExit; } finally { await rm(dir, { recursive: true, force: true }); }
  });
  process.env.BOT_TOKEN = botToken;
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
  let dbError;
  for (let i = 0; i < 20; i += 1) {
    try {
      await mongoose.connect(`mongodb://127.0.0.1:${port}/directory_fixture`, {
        serverSelectionTimeoutMS: 350
      });
      dbError = null;
      break;
    } catch (error) {
      dbError = error;
      await wait(100);
    }
  }
  if (dbError) throw dbError;
  await Promise.all([User.init(), FriendRequest.init()]);

  await User.collection.insertMany([
    { accountId:'owner-fixture', telegramId:90001, nickname:'Fixture Owner',referralCode:'fixture-1' },
    { accountId:'unrelated-fixture', telegramId:90002, nickname:'Fixture Unrelated',referralCode:'fixture-2' },
    { accountId:'90001', googleId:'fixture-account-id', nickname:'Fixture Text Routing',referralCode:'fixture-3' },
    { accountId:'opaque-recipient', googleId:'fixture-oidc', nickname:'Fixture Opaque Recipient',referralCode:'fixture-4' }
  ]);
  await FriendRequest.collection.insertMany([
    {from:90001,to:'opaque-recipient',status:'pending',createdAt:new Date()},
    {from:90001,to:'90001',status:'pending',createdAt:new Date()}
  ]);

  const app=express();
  app.use(express.json());
  app.use('/api/social',router);
  const server=app.listen(0,'127.0.0.1');
  t.after(()=>new Promise(resolve=>server.close(resolve)));
  await once(server,'listening');
  async function reload(telegramId,signedAs=telegramId) {
    const response=await fetch(`http://127.0.0.1:${server.address().port}/api/social/requests`,{
      method:'POST',
      headers:{'content-type':'application/json','x-telegram-init-data':sign(signedAs)},
      body:JSON.stringify({telegramId})
    });
    return {status:response.status,body:await response.json()};
  }
  const reloaded=await reload(90001);
  assert.equal(reloaded.status,200);
  const peerMap=new Map(reloaded.body.map(row=>[row.toId,row]));
  assert.equal(peerMap.size,2);
  assert.equal(peerMap.get('opaque-recipient').fromName,'Fixture Owner');
  assert.equal(peerMap.get('opaque-recipient').toName,'Fixture Opaque Recipient');
  assert.equal(peerMap.get('90001').toName,'Fixture Text Routing');
  assert.deepEqual((await reload(90002)).body,[]);
  assert.equal((await reload(90001,90002)).status,403);
});
