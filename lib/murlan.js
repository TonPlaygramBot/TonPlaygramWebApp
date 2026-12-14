// Murlan Royale core logic implementation
// Based on spec & pseudocode provided.
/* eslint-disable */

export const ComboType = {
  SINGLE: 'SINGLE',
  PAIR: 'PAIR',
  TRIPS: 'TRIPS',
  BOMB_4K: 'BOMB_4K',
  STRAIGHT: 'STRAIGHT',
  FLUSH: 'FLUSH',
  FULL_HOUSE: 'FULL_HOUSE',
  STRAIGHT_FLUSH: 'STRAIGHT_FLUSH'
};

export const DEFAULT_CONFIG = {
  RANK_ORDER: ['3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K', 'A', '2', 'JB', 'JR'],
  USE_JOKER_AS_WILD: false,
  STRAIGHTS_REQUIRE_SAME_SUIT: false,
  MIN_STRAIGHT_LENGTH: 5,
  enableFiveCard: false,
  bombBeatsEverything: true
};

export function rankValue(rank, config = DEFAULT_CONFIG) {
  return config.RANK_ORDER.indexOf(rank);
}

export function sortHand(hand, config = DEFAULT_CONFIG) {
  return [...hand].sort((a, b) => {
    const rv = rankValue(a.rank, config) - rankValue(b.rank, config);
    if (rv !== 0) return rv;
    return a.suit.localeCompare(b.suit);
  });
}

export function resolveOpeningCard(players, config = DEFAULT_CONFIG) {
  const spadeRanks = config.RANK_ORDER.filter((rank) => rank !== 'JB' && rank !== 'JR');
  for (const rank of spadeRanks) {
    const playerIndex = players.findIndex((player) =>
      player.hand.some((card) => card.rank === rank && card.suit === '♠')
    );
    if (playerIndex !== -1) return { rank, suit: '♠', playerIndex };
  }
  return null;
}

export function sameRank(cards) {
  return cards.every((c) => c.rank === cards[0].rank);
}

function isJoker(card) {
  return card.rank === 'JR' || card.rank === 'JB';
}

export function canMakeSameRankWithJoker(cards, n, config = DEFAULT_CONFIG) {
  if (!config.USE_JOKER_AS_WILD) return false;
  const nonJoker = cards.filter((c) => !isJoker(c));
  const jokerCount = cards.length - nonJoker.length;
  if (cards.length !== n) return false;
  if (nonJoker.length === 0) return jokerCount === n;
  const baseRank = nonJoker[0].rank;
  if (!nonJoker.every((c) => c.rank === baseRank)) return false;
  return nonJoker.length + jokerCount === n;
}

export function resolvedRank(cards, n, config = DEFAULT_CONFIG) {
  const nonJoker = cards.filter((c) => !isJoker(c));
  if (nonJoker.length > 0) return nonJoker[0].rank;
  return config.RANK_ORDER[config.RANK_ORDER.length - 1];
}

export function fourOfKind(cards, config = DEFAULT_CONFIG) {
  if (cards.length !== 4) return false;
  if (sameRank(cards)) return true;
  return canMakeSameRankWithJoker(cards, 4, config);
}

export function isFlush(cards) {
  return cards.every((c) => c.suit === cards[0].suit);
}

export function isStraight(cards, config = DEFAULT_CONFIG) {
  if (cards.length < config.MIN_STRAIGHT_LENGTH) return false;
  if (cards.some((c) => c.rank === '2')) return false;
  const sorted = sortHand(cards, config);
  const ranks = sorted.map((c) => rankValue(c.rank, config));
  const minRank = rankValue('3', config);
  if (ranks[0] < minRank) return false;
  for (let i = 1; i < ranks.length; i++) {
    if (ranks[i] !== ranks[i - 1] + 1) return false;
  }
  if (config.STRAIGHTS_REQUIRE_SAME_SUIT && !isFlush(cards)) return false;
  return true;
}

export function straightHighCard(cards, config = DEFAULT_CONFIG) {
  if (!isStraight(cards, config)) return null;
  const sorted = sortHand(cards, config);
  return sorted[sorted.length - 1].rank;
}

export function isFullHouse(cards) {
  if (cards.length !== 5) return false;
  const counts = {};
  for (const c of cards) counts[c.rank] = (counts[c.rank] || 0) + 1;
  const values = Object.values(counts).sort();
  return values[0] === 2 && values[1] === 3;
}

export function isStraightFlush(cards, config = DEFAULT_CONFIG) {
  return isStraight(cards, config) && isFlush(cards);
}

