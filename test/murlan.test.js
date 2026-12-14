import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ComboType,
  DEFAULT_CONFIG,
  detectCombo,
  legalCombosFromHand,
  canBeat,
  playTurn,
  aiChooseAction,
  dealPlayers,
  resolveOpeningCard
} from '../lib/murlan.js';

const card = (rank, suit = '') => ({ rank, suit });

test('detect single/joker', () => {
  const singleJB = detectCombo([card('JB')], DEFAULT_CONFIG);
  const singleJR = detectCombo([card('JR')], DEFAULT_CONFIG);
  const single2 = detectCombo([card('2')], DEFAULT_CONFIG);
  assert.equal(singleJB.type, ComboType.SINGLE);
  assert(singleJR.strength > singleJB.strength);
  assert(singleJB.strength > single2.strength);
});

test('red joker beats black joker', () => {
  const table = detectCombo([card('JB')], DEFAULT_CONFIG);
  const red = detectCombo([card('JR')], DEFAULT_CONFIG);
  assert.equal(canBeat(red, table, DEFAULT_CONFIG), true);
});

test('detect pair/trips', () => {
  const pair7 = detectCombo([card('7', '♣'), card('7', '♦')], DEFAULT_CONFIG);
  assert.equal(pair7.type, ComboType.PAIR);
  assert.equal(pair7.keyRank, '7');
  const tripsQ = detectCombo([card('Q', '♠'), card('Q', '♥'), card('Q', '♦')], DEFAULT_CONFIG);
  assert.equal(tripsQ.type, ComboType.TRIPS);
  assert.equal(tripsQ.keyRank, 'Q');
});

test('bomb wins over pair', () => {
  const table = detectCombo([card('9', '♣'), card('9', '♦')], DEFAULT_CONFIG);
  const bomb = detectCombo([
    card('K', '♣'), card('K', '♦'), card('K', '♥'), card('K', '♠')
  ], DEFAULT_CONFIG);
  assert.equal(canBeat(bomb, table, DEFAULT_CONFIG), true);
});

test('straight rules', () => {
  const config = { ...DEFAULT_CONFIG, enableFiveCard: true };
  const straight = detectCombo([
    card('6', '♣'),
    card('7', '♦'),
    card('8', '♥'),
    card('9', '♠'),
    card('10', '♣')
  ], config);
  assert.equal(straight.type, ComboType.STRAIGHT);
  const wrap = detectCombo([
    card('Q', '♣'),
    card('K', '♦'),
    card('A', '♥'),
    card('2', '♠'),
    card('3', '♠')
  ], config);
  assert.equal(wrap, null);
});

test('compare same type/size', () => {
  const table = detectCombo([card('10', '♠'), card('10', '♣')], DEFAULT_CONFIG);
  const cand1 = detectCombo([card('J', '♠'), card('J', '♦')], DEFAULT_CONFIG);
  const cand2 = detectCombo([card('9', '♠'), card('9', '♦')], DEFAULT_CONFIG);
  assert.equal(canBeat(cand1, table, DEFAULT_CONFIG), true);
  assert.equal(canBeat(cand2, table, DEFAULT_CONFIG), false);
});

test('starting player must open with 3♠', () => {
  const state = {
    players: [
      { hand: [card('3', '♠'), card('7', '♦')], finished: false },
      { hand: [card('4', '♠')], finished: false }
    ],
    turn: { activePlayer: 0, currentCombo: null, passesInRow: 0 },
    config: DEFAULT_CONFIG,
    lastWinner: 0,
    firstMove: true
  };
  assert.throws(() =>
    playTurn(state, { type: 'PLAY', cards: [card('7', '♦')] })
  );
  playTurn(state, { type: 'PLAY', cards: [card('3', '♠')] });
  assert.equal(state.firstMove, false);
});

test('dealPlayers marks starting player', () => {
  const deck = [
    card('3', '♠'), card('4', '♦'), card('5', '♠'), card('6', '♣')
  ];
  const players = dealPlayers(2, deck);
  const idx = players.findIndex((p) =>
    p.hand.some((c) => c.rank === '3' && c.suit === '♠')
  );
  assert.equal(players.startingPlayer, idx);
});

test('1v1 opening advances to the lowest spade held by a player', () => {
  const players = [
    { hand: [card('7', '♦'), card('5', '♠')] },
    { hand: [card('4', '♠'), card('K', '♣')] }
  ];

  assert.deepEqual(resolveOpeningCard(players), { rank: '4', suit: '♠', playerIndex: 1 });
});

test('fallback opening spade must be included in the first play', () => {
  const openingCard = { rank: '5', suit: '♠', playerIndex: 0 };
  const state = {
    players: [
      { hand: [card('5', '♠'), card('7', '♦')], finished: false },
      { hand: [card('6', '♠')], finished: false }
    ],
    turn: { activePlayer: 0, currentCombo: null, passesInRow: 0 },
    config: DEFAULT_CONFIG,
    openingCard,
    lastWinner: 0,
    firstMove: true
  };

  assert.throws(() => playTurn(state, { type: 'PLAY', cards: [card('7', '♦')] }));
  playTurn(state, { type: 'PLAY', cards: [card('5', '♠')] });
  assert.equal(state.firstMove, false);
});

