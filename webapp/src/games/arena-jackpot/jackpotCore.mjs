// Arena Jackpot is a free local arcade game. Its points have no monetary,
// wallet, leaderboard, exchange, purchase, transfer or redemption use.
import { FULL_RACK, simulateBowlingRoll } from '../bowling-royale/bowlingCore.mjs';

export const JACKPOT_STORAGE_KEY = 'tonplaygram.arena-jackpot.arcade.v1';
export const JACKPOT_SYMBOLS = Object.freeze([
  { id: 'chip', label: 'Arena chip', weight: 7, threePoints: 35 },
  { id: 'bolt', label: 'Lightning', weight: 5, threePoints: 45 },
  { id: 'crown', label: 'Crown', weight: 4, threePoints: 60 },
  { id: 'gem', label: 'Sapphire', weight: 3, threePoints: 80 },
  { id: 'star', label: 'Arena star', weight: 2, threePoints: 120 },
  { id: 'bonus', label: 'Bowling bonus', weight: 7, threePoints: 70 }
].map(Object.freeze));
const REEL_COUNT = 3;
const PAIR_POINTS = 10;
const BONUS_MAX_DELIVERIES = 3;
const BONUS_POINTS_PER_PIN = 3;
const HISTORY_LIMIT = 24;
const MAX_SPINS = 1_000_000_000;
const VERSION = 1;
const RANDOM_SPACE = 2 ** 32;
const WEIGHT_TOTAL = JACKPOT_SYMBOLS.reduce((sum, symbol) => sum + symbol.weight, 0);
const RANDOM_LIMIT = RANDOM_SPACE - RANDOM_SPACE % WEIGHT_TOTAL;
const CATALOG = new Map(JACKPOT_SYMBOLS.map((symbol) => [symbol.id, symbol]));
const tripleProbability = (symbol) => (symbol.weight / WEIGHT_TOTAL) ** REEL_COUNT;
const perSymbolOdds = JACKPOT_SYMBOLS.map((symbol) => Object.freeze({
  id: symbol.id, weight: symbol.weight, probability: symbol.weight / WEIGHT_TOTAL,
  threeProbability: tripleProbability(symbol), threePoints: symbol.threePoints
}));
const pairProbability = perSymbolOdds.reduce((sum, { probability: p }) => sum + 3 * p ** 2 * (1 - p), 0);
const totalTripleProbability = perSymbolOdds.reduce((sum, s) => sum + s.threeProbability, 0);
export const JACKPOT_ODDS = Object.freeze({
  reelCount: REEL_COUNT,
  totalWeight: WEIGHT_TOTAL,
  symbols: Object.freeze(perSymbolOdds),
  pairProbability,
  pairPoints: PAIR_POINTS,
  tripleProbability: totalTripleProbability,
  missProbability: 1 - pairProbability - totalTripleProbability,
  bonusProbability: tripleProbability(CATALOG.get('bonus')),
  bonusDeliveries: BONUS_MAX_DELIVERIES,
  bonusPointsPerPin: BONUS_POINTS_PER_PIN
});

let localRunCounter = 0;
function makeRunId() {
  return globalThis.crypto?.randomUUID?.() ?? `run-${Date.now().toString(36)}-${++localRunCounter}`;
}
const isRunId = (value) => typeof value === 'string' && /^[a-zA-Z0-9_-]{1,96}$/.test(value);
const spinIdFor = (state, index) => `${state.runId}:${index}`;
const boundedInt = (value, min, max) => Number.isSafeInteger(value) && value >= min && value <= max;

export function createJackpotState({ runId = makeRunId() } = {}) {
  if (!isRunId(runId)) throw new TypeError('Invalid local Arena session ID');
  return {
    version: VERSION, runId, phase: 'idle', spin: null, bonus: null,
    points: 0, spinsPlayed: 0, historyOffset: 0, archivedPoints: 0, history: []
  };
}

// Independent unsigned samples. Reject the short tail so integer weights
// produce exactly the advertised probabilities (without modulo bias).
function drawUint32() {
  if (typeof globalThis.crypto?.getRandomValues !== 'function') {
    throw new Error('This browser cannot start a random arcade spin');
  }
  return globalThis.crypto.getRandomValues(new Uint32Array(1))[0];
}

export function createSeededJackpotRng(seed = 1) {
  if (!Number.isSafeInteger(seed)) throw new TypeError('Invalid replay seed');
  let cursor = seed >>> 0;
  return () => {
    cursor = (Math.imul(cursor, 1664525) + 1013904223) >>> 0;
    return cursor;
  };
}

