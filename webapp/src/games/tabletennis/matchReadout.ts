import type { MatchState, Seat } from './engine';

type Snapshot = Pick<MatchState, 'config' | 'phase' | 'score'>;

export function pointContext(state: Snapshot, seat: Seat) {
  const { score, config, phase } = state;
  const [a,b] = score.points;
  const decided = score.games.some(games => games >= config.gamesToWin);
  // Retirement and disconnection can end a match during an unfinished game.
  const game = score.history.length + (decided ? 0 : 1);
  if (phase === 'over') return { game, call: '', serve: '' };

  const extended = a >= 10 && b >= 10;
  const serve = score.expedite ? 'EXPEDITE · 1 SERVE'
    : extended ? 'ONE SERVE EACH' : `SERVE ${(a+b)%2+1} OF 2`;
  if (extended && a === b) return { game, call: 'DEUCE', serve };

  // A game is won at 11 with a margin of two, including after deuce.
  const leader = a > b ? 0 : 1;
  if (a !== b && score.points[leader] >= 10) {
    const who = leader === seat ? 'YOUR' : 'OPPONENT';
    const point = score.games[leader] + 1 === config.gamesToWin ? 'MATCH' : 'GAME';
    return { game, call: `${who} ${point} POINT`, serve };
  }
  return { game, call: '', serve };
}

export function matchTotals({ score,config }: Snapshot) {
  // The engine retains the deciding game's points after appending it to
  // history. Only an early exit can leave a separate partial score to show.
  const partial = !score.games.some(games => games >= config.gamesToWin) &&
    score.points.some(value => value > 0);
  const games = partial ? [...score.history, score.points] : score.history;
  const totals = games.reduce(([a,b], p) => [a+p[0], b+p[1]], [0,0]);
  return { games, totals, partial };
}