test('round closes after passes', () => {
  const state = {
    players: [
      { hand: [card('3', '♠'), card('7', '♣')], finished: false },
      { hand: [card('4', '♠')], finished: false },
      { hand: [card('5', '♣')], finished: false },
      { hand: [card('6', '♣')], finished: false }
    ],
    turn: { activePlayer: 0, currentCombo: null, passesInRow: 0 },
    config: DEFAULT_CONFIG,
    lastWinner: 0
  };
  playTurn(state, { type: 'PLAY', cards: [card('3', '♠')] });
  playTurn(state, { type: 'PASS' });
  playTurn(state, { type: 'PASS' });
  playTurn(state, { type: 'PASS' });
  assert.equal(state.turn.currentCombo, null);
  assert.equal(state.turn.activePlayer, state.lastWinner);
});

test('aiChooseAction avoids breaking bomb', () => {
  const hand = [
    card('3', '♠'),
    card('4', '♦'),
    card('5', '♥'),
    card('9', '♣'),
    card('9', '♦'),
    card('9', '♥'),
    card('9', '♠')
  ];
  const action = aiChooseAction(hand, null, DEFAULT_CONFIG);
  assert.equal(action.type, 'PLAY');
  const ranks = action.cards.map((c) => c.rank);
  if (ranks.includes('9')) {
    assert.equal(action.cards.length, 4);
  }
});

test('bomb closes round immediately', () => {
  const state = {
    players: [
      {
        hand: [
          card('K', '♣'),
          card('K', '♦'),
          card('K', '♥'),
          card('K', '♠'),
          card('3', '♠')
        ],
        finished: false
      },
      { hand: [card('4', '♦')], finished: false },
      { hand: [card('5', '♥')], finished: false }
    ],
    turn: { activePlayer: 0, currentCombo: null, passesInRow: 0 },
    config: DEFAULT_CONFIG,
    lastWinner: 0,
    firstMove: false
  };
  const bomb = state.players[0].hand.slice(0, 4);
  playTurn(state, { type: 'PLAY', cards: bomb });
  assert.equal(state.turn.currentCombo, null);
  assert.equal(state.turn.activePlayer, 0);
});

test('bomb finishing hand passes lead', () => {
  const state = {
    players: [
      {
        hand: [
          card('Q', '♣'),
          card('Q', '♦'),
          card('Q', '♥'),
          card('Q', '♠')
        ],
        finished: false
      },
      { hand: [card('4', '♦')], finished: false },
      { hand: [card('5', '♥')], finished: false }
    ],
    turn: { activePlayer: 0, currentCombo: null, passesInRow: 0 },
    config: DEFAULT_CONFIG,
    lastWinner: 0,
    firstMove: false
  };
  const bomb = state.players[0].hand.slice();
  playTurn(state, { type: 'PLAY', cards: bomb });
  assert.equal(state.players[0].finished, true);
  assert.equal(state.turn.activePlayer, 1);
});

test('Murlan · group and run enumeration matches exhaustive play including tie order', () => {
  function exhaustive(hand, table, config) {
    const moves = [];
    function visit(start, picked) {
      for (let i = start; i < hand.length; i++) {
        const cards = [...picked, hand[i]];
        const combo = detectCombo(cards, config);
        if (combo && canBeat(combo, table, config)) moves.push(combo);
        visit(i + 1, cards);
      }
    }
    visit(0, []);
    return moves.sort((a, b) => a.strength - b.strength);
  }
  const examples = [
    [card('6','♦'),card('4','♠'),card('5','♠'),card('6','♠'),card('3','♠'),card('7','♠'),card('8','♦'),card('JB'),card('JR')],
    [card('4','♦'),card('4','♥'),card('Q','♥'),card('Q','♦'),card('4','♠'),card('2','♥'),card('4','♣'),card('JB')],
    [card('Q'),card('10'),card('9'),card('A'),card('J'),card('K'),card('2'),card('7'),card('8')]
  ];
  for (const overrides of [
    {}, { enableFiveCard: true }, { USE_JOKER_AS_WILD: true },
    { STRAIGHTS_REQUIRE_SAME_SUIT: true }, { MIN_STRAIGHT_LENGTH: 3 },
    { enableFiveCard: true, USE_JOKER_AS_WILD: true, bombBeatsEverything: false }
  ]) {
    const config = { ...DEFAULT_CONFIG, ...overrides };
    for (const table of [null, detectCombo([card('3'), card('3')])]) {
      for (const hand of examples) {
        assert.deepEqual(legalCombosFromHand(hand, table, config), exhaustive(hand, table, config));
      }
    }
  }
});

test('Murlan · the AI includes the actual lowest available spade even when a larger combo would omit it', () => {
  const held = [card('3','♦'), card('4','♥'), card('5','♠'), card('A','♦'), card('A','♥'), card('A','♠')];
  const opening = resolveOpeningCard([{ hand: held }]);
  const action = aiChooseAction(held, null, DEFAULT_CONFIG, opening);
  assert.deepEqual(action.cards, [held[2]]);
});