function drawReelSymbol(rng) {
  for (let draw = 0; draw < 128; draw++) {
    const value = rng();
    if (!boundedInt(value, 0, RANDOM_SPACE - 1)) throw new RangeError('Invalid random reel sample');
    if (value >= RANDOM_LIMIT) continue;
    let index = value % WEIGHT_TOTAL;
    for (const symbol of JACKPOT_SYMBOLS) {
      if (index < symbol.weight) return symbol.id;
      index -= symbol.weight;
    }
  }
  throw new Error('Could not draw a reel outcome');
}

export function evaluateJackpotReels(reels) {
  if (!Array.isArray(reels) || reels.length !== REEL_COUNT || [...reels].some((id) => !CATALOG.has(id))) {
    throw new TypeError('Invalid Arena reels');
  }
  const unique = new Set(reels).size;
  if (unique === 1) {
    const qualifiesBonus = reels[0] === 'bonus';
    return {
      kind: qualifiesBonus ? 'bonus' : 'triple',
      points: CATALOG.get(reels[0]).threePoints,
      qualifiesBonus
    };
  }
  return { kind: unique === 2 ? 'pair' : 'miss', points: unique === 2 ? PAIR_POINTS : 0, qualifiesBonus: false };
}

export function beginJackpotSpin(state, rng = drawUint32) {
  if (state.phase !== 'idle' && state.phase !== 'settled') return state;
  if (state.spinsPlayed >= MAX_SPINS) throw new RangeError('Start a fresh local Arena session');
  if (typeof rng !== 'function') throw new TypeError('Expected a random sample function');
  const reels = Array.from({ length: REEL_COUNT }, () => drawReelSymbol(rng));
  return {
    ...state, phase: 'spinning', bonus: null,
    spin: { id: spinIdFor(state, state.spinsPlayed + 1), reels, ...evaluateJackpotReels(reels) }
  };
}

export function revealJackpotSpin(state, spinId) {
  if (state.phase !== 'spinning' || state.spin?.id !== spinId) return state;
  return { ...state, phase: 'result' };
}

function settle(state, bonusPoints) {
  const { spin } = state;
  const entry = {
    id: spin.id, reels: [...spin.reels], basePoints: spin.points, bonusPoints,
    points: spin.points + bonusPoints
  };
  const evicted = state.history.length === HISTORY_LIMIT ? state.history[0] : null;
  return {
    ...state, phase: 'settled',
    points: state.points + entry.points, spinsPlayed: state.spinsPlayed + 1,
    historyOffset: state.historyOffset + Number(Boolean(evicted)),
    archivedPoints: state.archivedPoints + (evicted?.points ?? 0),
    history: [...state.history.slice(evicted ? 1 : 0), entry]
  };
}

export function settleJackpotSpin(state, spinId) {
  if (state.phase !== 'result' || state.spin?.id !== spinId) return state;
  if (!state.spin.qualifiesBonus) return settle(state, 0);
  return {
    ...state, phase: 'bonus',
    bonus: { spinId, attempts: 0, deliveries: [], totalPins: 0, maxDeliveries: BONUS_MAX_DELIVERIES }
  };
}

export function rollJackpotBonus(state, spinId, controls = {}, expectedAttempt = state.bonus?.attempts) {
  const { bonus } = state;
  if (state.phase !== 'bonus' || bonus?.spinId !== spinId ||
      expectedAttempt !== bonus.attempts || bonus.attempts >= BONUS_MAX_DELIVERIES) {
    return { state, delivery: null };
  }
  const index = bonus.attempts;
  const delivery = simulateBowlingRoll({
    start: controls.start, aim: controls.aim, power: controls.power, spin: controls.spin,
    matchDeliveryCount: index
  }, FULL_RACK);
  const stored = {
    id: `${spinId}/ball-${index + 1}`,
    knockedCount: delivery.knockedCount,
    knockedIds: [...delivery.knockedIds],
    standingMask: delivery.standingMask
  };
  return {
    state: {
      ...state, bonus: {
        ...bonus, attempts: index + 1,
        deliveries: [...bonus.deliveries, stored],
        totalPins: bonus.totalPins + delivery.knockedCount
      }
    },
    delivery: { ...delivery, id: stored.id }
  };
}

export function completeJackpotBonus(state, spinId) {
  const { bonus } = state;
  if (state.phase !== 'bonus' || bonus?.spinId !== spinId || bonus.attempts !== BONUS_MAX_DELIVERIES) {
    return state;
  }
  return settle(state, bonus.totalPins * BONUS_POINTS_PER_PIN);
}

