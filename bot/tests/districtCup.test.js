import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createHmac } from 'node:crypto';
import { once } from 'node:events';
import express from 'express';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import User from '../models/User.js';
import { CupBoard } from '../models/DistrictCup.js';
import { createCupRouter } from '../routes/districtCup.js';
import { DISCIPLINES, cupCalendar, dealBoard, isCorrect, publicBoard } from '../services/districtCup.js';

test('Cup weekends use Tirana calendar days across DST and year boundaries', () => {
  const at = iso => cupCalendar(new Date(iso));
  assert.equal(at('2026-03-27T22:59:59Z').open, false);
  assert.equal(at('2026-03-27T23:00:00Z').open, true);
  assert.equal(at('2026-03-29T21:59:59Z').week, '2026-03-28');
  assert.equal(at('2026-03-29T22:00:00Z').open, false);
  assert.equal(at('2026-01-03T10:00:00Z').previous, '2025-12-27');
});

test('all deals have exactly one legal option per challenge and keep its index private', () => {
  for (let attempt = 0; attempt < 100; attempt++) {
    const board = { ...dealBoard(), choices: [null, null, null] };
    const pending = publicBoard(board);
    for (const [i, game] of DISCIPLINES.entries()) {
      const puzzle = board.puzzles[i];
      const correct = [0, 1, 2].filter(choice => isCorrect(game, puzzle, choice));
      assert.equal(correct.length, 1);
      assert.equal('correct' in pending.games[i], false);
      assert.equal(new Set(pending.games[i].options).size, 3);
      assert.equal(isCorrect(game, puzzle, '1'), false);
      board.choices[i] = 0;
      assert.equal(publicBoard(board).games[i].correct, correct[0]);
    }
  }
});

const signingKey = 'fixture-only-cup-token';
function credentials(id) {
  const params = new URLSearchParams({
    auth_date: String(Math.floor(Date.now() / 1000)), user: JSON.stringify({ id })
  });
  const key = createHmac('sha256', 'WebAppData').update(signingKey).digest();
  params.set('hash', createHmac('sha256', key)
    .update([...params].map(([k, v]) => k + '=' + v).sort().join('\n')).digest('hex'));
  return params.toString();
}

async function fixture(t) {
  let clock = new Date('2026-03-28T12:00:00Z');
  const app = express().use(express.json()).use('/api/district-cup', createCupRouter(() => clock));
  const server = app.listen(0, '127.0.0.1');
  t.after(() => server.close());
  await once(server, 'listening');
  return {
    advance(days) { clock = new Date(clock.getTime() + days * 86400000); },
    async call(id, path = 'status', body) {
      const response = await fetch('http://127.0.0.1:' + server.address().port + '/api/district-cup/' + path, {
        method: path === 'status' ? 'GET' : 'POST',
        headers: {
          'content-type': 'application/json', 'x-tpc-account-id': 'untrusted',
          ...(id && { 'x-telegram-init-data': credentials(id) })
        }, body: JSON.stringify(body)
      });
      return { status: response.status, ...await response.json() };
    }
  };
}

test('account hints and client-supplied winner fields cannot authenticate Cup writes', async t => {
  const { call } = await fixture(t);
  const result = await call(null, 'answer', { accountId: 'untrusted', winner: true, points: 200 });
  assert.equal(result.status, 401);
});

// Opt in with a local binary. No fixture downloads or connection to a running database.
test('atomic Cup answers, team invites, seasonal badges and weekly returns', {
  skip: !process.env.MONGOMS_SYSTEM_BINARY
}, async t => {
  const mongo = await MongoMemoryServer.create({ instance: { launchTimeout: 120000 } });
  const oldToken = process.env.BOT_TOKEN;
  process.env.BOT_TOKEN = signingKey;
  t.after(async () => {
    if (oldToken === undefined) delete process.env.BOT_TOKEN;
    else process.env.BOT_TOKEN = oldToken;
    await mongoose.disconnect();
    await mongo.stop();
  });
  await mongoose.connect(mongo.getUri());
  await User.create([101, 102, 103].map(telegramId => ({ telegramId, balance: 77 })));
  const { call, advance } = await fixture(t);
  const joined = await call(101, 'join', { district: 'Pazari i Ri' });
  assert.equal(joined.status, 200);
  const { code } = joined.team;
  const partner = await call(102, 'join', { code, district: 'Bllok' });
  assert.equal(partner.team.district, 'Pazari i Ri');
  assert.equal((await call(101, 'join', { district: 'Bllok' })).team.code, code);
  assert.equal(JSON.stringify(await call(103)).includes(code), false);
  assert.equal((await call(103, 'begin')).status, 403);
  const { board } = await call(101, 'begin');
  assert.equal((await call(101, 'begin')).board.ticket, board.ticket);
  const saved = await CupBoard.findOne({ ticket: board.ticket }).lean();
  const game = DISCIPLINES[0], ticket = board.ticket;
  const choice = [0, 1, 2].find(i => isCorrect(game, saved.puzzles[0], i));
  assert.equal((await call(102, 'answer', { game, choice, ticket })).status, 409);
  assert.equal((await call(101, 'answer', { game, choice: -1, ticket })).status, 400);
  const retries = await Promise.all(Array.from({ length: 5 }, () =>
    call(101, 'answer', { game, choice, ticket, points: 999, winner: 'untrusted' })));
  assert.ok(retries.every(r => r.status === 200 && r.teamPoints === 1));
  const receipt = await call(101, 'answer', { game, choice: (choice + 1) % 3, ticket });
  assert.equal(receipt.board.games[0].choice, choice);
  assert.equal(receipt.districts[0].points, 1);
  assert.equal((await call(102)).team.badge, true);
  assert.equal((await User.findOne({ telegramId: 101 })).balance, 77);
  advance(2);
  assert.equal((await call(102, 'begin')).status, 409);
  advance(5);
  const next = await call(102, 'begin');
  assert.equal(next.previousTeams, 1);
  assert.equal(next.returningTeams, 0);
  assert.equal(next.teamPoints, 0);
  assert.equal(next.team.badge, true);
  assert.equal((await call(101, 'answer', { game, choice, ticket })).status, 409);
  const nextDeal = await CupBoard.findOne({ ticket: next.board.ticket }).lean();
  const wrong = [0, 1, 2].find(i => !isCorrect(game, nextDeal.puzzles[0], i));
  const returned = await call(102, 'answer', { game, choice: wrong, ticket: next.board.ticket, points: 9 });
  assert.equal(returned.teamPoints, 0);
  assert.equal(returned.returningTeams, 1);
});
