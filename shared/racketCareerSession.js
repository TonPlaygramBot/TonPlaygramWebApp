// Account and preview careers use the same rules for unlocking and settling drills.
/**
 * @template {{completed: boolean, credits: number, upgrades: number[], bestRally: number}} Career
 * @param {{
 *   fresh: () => Career,
 *   currentIndex: (career: Career) => number,
 *   drill: (career: Career, index: number) => {goal: number, attempts: number},
 *   result: (career: Career, won: boolean, rally: number) => Career
 * }} rules
 */
export function createCareerSession(rules) {
  /** @param {Career} career @param {number} [requested] */
  function taskIndex(career, requested = rules.currentIndex(career)) {
    if (
      !Number.isInteger(requested) ||
      requested < 0 ||
      requested > rules.currentIndex(career)
    )
      throw Error('task_locked');
    return requested;
  }

  /** @param {Career} career @param {number} index @param {number} score @param {number} attemptsUsed @param {number} bestRally */
  function finish(career, index, score, attemptsUsed, bestRally) {
    if (!Number.isInteger(index)) throw Error('match_not_active');
    const drill = rules.drill(career, taskIndex(career, index));
    if (
      !Number.isInteger(attemptsUsed) ||
      attemptsUsed < 1 ||
      attemptsUsed > drill.attempts ||
      !Number.isInteger(score) ||
      score < 0 ||
      score > attemptsUsed ||
      score > drill.goal ||
      (score < drill.goal &&
        score + drill.attempts - attemptsUsed >= drill.goal) ||
      !Number.isSafeInteger(bestRally) ||
      bestRally < 0
    )
      throw Error('invalid_result');

    const rally = Math.min(bestRally, 1000);
    if (career.completed || index < rules.currentIndex(career))
      return { ...career, bestRally: Math.max(career.bestRally, rally) };
    return rules.result(career, score === drill.goal, rally);
  }

  /** @param {Career} career @param {number} stat */
  function upgrade(career, stat) {
    if (
      !Number.isInteger(stat) ||
      stat < 0 ||
      stat >= 3 ||
      career.credits < 2 ||
      career.upgrades[stat] >= 3
    )
      throw Error('training_unavailable');
    return {
      ...career,
      credits: career.credits - 2,
      upgrades: career.upgrades.map((value, i) => value + Number(i === stat))
    };
  }

  function preview() {
    let career = rules.fresh();
    let active = '';
    let index = 0;
    let sequence = 0;
    let last = '';
    const offline = async () => {
      throw Error('Open the full game to play online.');
    };
    return {
      online: false,
      career: async () => career,
      /** @param {number} [requested] */
      startCareer: async (requested) => {
        index = taskIndex(career, requested);
        active = 'preview-' + ++sequence;
        return { id: active, career, taskIndex: index };
      },
      /** @param {string} id @param {number} score @param {number} attemptsUsed @param {number} bestRally */
      finishCareer: async (id, score, attemptsUsed, bestRally) => {
        if (id && id === last) return career;
        if (!id || active !== id) throw Error('match_not_active');
        career = finish(career, index, score, attemptsUsed, bestRally);
        last = id;
        active = '';
        return career;
      },
      /** @param {number} stat */
      upgrade: async (stat) => (career = upgrade(career, stat)),
      createRoom: offline,
      joinRoom: offline,
      syncRoom: offline,
      leaveRoom: async () => {}
    };
  }

  return { taskIndex, finish, upgrade, preview };
}