function validBonus(bonus, spinId) {
  if (bonus?.spinId !== spinId || bonus.maxDeliveries !== BONUS_MAX_DELIVERIES ||
      !boundedInt(bonus.attempts, 0, BONUS_MAX_DELIVERIES) ||
      !Array.isArray(bonus.deliveries) || bonus.deliveries.length !== bonus.attempts ||
      !boundedInt(bonus.totalPins, 0, BONUS_MAX_DELIVERIES * 10)) return false;
  let pins = 0;
  for (let i = 0; i < bonus.deliveries.length; i++) {
    const shot = bonus.deliveries[i];
    if (shot?.id !== `${spinId}/ball-${i + 1}` || !boundedInt(shot.knockedCount, 0, 10) ||
        !Array.isArray(shot.knockedIds) || shot.knockedIds.length !== shot.knockedCount ||
        new Set(shot.knockedIds).size !== shot.knockedCount ||
        [...shot.knockedIds].some((id) => !boundedInt(id, 1, 10))) return false;
    const finalMask = shot.knockedIds.reduce((mask, id) => mask & ~(1 << (id - 1)), FULL_RACK);
    if (shot.standingMask !== finalMask) return false;
    pins += shot.knockedCount;
  }
  return bonus.totalPins === pins;
}

function allowedBonusPoints(outcome, value) {
  if (!outcome.qualifiesBonus) return value === 0;
  return boundedInt(value, 0, BONUS_MAX_DELIVERIES * 10 * BONUS_POINTS_PER_PIN) && value % BONUS_POINTS_PER_PIN === 0;
}

export function isValidJackpotState(state) {
  if (!state || state.version !== VERSION || !isRunId(state.runId) ||
      !['idle', 'spinning', 'result', 'bonus', 'settled'].includes(state.phase) ||
      !boundedInt(state.spinsPlayed, 0, MAX_SPINS) ||
      !boundedInt(state.historyOffset, 0, state.spinsPlayed) ||
      !boundedInt(state.archivedPoints, 0, state.historyOffset * 160) ||
      !boundedInt(state.points, 0, state.spinsPlayed * 160) ||
      !Array.isArray(state.history) || state.history.length !== Math.min(state.spinsPlayed, HISTORY_LIMIT) ||
      state.historyOffset + state.history.length !== state.spinsPlayed) return false;
  try {
    let points = state.archivedPoints;
    for (let i = 0; i < state.history.length; i++) {
      const entry = state.history[i];
      if (entry?.id !== spinIdFor(state, state.historyOffset + i + 1)) return false;
      const outcome = evaluateJackpotReels(entry.reels);
      if (entry.basePoints !== outcome.points || !allowedBonusPoints(outcome, entry.bonusPoints) ||
          entry.points !== outcome.points + entry.bonusPoints) return false;
      points += entry.points;
    }
    if (points !== state.points) return false;
    if (state.phase === 'idle') {
      return state.spinsPlayed === 0 && state.spin === null && state.bonus === null;
    }
    const settled = state.phase === 'settled';
    if ((settled && state.spinsPlayed === 0) || (!settled && state.spinsPlayed === MAX_SPINS) ||
        state.spin?.id !== spinIdFor(state, state.spinsPlayed + Number(!settled))) return false;
    const outcome = evaluateJackpotReels(state.spin.reels);
    if (state.spin.points !== outcome.points || state.spin.kind !== outcome.kind ||
        state.spin.qualifiesBonus !== outcome.qualifiesBonus) return false;
    if (state.phase === 'bonus') return outcome.qualifiesBonus && validBonus(state.bonus, state.spin.id);
    if (settled) {
      const entry = state.history.at(-1);
      if (entry.reels.join(',') !== state.spin.reels.join(',')) return false;
      if (outcome.qualifiesBonus) return validBonus(state.bonus, state.spin.id) &&
        state.bonus.attempts === BONUS_MAX_DELIVERIES && state.bonus.totalPins * BONUS_POINTS_PER_PIN === entry.bonusPoints;
    }
    return state.bonus === null;
  } catch {
    return false;
  }
}

export function loadJackpotState(storage) {
  try {
    const value = (storage ?? globalThis.localStorage)?.getItem?.(JACKPOT_STORAGE_KEY);
    const restored = typeof value === 'string' && value.length <= 24_000 ? JSON.parse(value) : null;
    if (isValidJackpotState(restored)) return restored;
  } catch {
    // An unavailable or invalid local save never blocks a free session.
  }
  return createJackpotState();
}

export function saveJackpotState(storage, state) {
  if (!isValidJackpotState(state)) return false;
  try {
    const local = storage ?? globalThis.localStorage;
    if (typeof local?.setItem !== 'function') return false;
    local.setItem(JACKPOT_STORAGE_KEY, JSON.stringify(state));
    return true;
  } catch {
    return false;
  }
}

export function resetJackpotState(storage) {
  const clean = createJackpotState();
  saveJackpotState(storage, clean);
  return clean;
}
