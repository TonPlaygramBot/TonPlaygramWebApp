// Derived from a player's settled shots, never from replay frames or simulated AI previews.
export const emptyVisit = Object.freeze({
  shots: 0, pots: 0, scoringShots: 0, run: 0, clean: 0, best: 0, scratches: 0, fouls: 0
});

export function recordVisit(prev, { local, pots, scratch, foul, contact }) {
  if (!local) return { ...prev, run: 0, clean: 0 };
  const legal = Boolean(contact && !scratch && !foul);
  const scored = legal ? pots : 0;
  const run = scored ? prev.run + scored : 0;
  return {
    shots: prev.shots + 1,
    pots: prev.pots + scored,
    scoringShots: prev.scoringShots + Number(scored > 0),
    clean: legal ? prev.clean + 1 : 0,
    run,
    best: Math.max(prev.best, run),
    scratches: prev.scratches + Number(Boolean(scratch)),
    fouls: prev.fouls + Number(Boolean(foul || scratch))
  };
}

export function visitAdvice(stats) {
  if (!stats.shots) return 'Start with centre ball and a smooth follow-through.';
  if (stats.scratches) return 'Use less pace and check the cue ball’s exit line.';
  if (stats.fouls) return 'Check the ball on before choosing the pocket.';
  if (!stats.scoringShots) return 'Line up a straight pot at medium speed.';
  if (stats.best < 3) return 'Plan where the cue ball needs to stop for the next pot.';
  return 'Keep the angle for your next two shots.';
}

const key = (game, mode) => 'cue.visit.v1.' + game + '.' + mode;

export function saveVisit(game, mode, stats) {
  try { window.sessionStorage.setItem(key(game, mode), JSON.stringify(stats)); } catch {}
}

export function readVisit(game, mode) {
  try {
    const stats = JSON.parse(window.sessionStorage.getItem(key(game, mode)));
    if (stats?.shots && Object.keys(emptyVisit).every(k => Number.isSafeInteger(stats[k]) && stats[k] >= 0)) return stats;
  } catch {}
  return null;
}
