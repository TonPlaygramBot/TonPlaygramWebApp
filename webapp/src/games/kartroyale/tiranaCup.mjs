import { TIRANA_CUP_TRACKS } from './tiranaCupTracks.mjs';

// Local exhibition. Store only the actual classifications and recompute every
// standing from them. A stale room result must never advance a Cup round.
export const CUP_KEY = 'racingRoyal.tiranaCup.v1';
export const CUP_POINTS = [10, 7, 5, 3, 2, 1];
export const CUP_GRID = ['you', 'ai-1', 'ai-2', 'ai-3', 'ai-4', 'ai-5'];
export const CUP_NAMES = ['You', 'Nova', 'Rift', 'Jett', 'Onyx', 'Flux'];
export const CUP_STAGES = TIRANA_CUP_TRACKS.map((track, index) => ({
  ...track,
  theme: ['Day', 'Rain', 'Night'][index],
  goal: [
    'Link clean corners to refill boost.',
    'Pass cleanly for boost. No pickups.',
    'Use pickups and protect your lead.'
  ][index]
}));

function validRound(round, index) {
  return round?.trackId === CUP_STAGES[index]?.id && Array.isArray(round.order)
    && round.order.length <= CUP_GRID.length && new Set(round.order).size === round.order.length
    && round.order.every(id => CUP_GRID.includes(id));
}
export function readCup() {
  try {
    const rounds = JSON.parse(localStorage.getItem(CUP_KEY) || '[]');
    if (Array.isArray(rounds) && rounds.length <= CUP_STAGES.length && rounds.every(validRound)) return rounds;
  } catch {}
  return [];
}
export function saveCup(rounds) {
  try {
    localStorage.setItem(CUP_KEY, JSON.stringify(rounds));
    return true;
  } catch { return false; }
}

export function classifyCup(rounds, result) {
  const stage = CUP_STAGES[rounds.length];
  if (!stage || result?.trackId !== stage.id || result.online || result.playerId !== 'you'
    || !Array.isArray(result.racers) || result.racers.length !== CUP_GRID.length
    || !CUP_GRID.every(id => result.racers.some(r => r?.id === id))) return null;
  // The local clock stops at the player's finish. Remaining active rivals are
  // classified by verified race progress. Retirements and timeouts score zero.
  const flag = result.racers.some(r => r.id === 'you' && r.finished && !r.retired);
  const order = result.racers.filter(r => !r.retired && !r.disconnected && (flag || r.finished)).map(r => r.id);
  return [...rounds, { trackId: stage.id, order }];
}

export function cupStandings(rounds) {
  const rows = CUP_GRID.map((id, index) => {
    const ranks = rounds.map(r => {
      const i = r.order.indexOf(id);
      return i < 0 ? CUP_GRID.length + 1 : i + 1;
    });
    const points = ranks.map(rank => CUP_POINTS[rank - 1] ?? 0);
    return { id, name: CUP_NAMES[index], ranks, points, total: points.reduce((a, b) => a + b, 0) };
  });
  return rows.sort((a, b) => {
    if (a.total !== b.total) return b.total - a.total;
    for (let i = rounds.length - 1; i >= 0; i--) {
      if (a.ranks[i] !== b.ranks[i]) return a.ranks[i] - b.ranks[i];
    }
    return 0;
  });
}

// Catch up from the front if you're behind. The leader races through traffic.
export function cupGrid(rounds) {
  return rounds.length ? cupStandings(rounds).map(row => row.id).reverse() : CUP_GRID.slice();
}
