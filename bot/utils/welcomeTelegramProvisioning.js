import { DEADLINE } from './welcomeBonusSettlement.js';
import { recordWelcomeTelegramSignup } from './welcomeTelegramSignup.js';

export function welcomeTelegramProofStart({ env = process.env, memory = false, fresh = false, telegramId, googleId, now = Date.now() }) {
  if (env.WELCOME_TELEGRAM_SIGNUP_PROOF_ENABLED !== 'true' || memory || !fresh || googleId != null ||
      !Number.isSafeInteger(telegramId) || telegramId < 1 || !env.BOT_TOKEN) return null;
  const raw = env.WELCOME_BONUS_STARTS_AT;
  if (typeof raw !== 'string' || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/.test(raw)) return null;
  const startsAt = Date.parse(raw);
  return Number.isSafeInteger(startsAt) && startsAt <= now && now < DEADLINE &&
    new Date(startsAt).toISOString().replace('.000Z', 'Z') === raw ? startsAt : null;
}

/**
 * The transaction owns the first User insert. A returned Mongoose document
 * has its session detached after commit, before existing route serialization.
 * Never pass an already-persisted, prelinked, or existing account document.
 */
export async function createFreshWelcomeTelegramAccount({
  db, connection, makeUser, initData, botToken, startsAt, clock = Date.now,
  record = recordWelcomeTelegramSignup
}) {
  if (!db || typeof connection?.transaction !== 'function') {
    throw new Error('welcome_signup_transaction_unavailable');
  }
  const user = await connection.transaction(async session => {
    // withTransaction may replay this callback; make a fresh Mongoose document.
    const candidate = makeUser();
    if (!candidate?.isNew) throw new Error('welcome_signup_not_new');
    await candidate.save({ session });
    const outcome = await record({ db, session, account: candidate, initData, botToken, startsAt, now: clock() });
    if (outcome !== 'recorded' && outcome !== 'outside_window') {
      throw new Error('welcome_signup_proof_not_recorded');
    }
    return candidate;
  });
  user.$session(null);
  return user;
}
