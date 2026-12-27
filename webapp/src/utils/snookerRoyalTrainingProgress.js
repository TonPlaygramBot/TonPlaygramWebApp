const TRAINING_PROGRESS_KEY = 'snookerRoyalTrainingProgress';

// Ten sets of progressively longer single-visit and cumulative drills.
// The existing 1–50 save format and level order remain intact.
export const TRAINING_LEVELS = Array.from({ length: 50 }, (_, i) => {
  const tier = Math.floor(i / 5);
  const [title, metric, target, label] = [
    ['Pot control', 'pots', 1 + tier, 'legal pots'],
    ['Steady cue', 'clean', 2 + tier, 'consecutive legal contacts'],
    ['Build a break', 'run', 3 + Math.floor(tier / 2), 'balls in one visit'],
    ['Pot consistency', 'scoringShots', 3 + tier, 'scoring shots'],
    ['Break challenge', 'run', 4 + Math.floor(tier / 2), 'balls in one visit']
  ][i % 5];
  return {
    level: i + 1, title, metric, target,
    objective: target === 1 ? 'Pot one ball without a foul.' : 'Make ' + target + ' ' + label + '.',
    reward: i === 49 ? 'Training circuit complete' : 'Unlock level ' + (i + 2)
  };
});

export function describeTrainingLevel(level) {
  return TRAINING_LEVELS[Math.min(50, Math.max(1, Math.floor(Number(level) || 1))) - 1];
}

export function advanceDrill(progress, level, visit) {
  const task = describeTrainingLevel(level);
  if (visit[task.metric] < task.target || !Number.isFinite(visit[task.metric])) return null;
  const completed = [...new Set([...progress.completed, task.level])].sort((a,b) => a-b);
  return { completed, lastLevel: getNextIncompleteLevel(completed) ?? 50 };
}

export function loadTrainingProgress() {
  if (typeof window === 'undefined') return { completed: [], lastLevel: 1 };
  try {
    const stored = window.localStorage.getItem(TRAINING_PROGRESS_KEY);
    if (!stored) return { completed: [], lastLevel: 1 };
    const parsed = JSON.parse(stored);
    const completed = Array.isArray(parsed?.completed)
      ? parsed.completed
          .map((lvl) => Number(lvl))
          .filter((lvl) => Number.isInteger(lvl) && lvl > 0 && lvl <= 50)
          .sort((a, b) => a - b)
      : [];
    const lastLevel = Number.isFinite(parsed?.lastLevel) ? Number(parsed.lastLevel) : 1;
    return { completed: [...new Set(completed)], lastLevel };
  } catch (err) {
    console.warn('Failed to load Snooker Royal training progress', err);
    return { completed: [], lastLevel: 1 };
  }
}

export function persistTrainingProgress(progress) {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(TRAINING_PROGRESS_KEY, JSON.stringify(progress));
  } catch (err) {
    console.warn('Failed to persist Snooker Royal training progress', err);
  }
}

export function getNextIncompleteLevel(completedLevels) {
  const completedSet = new Set((completedLevels || []).map((lvl) => Number(lvl)));
  for (let level = 1; level <= 50; level++) {
    if (!completedSet.has(level)) return level;
  }
  return null;
}

export function resolvePlayableTrainingLevel(requestedLevel, progress) {
  const completed = progress?.completed || [];
  const nextIncomplete = getNextIncompleteLevel(completed);
  const lastLevel = Number.isFinite(progress?.lastLevel) ? progress.lastLevel : 1;
  const desired = Number.isFinite(requestedLevel) && requestedLevel > 0 ? requestedLevel : nextIncomplete || lastLevel || 1;

  // Let players replay any unlocked task while still preventing them from skipping ahead
  // of the current progression. This fixes the flow where selecting a specific task
  // from the lobby could redirect back to the first incomplete level and render a
  // blank screen before the redirect finishes.
  if (nextIncomplete !== null) {
    const cappedDesired = Math.max(1, Math.min(50, Math.floor(desired)));
    if (cappedDesired <= nextIncomplete) {
      return cappedDesired;
    }
    return Math.max(1, Math.min(50, nextIncomplete));
  }

  return Math.max(1, Math.min(desired, lastLevel || 50));
}
