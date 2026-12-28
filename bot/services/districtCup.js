import { randomInt, randomUUID } from 'node:crypto';
import { canBeat, DEFAULT_CONFIG, detectCombo } from '../../lib/murlan.js';
import { NineBall } from '../../lib/nineBall.js';

export const DISTRICTS = ['Pazari i Ri', 'Bllok'];
export const DISCIPLINES = ['domino-royal', 'murlanroyale', 'poolroyale'];
const tirana = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Europe/Tirane', year: 'numeric', month: '2-digit', day: '2-digit'
});

// Use calendar dates in Tirana, including the weekends when clocks change.
// During the week the board shows the most recently completed Cup.
export function cupCalendar(now = new Date()) {
  const [day, month, year] = tirana.format(now).split('/').map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  const elapsed = (date.getUTCDay() + 1) % 7;
  const saturday = offset => new Date(date.getTime() + (offset * 7 - elapsed) * 86400000)
    .toISOString().slice(0, 10);
  const week = saturday(0);
  return { open: elapsed < 2, week, previous: saturday(-1), next: saturday(1), season: week.slice(0, 4) };
}

function shuffled(values) {
  for (let i = values.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [values[i], values[j]] = [values[j], values[i]];
  }
  return values;
}

// Every puzzle and every possible action originates here. Full game clients
// and saved match reports have no write path into the Cup.
export function dealBoard() {
  const [left, right, a, b, c] = shuffled([0, 1, 2, 3, 4, 5, 6]);
  const ranks = DEFAULT_CONFIG.RANK_ORDER.slice(0, 13);
  const i = randomInt(1, ranks.length - 1);
  const high = ranks[randomInt(i + 1, ranks.length)];
  const low = ranks[randomInt(i)];
  const first = randomInt(1, 8);
  return {
    ticket: randomUUID(),
    puzzles: [
      { ends: [left, right], options: shuffled([[left, a], [b, c], [b, b]]) },
      { rank: ranks[i], options: shuffled([[high, high], [low, low], [low, high]]) },
      { balls: [first, 8, 9], options: shuffled([[first, false], [first, true], [8, false]]) }
    ]
  };
}

function cards(ranks) {
  return ranks.map((rank, index) => ({ rank, suit: index ? '♦' : '♣' }));
}

export function isCorrect(game, puzzle, choice) {
  if (!Number.isInteger(choice) || choice < 0 || choice >= puzzle.options.length) return false;
  const [a, b] = puzzle.options[choice];
  if (game === 'domino-royal') {
    // Same open-end test as validSidesFor in the browser's Domino Royal.
    return puzzle.ends.includes(a) || puzzle.ends.includes(b);
  }
  if (game === 'murlanroyale') {
    const pair = detectCombo(cards([puzzle.rank, puzzle.rank]));
    const candidate = detectCombo(cards([a, b]));
    return Boolean(candidate && canBeat(candidate, pair));
  }
  if (game === 'poolroyale') {
    // A choice between three known shot outcomes. The client cannot supply
    // its own collisions, pocket notifications or winner.
    const rules = new NineBall();
    rules.state.breakInProgress = false;
    rules.state.ballsOnTable = new Set(puzzle.balls);
    return rules.shotTaken({ contactOrder: [a], potted: b ? [9, 0] : [9] }).winner === 'A';
  }
  return false;
}

function describe(game, puzzle) {
  if (game === 'domino-royal') return {
    prompt: `The open ends are ${puzzle.ends.join(' and ')}. Which tile can you play?`,
    options: puzzle.options.map(tile => tile.join(' | '))
  };
  if (game === 'murlanroyale') return {
    prompt: `Which play beats a pair of ${puzzle.rank}s?`,
    options: puzzle.options.map(([a, b]) => `${a}♣  ${b}♦`)
  };
  return {
    prompt: `Balls ${puzzle.balls.join(', ')} remain in nine-ball. Each shot sinks the 9. Which wins?`,
    options: puzzle.options.map(([first, scratch]) =>
      `Hit ${first} first · ${scratch ? 'cue ball sinks' : 'cue ball stays'}`)
  };
}

export function publicBoard(board) {
  if (!board) return null;
  return {
    ticket: board.ticket,
    games: DISCIPLINES.map((game, index) => {
      const puzzle = board.puzzles[index], choice = board.choices[index];
      const result = { game, ...describe(game, puzzle), choice };
      if (choice !== null) {
        result.correct = puzzle.options.findIndex((_, i) => isCorrect(game, puzzle, i));
      }
      return result;
    })
  };
}
