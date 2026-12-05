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

test('signed Messenger directory through exact router and disposable Mongo', {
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
    { accountId: 'sender-fixture', telegramId: 90001, nickname: 'Nora self', friends: [90003, 'friend-google'] },
    { accountId: 'second-device-owner', telegramId: 90002, nickname: 'Separate account' },
    { accountId: 'numeric-friend', telegramId: 90003, firstName: 'Nora friend' },
    { accountId: 'friend-google', googleId: 'oidc-friend', firstName: 'Nora friend' },
    { accountId: 'blocked-fixture', telegramId: 90004, nickname: 'Nora banned', isBanned: true },
    { telegramId: 90005, nickname: 'Nora no identifier' },
    { accountId: 'nora-google', googleId: 'oidc-fixture', googleEmail: 'fixture@example.invalid', walletAddress: 'fixture-wallet', balance: 91, firstName: 'Nora', lastName: 'Google fixture', photo: 'private-photo-fixture' },
    { accountId: 'punctuation-fixture', nickname: 'Nora.* exact' },
    ...Array.from({ length: 25 }, (_, i) => ({ accountId: `cap-fixture-${i}`, nickname: 'Page Cap', referralCode: `cap-${i}` }))
  ].map((u, i) => ({ referralCode: `fixture-${i}`, ...u })));
  const app = express();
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
  await t.test('requires a verified signed caller and refuses a banned caller', async () => {
    assert.equal((await search('Nora', null, { 'x-account-id': 'sender-fixture' })).status, 401);
    assert.equal((await search('Nora', 'invalid-fixture')).status, 401);
    assert.equal((await search('Nora', sign(90004))).status, 401);
  });
  await t.test('Mongo filtering, literal terms, projection and 20-result cap', async () => {
    const results = await search('nora', caller);
    assert.equal(results.status, 200);
    assert.match(results.headers.get('cache-control'), /\bno-store\b/);
    assert.deepEqual(results.body.map(x => x.socialId).sort(), ['nora-google', 'punctuation-fixture']);
    assert.deepEqual(results.body.find(x => x.socialId === 'nora-google'), {
      socialId: 'nora-google', firstName: 'Nora', lastName: 'Google fixture', nickname: ''
    });
    assert.deepEqual((await search('.*', caller)).body.map(x => x.socialId), ['punctuation-fixture']);
    assert.equal((await search('A', caller)).status, 400);
    assert.equal((await search('Page Cap', caller)).body.length, 20);
  });
  await t.test('opaque Google-only result can receive an authenticated request and reload it', async () => {
    const sent = await post('request', { fromId: 'sender-fixture', toId: 'nora-google' }, caller);
    assert.equal(sent.status, 200);
    assert.equal(sent.body.status, 'pending');
    assert.equal(await FriendRequest.countDocuments({ from: 90001, to: 'nora-google', status: 'pending' }), 1);
    const reloaded = await post('requests', { telegramId: 90001 }, caller);
    assert.equal(reloaded.status, 200);
    assert.equal(reloaded.body.length, 1);
    assert.equal(reloaded.body[0].fromAccountId, 'sender-fixture');
    assert.equal(reloaded.body[0].toAccountId, 'nora-google');
    assert.equal(reloaded.body[0].toName, 'Nora Google fixture');
    assert.equal(reloaded.body[0].status, 'pending');
  });
  await t.test('shares limiter by verified account without penalizing a different account', async () => {
    for (let i = 0; i < 16; i++) assert.equal((await search('No match', caller)).status, 200);
    const blocked = await search('Nora', sign(90001), { 'user-agent': 'second-fixture-device' });
    assert.equal(blocked.status, 429);
    assert.ok(blocked.headers.get('retry-after'));
    assert.equal((await search('Nora', sign(90002))).status, 200);
  });
});
