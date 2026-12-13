import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { once } from 'node:events';
import express from 'express';
import router, { challengeStatus } from '../routes/rangeChallenge.js';
import { createMemoryUser, findMemoryUser, deleteMemoryUser, saveMemoryUser } from '../utils/memoryUserStore.js';
import User from '../models/User.js';

const signingKey = 'fixture-only-range-bot-token';
const sixHours = 6 * 60 * 60 * 1000;

function credentials(id) {
  const params = new URLSearchParams({
    auth_date: String(Math.floor(Date.now() / 1000)),
    user: JSON.stringify({ id })
  });
  const key = createHmac('sha256', 'WebAppData').update(signingKey).digest();
  params.set('hash', createHmac('sha256', key)
    .update([...params].map(([key, value]) => key + '=' + value).sort().join('\n')).digest('hex'));
  return params.toString();
}

async function fixture(t, id) {
  const { BOT_TOKEN, MONGO_URI } = process.env;
  process.env.BOT_TOKEN = signingKey;
  process.env.MONGO_URI = 'memory';
  const user = createMemoryUser({ telegramId: id, balance: 25 });
  const app = express().use(express.json()).use('/api/range-challenge', router);
  const server = app.listen(0, '127.0.0.1');
  t.after(() => {
    deleteMemoryUser(user.accountId);
    for (const [name, value] of Object.entries({ BOT_TOKEN, MONGO_URI })) {
      if (value === undefined) delete process.env[name];
      else process.env[name] = value;
    }
    server.close();
  });
  await once(server, 'listening');
  const post = async (path, body = {}, auth = credentials(id)) => {
    const response = await fetch('http://127.0.0.1:' + server.address().port + '/api/range-challenge/' + path, {
      method: 'POST', headers: {
        'content-type': 'application/json', 'x-telegram-init-data': auth,
        'x-tpc-account-id': user.accountId
      }, body: JSON.stringify(body)
    });
    assert.equal(response.headers.get('cache-control'), 'no-store');
    return { status: response.status, body: await response.json() };
  };
  return { post, user: () => findMemoryUser({ telegramId: id }) };
}

test('Earn checks do not start the clock, and a signed player can resume', async t => {
  const { post, user } = await fixture(t, 921);
  const { body } = await post('status');
  assert.equal(body.resetsAt, null);
  assert.equal(body.used, 0);
  assert.equal(body.limit, 5);
  assert.equal(user().rangeChallenge, undefined);
  const first = await post('attempt', { roundId: body.roundId, attempt: 1 });
  assert.equal(first.body.resetsAt - first.body.now, sixHours);
  const resume = await post('status');
  assert.equal(resume.body.used, 1);
  assert.equal(resume.body.resetsAt, first.body.resetsAt);
  assert.equal(user().balance, 25);
  assert.equal(user().transactions.length, 0);
  assert.equal(new User(user()).validateSync(), undefined);
});

test('five ordinals, concurrent retries and a single atomic ledger credit', async t => {
  const { post, user } = await fixture(t, 922);
  const { roundId } = (await post('status')).body;
  for (let attempt = 1; attempt <= 5; attempt++) {
    const results = await Promise.all(Array.from({ length: 4 }, () =>
      post('attempt', { roundId, attempt, amount: 999, score: 500, telegramId: 921 })));
    for (const res of results) {
      assert.equal(res.status, 200);
      assert.equal(res.body.used, attempt);
    }
    assert.equal(user().transactions.length, attempt === 5 ? 1 : 0);
  }
  const saved = user();
  assert.equal(saved.balance, 95);
  assert.equal(saved.transactions[0].game, 'shootingrange');
  assert.equal(saved.transactions[0].amount, 70);
  assert.equal(saved.transactions[0].token, 'TPG');
  assert.equal((await post('attempt', { roundId, attempt: 6 })).status, 400);
  assert.equal((await post('attempt', { roundId, attempt: 1 })).status, 409);
  assert.equal((await post('status')).body.used, 5);
});

test('identity hints, absent credentials, skipped steps and banned users cannot collect', async t => {
  const { post, user } = await fixture(t, 923);
  const { roundId } = (await post('status')).body;
  for (const auth of ['', credentials(924), 'invalid']) {
    assert.equal((await post('attempt', { roundId, attempt: 1 }, auth)).status, 401);
  }
  assert.equal((await post('attempt', { roundId, attempt: 5 })).status, 409);
  assert.equal((await post('attempt', { roundId, attempt: '1' })).status, 400);
  assert.equal((await post('attempt', { roundId: 'wrong', attempt: 1 })).status, 409);
  saveMemoryUser({ ...user(), isBanned: true });
  assert.equal((await post('status')).status, 401);
  assert.equal(user().rangeChallenge, undefined);
});

test('six-hour boundary rotates the round and rejects delayed attempts from the old one', async t => {
  const { post, user } = await fixture(t, 925);
  const { roundId } = (await post('status')).body;
  const resetsAt = Date.now() - 1;
  saveMemoryUser({ ...user(), rangeChallenge: { roundId, used: 4, resetsAt } });
  assert.equal(challengeStatus(user(), resetsAt - 1).used, 4);
  assert.equal(challengeStatus(user(), resetsAt).used, 0);
  const next = (await post('status')).body;
  assert.notEqual(next.roundId, roundId);
  assert.equal((await post('attempt', { roundId, attempt: 5 })).status, 409);
  assert.equal((await post('attempt', { roundId: next.roundId, attempt: 1 })).body.used, 1);
  assert.equal(user().transactions.length, 0);
});

test('real MongoDB writes one reward per cycle under concurrent attempts', {
  skip: !process.env.RANGE_TEST_MONGOD && 'set RANGE_TEST_MONGOD to an installed mongod binary',
  timeout: 240000
}, async t => {
  const { MongoMemoryServer } = await import('mongodb-memory-server');
  const { default: mongoose } = await import('mongoose');
  const db = await MongoMemoryServer.create({
    binary: { systemBinary: process.env.RANGE_TEST_MONGOD },
    instance: { ip: '127.0.0.1', launchTimeout: 90000 }
  });
  t.after(async () => {
    await mongoose.disconnect();
    await db.stop();
  });
  await mongoose.connect(db.getUri());
  await User.init();
  const telegramId = 926;
  const { post } = await fixture(t, telegramId);
  const player = await User.create({ telegramId, balance: 35 });
  for (let i = 1; i <= 2; i++) {
    const { roundId } = (await post('status')).body;
    for (let attempt = 1; attempt <= 5; attempt++) {
      const batch = await Promise.all(Array.from({ length: 8 }, () => post('attempt', { roundId, attempt })));
      assert.ok(batch.every(res => res.status === 200 && res.body.used === attempt), JSON.stringify(batch));
    }
    const saved = await User.findById(player._id).lean();
    assert.equal(saved.balance, 35 + i * 70);
    assert.equal(saved.transactions.length, i);
    assert.equal(new Set(saved.transactions.map(tx => tx.transactionId)).size, i);
    assert.equal(saved.rangeChallenge.used, 5);
    await User.updateOne({ _id: player._id }, { $set: { 'rangeChallenge.resetsAt': Date.now() - 1 } });
  }
});
