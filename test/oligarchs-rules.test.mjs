import assert from 'node:assert/strict';
import test from 'node:test';
import {
  CREDIT,
  COST,
  FIELDS,
  FORKS,
  GROUPS,
  ROUNDS,
  eventNames
} from '../webapp/src/games/oligarchs/fields.mjs';
import {
  createGame,
  activeSeat,
  applyAction,
  chooseAction,
  portfolio,
  rent,
  resale,
  routes,
  value,
  worth,
  nextBid
} from '../webapp/src/games/oligarchs/rules.mjs';

const play = (g, type, opts = {}) => applyAction(g, activeSeat(g), { type, ...opts });
function roll(g, die, card = 0) {
  const draws = [(die - 0.5) / 6, card];
  return applyAction(g, activeSeat(g), { type: 'roll', dice: 99 }, () => draws.shift());
}
function own(g, index, owner = 0, level = 0) {
  g.lots[index] = { owner, level };
}
function nextRound(g) {
  let current = play(g, 'end');
  for (let seat = 1; seat < 4; seat++) current = play(play(roll(current, 1), 'pass'), 'end');
  return current;
}

test('All 32 squares, six sectors, and four paid routes are connected; a choice moves only once', () => {
  assert.equal(FIELDS.length, 32);
  const lots = FIELDS.filter((f) => f.type === 'lot');
  assert.deepEqual(new Set(lots.map((f) => f.group)), new Set(Object.keys(GROUPS)));
  for (const name of ['Rriolli', 'Sazani', 'Zvërneci']) assert.ok(lots.some((f) => f.name === name));
  for (const fork of FORKS) {
    const g = createGame();
    g.players[0].pos = fork;
    const pending = roll(g, 1);
    assert.equal(pending.dice, 1);
    assert.equal(pending.phase, 'route');
    assert.equal(pending.players[0].pos, fork);
    assert.deepEqual(routes(pending), [[fork + 1], [fork + 3]]);
    assert.throws(() => play(pending, 'route', { short: 1 }));
    const plain = play(pending, 'route', { short: false });
    const fast = applyAction(pending, 0, { type: 'route', short: true }, () => 0.001);
    assert.equal(plain.players[0].pos, fork + 1);
    assert.equal(fast.players[0].pos, fork + 3);
    assert.deepEqual(fast.lastPath, [fork + 3]);
    assert.equal(fast.lastRoll.id, pending.lastRoll.id);
    assert.equal(fast.players[0].cash, g.players[0].cash - CREDIT - (fork === 26 ? 65 : 0));
    assert.throws(() => play(fast, 'route', { short: true }));
    g.players[0].cash = CREDIT - 1;
    const poor = roll(g, 1);
    assert.notEqual(poor.phase, 'route');
    assert.equal(poor.players[0].pos, fork + 1);
  }
  const g = createGame();
  g.players[0].pos = 31;
  const result = roll(g, 2);
  assert.deepEqual(result.lastPath, [0, 1]);
  assert.equal(result.players[0].cash, 970);
});

test('Buying, development, sector rent and liquidation use game credits and preserve prior snapshots', () => {
  const initial = createGame(),
    pending = roll(initial, 1);
  assert.equal(pending.phase, 'buy');
  const bought = play(pending, 'buy');
  assert.equal(bought.players[0].cash, 850 - FIELDS[1].price);
  assert.equal(bought.players[0].influence, 1);
  assert.equal(pending.lots[1].owner, null);
  assert.equal(play(pending, 'pass').lots[1].owner, null);
  const built = play(bought, 'build', { index: 1 });
  assert.equal(built.turn, 1);
  assert.equal(built.players[0].cash, bought.players[0].cash - COST);
  assert.equal(built.players[0].influence, 2);
  assert.equal(value(built, 1), FIELDS[1].price + 105);
  const single = rent(built, 1);
  own(built, 2);
  assert.equal(rent(built, 1), single + 20);
  const visited = roll(built, 1);
  assert.equal(visited.phase, 'manage');
  assert.equal(visited.players[1].cash, 850 - single - 20);
  assert.equal(visited.players[0].cash, built.players[0].cash + single + 20);
  for (const type of ['sell', 'build']) assert.throws(() => play(visited, type, { index: 1 }));
  const owner = { ...visited, turn: 0 };
  const sold = play(owner, 'sell', { index: 1 });
  assert.deepEqual(sold.lots[1], { owner: null, level: 0 });
  assert.equal(sold.players[0].cash, owner.players[0].cash + resale(owner, 1));
  assert.equal(owner.lots[1].level, 1);
  const max = play(owner, 'build', { index: 1 });
  assert.equal(max.lots[1].level, 2);
  assert.throws(() => play({ ...max, phase: 'manage', turn: 0 }, 'build', { index: 1 }));
});

