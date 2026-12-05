import { randomUUID } from 'node:crypto';
import { shouldUseMemoryUserStore } from '../utils/memoryUserStore.js';

export function createRacketCareerStore(
  Model,
  { freshCareer, normalizeCareer, careerSession }
) {
  const memory = new Map();
  return async function updateCareer(accountId, action, body = {}) {
    const inMemory = shouldUseMemoryUserStore();
    if (inMemory && !memory.has(accountId))
      memory.set(accountId, { accountId, career: freshCareer(), revision: 0 });
    if (!inMemory)
      await Model.updateOne(
        { accountId },
        { $setOnInsert: { career: freshCareer(), revision: 0 } },
        { upsert: true }
      );
    for (let attempt = 0; attempt < 4; attempt++) {
      const saved = inMemory
        ? memory.get(accountId)
        : await Model.findOne({ accountId }).lean();
      const career = normalizeCareer(saved.career);
      if (action === 'get') return career;

      const changes = {};
      let result;
      if (action === 'start') {
        changes.activeTask = careerSession.taskIndex(career, body.taskIndex);
        changes.active = randomUUID();
        result = { id: changes.active, taskIndex: changes.activeTask, career };
      } else if (action === 'finish') {
        if (body.id && body.id === saved.lastMatch) return career;
        if (!body.id || body.id !== saved.active)
          throw Error('match_not_active');
        changes.career = careerSession.finish(
          career,
          saved.activeTask,
          body.score,
          body.attemptsUsed,
          body.bestRally
        );
        changes.activeTask = null;
        changes.active = null;
        changes.lastMatch = body.id;
        result = changes.career;
      } else if (action === 'upgrade') {
        changes.career = careerSession.upgrade(career, body.stat);
        result = changes.career;
      } else throw Error('invalid_career_action');

      if (inMemory) {
        memory.set(accountId, {
          ...saved,
          ...changes,
          revision: saved.revision + 1
        });
        return result;
      }
      const updated = await Model.updateOne(
        { accountId, revision: saved.revision },
        { $set: changes, $inc: { revision: 1 } }
      );
      if (updated.modifiedCount) return result;
    }
    throw Error('save_changed_retry');
  };
}