export function detectCombo(cards, config = DEFAULT_CONFIG) {
  const n = cards.length;
  if (n === 0) return null;
  if (n === 1) {
    const rank = cards[0].rank;
    return { type: ComboType.SINGLE, cards, keyRank: rank, strength: 100 + rankValue(rank, config) };
  }
  if (n === 2 && (sameRank(cards) || canMakeSameRankWithJoker(cards, 2, config))) {
    const baseRank = resolvedRank(cards, 2, config);
    return { type: ComboType.PAIR, cards, keyRank: baseRank, strength: 200 + rankValue(baseRank, config) };
  }
  if (n === 3 && (sameRank(cards) || canMakeSameRankWithJoker(cards, 3, config))) {
    const baseRank = resolvedRank(cards, 3, config);
    return { type: ComboType.TRIPS, cards, keyRank: baseRank, strength: 300 + rankValue(baseRank, config) };
  }
  if (n === 4 && fourOfKind(cards, config)) {
    const baseRank = resolvedRank(cards, 4, config);
    return { type: ComboType.BOMB_4K, cards, keyRank: baseRank, strength: 900 + rankValue(baseRank, config) };
  }
  if (n === 5 && config.enableFiveCard) {
    if (isStraightFlush(cards, config)) {
      const high = straightHighCard(cards, config);
      return {
        type: ComboType.STRAIGHT_FLUSH,
        cards,
        keyRank: high,
        strength: 880 + rankValue(high, config)
      };
    }
    const counts = {};
    for (const c of cards) counts[c.rank] = (counts[c.rank] || 0) + 1;
    const quadRank = Object.keys(counts).find((r) => counts[r] === 4);
    if (quadRank) {
      return {
        type: ComboType.BOMB_4K,
        cards,
        keyRank: quadRank,
        strength: 860 + rankValue(quadRank, config)
      };
    }
    if (isFullHouse(cards)) {
      const tripleRank = Object.keys(counts).find((r) => counts[r] === 3);
      return {
        type: ComboType.FULL_HOUSE,
        cards,
        keyRank: tripleRank,
        strength: 840 + rankValue(tripleRank, config)
      };
    }
    if (isFlush(cards)) {
      const high = sortHand(cards, config)[n - 1].rank;
      return {
        type: ComboType.FLUSH,
        cards,
        keyRank: high,
        strength: 820 + rankValue(high, config)
      };
    }
    if (isStraight(cards, config)) {
      const high = straightHighCard(cards, config);
      return {
        type: ComboType.STRAIGHT,
        cards,
        keyRank: high,
        strength: 800 + rankValue(high, config)
      };
    }
  }
  if (n >= config.MIN_STRAIGHT_LENGTH && isStraight(cards, config)) {
    const high = straightHighCard(cards, config);
    return {
      type: ComboType.STRAIGHT,
      cards,
      keyRank: high,
      strength: 800 + rankValue(high, config)
    };
  }
  return null;
}

export function isBomb(combo) {
  return combo && combo.type === ComboType.BOMB_4K;
}

export function canBeat(candidate, onTable, config = DEFAULT_CONFIG) {
  if (!onTable) return true;
  if (candidate.type === onTable.type && candidate.cards.length === onTable.cards.length) {
    return candidate.strength > onTable.strength;
  }
  if (isBomb(candidate) && (candidate.cards.length === onTable.cards.length || config.bombBeatsEverything)) {
    return true;
  }
  return false;
}


// An 18-card hand has 262,143 non-empty subsets. Enumerate groups and
// consecutive rank runs directly, leaving detectCombo as the rules authority.
export function legalCombosFromHand(hand, onTable, config = DEFAULT_CONFIG) {
  const buckets = new Map();
  const wild = [];
  hand.forEach((card, i) => {
    if (!buckets.has(card.rank)) buckets.set(card.rank, []);
    buckets.get(card.rank).push(i);
    if (config.USE_JOKER_AS_WILD && isJoker(card)) wild.push(i);
  });
  const candidates = new Map();
  const selected = [];
  function consider() {
    const indices = selected.slice().sort((a, b) => a - b);
    const key = indices.join(',');
    if (candidates.has(key)) return;
    const combo = detectCombo(indices.map(i => hand[i]), config);
    if (combo && canBeat(combo, onTable, config)) candidates.set(key, { combo, indices });
  }
  function groups(pool, start, min, max) {
    for (let i = start; i < pool.length; i++) {
      selected.push(pool[i]);
      if (selected.length >= min) consider();
      if (selected.length < max) groups(pool, i + 1, min, max);
      selected.pop();
    }
  }
  for (const [rank, bucket] of buckets) {
    if (wild.length && (rank === 'JR' || rank === 'JB')) continue;
    groups(bucket.concat(wild), 0, 1, 4);
  }
  if (wild.length) groups(wild, 0, 1, 4);
  // Optional poker combinations include mixed ranks and four plus a kicker.
  if (config.enableFiveCard && hand.length >= 5) {
    groups(hand.map((_, i) => i), 0, 5, 5);
  }
  function runs(rankIndex) {
    if (rankIndex >= config.RANK_ORDER.length) return;
    const rank = config.RANK_ORDER[rankIndex];
    if (rank === '2' || !buckets.has(rank)) return;
    for (const i of buckets.get(rank)) {
      selected.push(i);
      if (selected.length >= config.MIN_STRAIGHT_LENGTH &&
          !(selected.length === 5 && config.enableFiveCard)) consider();
      runs(rankIndex + 1);
      selected.pop();
    }
  }
  for (let i = 0; i < config.RANK_ORDER.length; i++) runs(i);

  // Preserve the old depth-first tie break, including hands in unsorted order.
  return [...candidates.values()].sort((a, b) => {
    if (a.combo.strength !== b.combo.strength) return a.combo.strength - b.combo.strength;
    const count = Math.min(a.indices.length, b.indices.length);
    for (let i = 0; i < count; i++) {
      if (a.indices[i] !== b.indices[i]) return a.indices[i] - b.indices[i];
    }
    return a.indices.length - b.indices.length;
  }).map(entry => entry.combo);
}