test('Tender bidding skips passed seats, charges only the winner and pays at round close', () => {
  const initial = createGame();
  initial.players[0].pos = 7;
  const opened = roll(initial, 1);
  assert.equal(opened.phase, 'auction');
  assert.equal(nextBid(opened), 75);
  assert.throws(() => applyAction(opened, 2, { type: 'bid' }));
  const noBid = ['pass', 'pass', 'pass', 'pass'].reduce((g, type) => play(g, type), opened);
  assert.equal(noBid.phase, 'manage');
  assert.ok(noBid.players.every((p) => p.cash === 850 && !p.contracts.length));
  const bid = play(opened, 'bid', { amount: 1 });
  assert.equal(bid.auction.bid, 75);
  assert.equal(nextBid(bid), 100);
  const broke = structuredClone(bid);
  broke.players[1].cash = 99;
  assert.throws(() => play(broke, 'bid'));
  const rival = play(play(bid, 'pass'), 'bid');
  assert.equal(activeSeat(rival), 3);
  const counter = play(play(rival, 'pass'), 'bid');
  assert.equal(activeSeat(counter), 2);
  const win = play(counter, 'pass');
  assert.equal(win.turn, 0);
  assert.equal(win.phase, 'manage');
  assert.equal(win.auction, null);
  assert.equal(win.players[0].cash, 850 - 125);
  assert.deepEqual(win.players[0].contracts, [FIELDS[8].name]);
  assert.equal(win.players[2].cash, 850);
  assert.equal(win.players[0].influence, 3);
  assert.deepEqual(opened.auction.out, []);
  const paid = nextRound(win);
  assert.equal(paid.players[0].cash, win.players[0].cash + 20 + 3 * 3);
  assert.equal(worth(paid, 0), paid.players[0].cash + 145);
});

test('Only the counterparty can accept a legal trade. The original turn advances after the answer', () => {
  const g = { ...createGame(), phase: 'manage' };
  own(g, 1, 0, 2);
  own(g, 2, 2, 1);
  own(g, 4);
  for (const [give, take] of [
    [1, 1],
    [1, 4],
    [1, 5],
    [2, 1],
    [1.1, 2],
    [1, 99]
  ]) {
    assert.throws(() => play(g, 'trade', { give, take }));
  }
  const offer = play(g, 'trade', { give: 1, take: 2, partner: 3 });
  assert.equal(activeSeat(offer), 2);
  assert.throws(() => applyAction(offer, 0, { type: 'accept' }));
  assert.throws(() => play(offer, 'sell', { index: 2 }));
  const accepted = play(offer, 'accept');
  assert.deepEqual(accepted.lots[1], { owner: 2, level: 2 });
  assert.deepEqual(accepted.lots[2], { owner: 0, level: 1 });
  assert.equal(accepted.players[2].influence, 3);
  assert.equal(accepted.turn, 1);
  const declined = play(offer, 'reject');
  assert.deepEqual(declined.lots, g.lots);
  assert.equal(declined.turn, 1);
  assert.equal(declined.trade, null);
});

