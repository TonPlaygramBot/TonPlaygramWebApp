import { createHash } from 'node:crypto';
import { Router } from 'express';
import User from '../models/User.js';
import { resolveSocialUser } from '../middleware/socialAuth.js';
import { sendIdentityError } from '../middleware/accountIdentity.js';
import { findMemoryUser, saveMemoryUser, shouldUseMemoryUserStore } from '../utils/memoryUserStore.js';

const ATTEMPTS = 5;
const WINDOW_MS = 6 * 60 * 60 * 1000;
const COMPLETION_TPG = 70;
const fields = 'accountId telegramId googleId isBanned rangeChallenge';
const router = Router();

function readUser(selector) {
  return shouldUseMemoryUserStore()
    ? findMemoryUser(selector)
    : User.findOne(selector).select(fields).lean();
}

// Viewing Earn is free. The first accepted attempt starts the rolling window.
// Bind an unopened round to the account and previous expiry so a delayed
// request from yesterday cannot start today's round.
export function challengeStatus(user, now) {
  const previous = user.rangeChallenge;
  const active = previous?.resetsAt > now;
  const roundId = active ? previous.roundId : createHash('sha256')
    .update(JSON.stringify(['range', user.accountId, previous?.resetsAt || 0]))
    .digest('hex');
  return {
    roundId, now, resetsAt: active ? previous.resetsAt : null,
    used: active ? previous.used : 0, limit: ATTEMPTS, reward: COMPLETION_TPG
  };
}

// The counter, completion flag (used === limit), credit and ledger entry
// must all succeed in one document write, including across server processes.
async function advance(user, next) {
  const transaction = next.used === ATTEMPTS ? {
    transactionId: 'range-' + next.roundId,
    amount: COMPLETION_TPG, type: 'task', token: 'TPG', status: 'delivered',
    date: new Date(next.now), game: 'shootingrange', detail: 'Shooting Range · five free shots'
  } : null;
  const rangeChallenge = { roundId: next.roundId, used: next.used, resetsAt: next.resetsAt };
  const previous = user.rangeChallenge;

  if (shouldUseMemoryUserStore()) {
    const current = findMemoryUser({ accountId: user.accountId });
    if (!current || current.isBanned || current.rangeChallenge !== previous) return null;
    return saveMemoryUser({
      ...current, rangeChallenge,
      ...(transaction && {
        balance: current.balance + transaction.amount,
        transactions: [...current.transactions, transaction]
      })
    });
  }

  return User.findOneAndUpdate({
    _id: user._id, accountId: user.accountId, isBanned: { $ne: true },
    ...(previous
      ? { 'rangeChallenge.roundId': previous.roundId, 'rangeChallenge.used': previous.used }
      : { rangeChallenge: null })
  }, {
    $set: { rangeChallenge },
    ...(transaction && { $inc: { balance: transaction.amount }, $push: { transactions: transaction } })
  }, { new: true, projection: fields }).lean();
}

router.use(async (req, res, next) => {
  res.set('Cache-Control', 'no-store');
  try {
    const { user } = await resolveSocialUser({
      initData: req.get('x-telegram-init-data'),
      googleIdToken: req.get('x-google-id-token')
    }, { findUser: readUser });
    res.locals.player = user;
    next();
  } catch (error) {
    if (error.code === 'reauthentication_required') return sendIdentityError(res, error);
    res.status(503).json({ error: 'Range progress is temporarily unavailable.' });
  }
});

router.post('/status', (_req, res) => {
  res.json(challengeStatus(res.locals.player, Date.now()));
});

router.post('/attempt', async (req, res) => {
  const { roundId, attempt } = req.body || {};
  const user = res.locals.player;
  const status = challengeStatus(user, Date.now());
  if (!Number.isInteger(attempt) || attempt < 1 || attempt > ATTEMPTS) {
    return res.status(400).json({ error: 'invalid_attempt' });
  }
  if (roundId !== status.roundId || attempt > status.used + 1 || attempt < status.used) {
    return res.status(409).json({ error: 'range_changed' });
  }
  // A lost response may cause the same request to arrive more than once.
  if (attempt === status.used) return res.json(status);
  try {
    const saved = await advance(user, {
      ...status, used: attempt, resetsAt: status.resetsAt ?? status.now + WINDOW_MS
    });
    if (saved) return res.json(challengeStatus(saved, status.now));
    const latest = await readUser({ accountId: user.accountId });
    if (latest && !latest.isBanned) {
      const current = challengeStatus(latest, Date.now());
      if (current.roundId === roundId && current.used === attempt) return res.json(current);
    }
    res.status(409).json({ error: 'range_changed' });
  } catch {
    res.status(503).json({ error: 'Could not save this shot. Please retry.' });
  }
});

export default router;