export function nextAlive(i, state) {
  const n = state.players.length;
  let idx = (i + 1) % n;
  while (state.players[idx].finished) {
    idx = (idx + 1) % n;
  }
  return idx;
}

export function dealPlayers(numPlayers, deck) {
  const players = Array.from({ length: numPlayers }, () => ({ hand: [] }));
  const shuffled = [...deck];
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }
  let p = 0;
  for (const card of shuffled) {
    players[p].hand.push(card);
    p = (p + 1) % numPlayers;
  }
  players.forEach((pl) => { pl.hand = sortHand(pl.hand); });
  const openingCard = resolveOpeningCard(players);
  players.startingPlayer = openingCard?.playerIndex ?? -1;
  players.openingCard = openingCard;
  return players;
}

export function playTurn(state, action) {
  if (state.firstMove === undefined) state.firstMove = true;
  const player = state.players[state.turn.activePlayer];
  if (state.firstMove) {
    const openingCard = state.openingCard || resolveOpeningCard(state.players, state.config);
    if (!openingCard || state.turn.activePlayer !== openingCard.playerIndex) {
      throw new Error('opening spade player must start');
    }
  }
  if (action.type === 'PASS') {
    state.turn.passesInRow += 1;
    if (state.turn.passesInRow === state.players.filter((p) => !p.finished).length - 1) {
      state.turn.currentCombo = null;
      state.turn.passesInRow = 0;
      state.turn.activePlayer = state.lastWinner;
    } else {
      state.turn.activePlayer = nextAlive(state.turn.activePlayer, state);
    }
    return;
  }
  const combo = detectCombo(action.cards, state.config);
  if (!combo) throw new Error('invalid combo');
  if (!canBeat(combo, state.turn.currentCombo, state.config)) throw new Error('cannot beat');
  if (state.firstMove) {
    const openingCard = state.openingCard || resolveOpeningCard(state.players, state.config);
    const hasOpeningCard = action.cards.some(
      (c) => c.rank === openingCard?.rank && c.suit === openingCard?.suit
    );
    if (!hasOpeningCard) throw new Error(`first move must include ${openingCard?.rank || ''}♠`);
    state.firstMove = false;
  }
  for (const card of action.cards) {
    const idx = player.hand.findIndex((c) => c.rank === card.rank && c.suit === card.suit);
    if (idx !== -1) player.hand.splice(idx, 1);
  }
  state.lastWinner = state.turn.activePlayer;
  state.turn.passesInRow = 0;
  const isBombPlay = combo.type === ComboType.BOMB_4K;
  state.turn.currentCombo = isBombPlay ? null : combo;
  if (player.hand.length === 0) {
    player.finished = true;
    if (state.players.filter((p) => !p.finished).length === 1) {
      state.gameEnded = true;
      return;
    }
  }
  if (isBombPlay) {
    if (player.finished) {
      state.turn.activePlayer = nextAlive(state.turn.activePlayer, state);
    } else {
      state.turn.activePlayer = state.lastWinner;
    }
  } else {
    state.turn.activePlayer = nextAlive(state.turn.activePlayer, state);
  }
}

function usesJoker(cards) {
  return cards.some((c) => isJoker(c));
}

function breaksBomb(combo, hand) {
  const counts = {};
  for (const c of hand) counts[c.rank] = (counts[c.rank] || 0) + 1;
  const bombRanks = Object.keys(counts).filter((r) => counts[r] === 4);
  for (const r of bombRanks) {
    const used = combo.cards.filter((c) => c.rank === r).length;
    if (used > 0 && used < 4) return true;
    if (used === 4 && combo.cards.length > 4) return true;
  }
  return false;
}

export function aiChooseAction(hand, onTable, config = DEFAULT_CONFIG, requiredCard = null) {
  const moves = legalCombosFromHand(hand, onTable, config).filter(combo =>
    !requiredCard || combo.cards.some(c => c.rank === requiredCard.rank && c.suit === requiredCard.suit)
  );
  if (moves.length === 0) return { type: 'PASS' };
  const value = (c) => {
    let base = onTable ? c.strength : -c.cards.length;
    base += usesJoker(c.cards) * 0.1;
    if (breaksBomb(c, hand)) base += 100;
    return base;
  };
  moves.sort((a, b) => value(a) - value(b));
  return { type: 'PLAY', cards: moves[0].cards };
}