test('All six news cards respond to holdings, influence and next-turn delays', () => {
  const g = createGame();
  g.players[0].pos = 13;
  own(g, 4);
  own(g, 11, 0, 1);
  g.players[0].influence = 3;
  const cards = eventNames.map((name, i) => {
    const event = roll(g, 1, (i + 0.5) / eventNames.length);
    assert.ok(event.notice.startsWith(name));
    return event;
  });
  assert.deepEqual(
    cards.map((c) => c.players[0].cash - 850),
    [-65, -49, 0, 145, 0, 77]
  );
  assert.equal(cards[2].lots[11].level, 0);
  assert.equal(cards[2].players[0].influence, 2);
  assert.equal(cards[4].players[0].delay, true);
  const delayed = play(roll(nextRound(cards[4]), 1), 'pass');
  assert.throws(() => play(delayed, 'build', { index: 4 }));
  const restored = play(roll(nextRound(delayed), 2), 'pass');
  assert.equal(play(restored, 'build', { index: 4 }).lots[4].level, 1);
});

test('Investigations revoke a contract, seize the lowest valued lot or levy a fine. Bank pays influence.', () => {
  const g = createGame();
  g.players[0].pos = 9;
  g.players[0].contracts = ['Project'];
  g.players[0].influence = 6;
  own(g, 4);
  own(g, 2, 0, 1);
  const revoked = roll(g, 1, 0.1);
  assert.equal(revoked.players[0].contracts.length, 0);
  assert.equal(g.players[0].contracts.length, 1);
  const seized = roll(g, 1, 0.95);
  assert.deepEqual(
    portfolio(seized, 0).map((f) => f.index),
    [2]
  );
  assert.equal(roll(g, 1, 0.6).players[0].cash, 850 - 35 - 24);
  g.players[0].pos = 19;
  assert.equal(roll(g, 1).players[0].cash, 850 + 55 + 30);
});

test('Multiple deterministic AI matches finish after 48 rolls and rank by net worth, including ties', () => {
  const invalid = createGame();
  for (const wrong of [1, 4, -1, 0.5, null, '0'])
    assert.throws(() => applyAction(invalid, wrong, { type: 'roll' }));
  for (const input of [null, {}, [], { type: 'bid' }, { type: 'end' }])
    assert.throws(() => applyAction(invalid, 0, input));
  for (let seed = 1; seed <= 12; seed++) {
    let state = seed;
    const random = () => (state = (state * 16807) % 2147483647) / 2147483647;
    let g = createGame(),
      moves = 0;
    const rolls = [];
    while (g.phase !== 'finished') {
      assert.ok(++moves < 600);
      const seat = activeSeat(g);
      const prev = g;
      const action = chooseAction(g, seed % 2 ? 'easy' : 'normal');
      g = applyAction(g, seat, action, random);
      if (g.lastRoll?.id !== prev.lastRoll?.id) rolls.push(g.lastRoll.id);
      for (const p of g.players) {
        assert.ok(p.pos >= 0 && p.pos < 32);
        assert.ok(Number.isSafeInteger(p.cash));
      }
      assert.ok(g.log.length <= 12);
    }
    assert.equal(g.round, 12);
    assert.deepEqual(
      rolls,
      Array.from({ length: 4 * ROUNDS }, (_, i) => i + 1)
    );
    assert.equal(activeSeat(g), null);
    assert.equal(chooseAction(g), null);
    assert.throws(() => play(g, 'roll'));
    assert.equal(worth(g, g.winner), Math.max(...g.players.map((_, s) => worth(g, s))));
  }
  const draw = play({ ...createGame(), round: 12, turn: 3, phase: 'manage' }, 'end');
  assert.deepEqual(draw.winners, [0, 1, 2, 3]);
});

test('AI can initiate a balanced swap to earn a sector rent bonus without forcing the recipient', () => {
  const g = { ...createGame(), phase: 'manage', turn: 1, round: 2 };
  own(g, 4, 1); // coast, 210
  own(g, 1, 1); // city, 260
  own(g, 23, 0); // coast, 255
  const offer = chooseAction(g);
  assert.deepEqual(offer, { type: 'trade', give: 1, take: 23 });
  const pending = applyAction(g, 1, offer);
  assert.equal(activeSeat(pending), 0);
  assert.equal(play(pending, 'reject').lots[23].owner, 0);
  const accepted = play(pending, 'accept');
  assert.equal(rent(accepted, 4), rent(g, 4) + 20);
});
