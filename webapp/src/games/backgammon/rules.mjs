// Points are indexed 0–23. Seat 0 moves down, seat 1 moves up.
const BAR = -1;
const OFF = 24;
const CHECKERS = 15;
const sign = (seat) => (seat === 0 ? 1 : -1);
const pointAt = (seat, distance) => (seat === 0 ? distance - 1 : 24 - distance);

export function createGame() {
  const points = Array(24).fill(0);
  for (const [distance, count] of [
    [24, 2],
    [13, 5],
    [8, 3],
    [6, 5]
  ]) {
    points[pointAt(0, distance)] = count;
    points[pointAt(1, distance)] = -count;
  }
  return {
    points,
    bar: [0, 0],
    off: [0, 0],
    turn: 0,
    phase: 'opening',
    dice: [],
    remaining: [],
    winner: null,
    multiplier: 1,
    lastMove: null,
    passed: null
  };
}

export function pipCount({ points, bar }, seat) {
  let total = bar[seat] * 25;
  for (let d = 1; d <= 24; d++) {
    const n = sign(seat) * points[pointAt(seat, d)];
    if (n > 0) total += d * n;
  }
  return total;
}

function farthest({ points, bar }, seat) {
  if (bar[seat]) return 25;
  for (let d = 24; d > 0; d--) {
    if (sign(seat) * points[pointAt(seat, d)] > 0) return d;
  }
  return 0;
}

// Enumerate individual steps before enforcing how many dice must be used.
function steps(state) {
  const { points, turn, remaining } = state;
  if (!remaining.length) return [];
  const moves = [];
  const rear = farthest(state, turn);
  const side = sign(turn);
  const dice = new Set(remaining);
  for (let d = rear; d > 0; d--) {
    const from = d === 25 ? BAR : pointAt(turn, d);
    if (from !== BAR && side * points[from] <= 0) continue;
    for (const die of dice) {
      if (die < d) {
        const to = pointAt(turn, d - die);
        if (side * points[to] >= -1) moves.push({ from, to, die });
      } else if (rear <= 6 && (die === d || d === rear)) {
        moves.push({ from, to: OFF, die });
      }
    }
    if (from === BAR) break; // Re-enter all checkers before moving any others.
  }
  return moves;
}

function applyStep(state, step) {
  const { turn } = state;
  const { from, to, die } = step;
  const side = sign(turn);
  const points = state.points.slice();
  const bar = state.bar.slice();
  const off = state.off.slice();
  const remaining = state.remaining.slice();
  remaining.splice(remaining.indexOf(die), 1);
  if (from === BAR) bar[turn]--;
  else points[from] -= side;
  if (to === OFF) {
    off[turn]++;
  } else {
    if (points[to] === -side) {
      bar[1 - turn]++;
      points[to] = 0;
    }
    points[to] += side;
  }
  return { ...state, points, bar, off, remaining, lastMove: step };
}

// At most four dice. Stop searching a branch once all can be played.
function usableCount(state) {
  let best = 0;
  for (const step of steps(state)) {
    best = Math.max(best, 1 + usableCount(applyStep(state, step)));
    if (best === state.remaining.length) break;
  }
  return best;
}

export function legalMoves(state) {
  if (state.phase !== 'move') return [];
  let best = 0;
  let moves = [];
  for (const step of steps(state)) {
    const count = 1 + usableCount(applyStep(state, step));
    if (count > best) {
      best = count;
      moves = [];
    }
    if (count === best) moves.push(step);
  }
  if (best !== 1) return moves;
  // If either die can be used but never both, the larger one is compulsory.
  const high = Math.max(...moves.map((step) => step.die));
  return moves.filter((step) => step.die === high);
}

