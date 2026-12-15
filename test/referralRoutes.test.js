import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createRequire } from 'node:module';
import { createHmac } from 'node:crypto';

const fromBot = createRequire(new URL('../bot/package.json', import.meta.url));
const express = fromBot('express');
const mongoose = fromBot('mongoose');
const { MongoMemoryServer } = fromBot('mongodb-memory-server');
const apiToken = 'test-token';

function signedTelegram(id) {
  const params = new URLSearchParams({
    user: JSON.stringify({ id }), auth_date: String(Math.floor(Date.now() / 1000))
  });
  const secret = createHmac('sha256', 'WebAppData').update('dummy').digest();
  const check = [...params].map(([k, v]) => k + '=' + v).sort().join('\n');
  params.set('hash', createHmac('sha256', secret).update(check).digest('hex'));
  return params.toString();
}

// Run the actual account and referral handlers with an isolated ledger, an
// ephemeral local port and no Telegram delivery or writes to webapp/dist.
test('claiming a referral updates inviter stats', { timeout: 30000 }, async (t) => {
  process.env.BOT_TOKEN = 'dummy';
  process.env.API_AUTH_TOKEN = apiToken;
  process.env.TPG_WELCOME_AIRDROP_ENABLED = 'false';
  const { default: bot } = await import('../bot/bot.js');
  t.mock.method(bot.telegram, 'sendMessage', async () => {});
  const { default: accountRoutes } = await import('../bot/routes/account.js');
  const { default: referralRoutes } = await import('../bot/routes/referral.js');
  const database = await MongoMemoryServer.create();
  t.after(async () => {
    await mongoose.disconnect();
    await database.stop();
  });
  await mongoose.connect(database.getUri());
  const server = express().use(express.json())
    .use('/api/account', accountRoutes)
    .use('/api/referral', referralRoutes)
    .listen(0, '127.0.0.1');
  t.after(() => server.close());
  await once(server, 'listening');
  const origin = 'http://127.0.0.1:' + server.address().port;
  const inviterId = 1111;
  const userId = 2222;

  const codeRes = await fetch(origin + '/api/referral/code', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ telegramId: inviterId })
  });
  assert.equal(codeRes.status, 200);
  const inviterInfo = await codeRes.json();
  assert.ok(inviterInfo.referralCode);
  assert.equal(inviterInfo.referralCount, 0);
  assert.equal(inviterInfo.bonusMiningRate, 0);

  const claimRes = await fetch(origin + '/api/referral/claim', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-telegram-init-data': signedTelegram(userId) },
    body: JSON.stringify({ telegramId: userId, code: inviterInfo.referralCode })
  });
  assert.equal(claimRes.status, 200);
  const claim = await claimRes.json();
  assert.equal(claim.message, 'claimed');
  assert.equal(claim.total, 1);

  const updatedRes = await fetch(origin + '/api/referral/code', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ telegramId: inviterId })
  });
  assert.equal(updatedRes.status, 200);
  const updated = await updatedRes.json();
  assert.equal(updated.referralCount, 1);
  assert.equal(updated.bonusMiningRate, 0.1);

  const inviterAccRes = await fetch(origin + '/api/account/create', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-telegram-init-data': signedTelegram(inviterId)
    },
    body: JSON.stringify({ telegramId: inviterId })
  });
  const inviterAcc = await inviterAccRes.json();
  assert.ok(inviterAcc.walletAddress);
  const inviterInfoRes = await fetch(origin + '/api/account/info', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiToken}`
    },
    body: JSON.stringify({ accountId: inviterAcc.accountId })
  });
  const inviterAccount = await inviterInfoRes.json();
  assert.equal(inviterAccount.balance, 5000);
  assert.equal(inviterAccount.transactions[0].type, 'referral');
  assert.equal(inviterAccount.transactions[0].amount, 5000);

  const userAccRes = await fetch(origin + '/api/account/create', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-telegram-init-data': signedTelegram(userId)
    },
    body: JSON.stringify({ telegramId: userId })
  });
  const userAcc = await userAccRes.json();
  assert.ok(userAcc.walletAddress);
  const userInfoRes = await fetch(origin + '/api/account/info', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiToken}`
    },
    body: JSON.stringify({ accountId: userAcc.accountId })
  });
  const userAccount = await userInfoRes.json();
  assert.equal(userAccount.balance, 5000);
  assert.equal(userAccount.transactions[0].type, 'referral');
  assert.equal(userAccount.transactions[0].amount, 5000);
});