function advance(state) {
  const { turn, off } = state;
  if (off[turn] === CHECKERS) {
    const loser = 1 - turn;
    // The loser's 19–24 points are inside the winner's home board.
    const multiplier = off[loser] ? 1 : farthest(state, loser) >= 19 ? 3 : 2;
    return { ...state, phase: 'won', winner: turn, multiplier, remaining: [] };
  }
  if (steps(state).length) return state;
  return {
    ...state,
    phase: 'roll',
    turn: 1 - turn,
    remaining: [],
    passed: state.lastMove ? null : turn
  };
}

export function roll(state, a, b) {
  const opening = state.phase === 'opening';
  if (!opening && state.phase !== 'roll') throw new Error('Cannot roll now');
  const dice = [a, b];
  if (dice.some((d) => !Number.isInteger(d) || d < 1 || d > 6)) {
    throw new RangeError('Dice must be integers from 1 to 6');
  }
  if (opening && a === b) throw new Error('Reroll opening ties');
  return advance({
    ...state,
    turn: opening ? (a > b ? 0 : 1) : state.turn,
    phase: 'move',
    dice,
    remaining: a === b ? Array(4).fill(a) : dice.slice(),
    lastMove: null,
    passed: null
  });
}

export function move(state, from, to, die) {
  const step = legalMoves(state).find((m) => m.from === from && m.to === to && m.die === die);
  if (!step) throw new Error('Illegal backgammon move');
  return advance(applyStep(state, step));
}

function evaluate(state) {
  const { turn, points, off, bar } = state;
  if (off[turn] === CHECKERS) return Infinity;
  const other = 1 - turn;
  const side = sign(turn);
  const rear = farthest(state, turn);
  const enemyRear = farthest(state, other);
  let score = pipCount(state, other) - pipCount(state, turn) + 4 * off[turn];
  if (rear + enemyRear <= 25) {
    // In a pure race, bring stragglers home and avoid piling up low points.
    for (let d = 1; d <= 6; d++) {
      score -= (Math.max(0, side * points[pointAt(turn, d)] - 2) * (7 - d)) / 5;
    }
    return score - rear * 0.35;
  }
  let run = 0;
  for (let d = 1; d <= 24; d++) {
    const count = side * points[pointAt(turn, d)];
    if (count >= 2) {
      // Reward adjacent blocks, especially in our home board after a hit.
      score += 2 + run * 1.5;
      run++;
      if (d <= 6) score += d * 0.7 + bar[other] * 2;
      score -= Math.max(0, count - 3);
    } else {
      run = 0;
      if (count !== 1 || d + enemyRear <= 25) continue;
      // A blot nearer home loses more pips when hit. Count direct shots.
      let shots = 0;
      for (let distance = Math.max(0, d - 6); distance < d; distance++) {
        if (distance === 0 ? bar[other] : side * points[pointAt(turn, distance)] < 0) {
          shots++;
        }
      }
      score -= 0.75 + (25 - d) * Math.min(0.8, 0.24 * shots);
    }
  }
  return score + 5 * bar[other] - 0.15 * rear;
}

export function chooseMove(state, difficulty = 'normal') {
  const moves = legalMoves(state);
  if (moves.length < 2) return moves[0] ?? null;
  if (difficulty === 'easy') return moves[Math.floor(Math.random() * moves.length)];

  // Normal evaluates one step. Hard plans the whole roll, keeping at most
  // 16 distinct positions at each depth to bound the work on doubles.
  const depth = difficulty === 'hard' ? state.remaining.length : 1;
  let candidates = [{ board: state, first: null }];
  for (let ply = 0; ply < depth; ply++) {
    const next = new Map();
    for (const { board, first } of candidates) {
      for (const step of first ? legalMoves(board) : moves) {
        const child = applyStep(board, step);
        const key = child.points.join(',') + '/' + child.remaining.join(',');
        if (!next.has(key)) {
          next.set(key, {
            board: child,
            first: first ?? step,
            score: evaluate(child)
          });
        }
      }
    }
    if (!next.size) break;
    candidates = [...next.values()].sort((a, b) => b.score - a.score).slice(0, 16);
  }
  return candidates[0].first;
}
