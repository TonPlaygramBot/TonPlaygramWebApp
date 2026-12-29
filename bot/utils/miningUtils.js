export const MINING_SESSION_MS = 12 * 60 * 60 * 1000; // 12 hours
import User from '../models/User.js';

export function getMiningReward(activeMiners) {
  if (activeMiners < 5000) return 1000;
  if (activeMiners < 10000) return 750;
  if (activeMiners < 20000) return 500;
  return 250;
}

// Keep callers' existing hydrated user instance synchronized without turning
// a current database snapshot into dirty fields to be written back later.
function adopt(user, current) {
  if (current) user.init(current.toObject());
  return current;
}

export async function updateMiningRewards(user) {
  if (!user.isMining || !user.lastMineAt) return;
  const now = new Date();
  if (now - user.lastMineAt < MINING_SESSION_MS) return;
  const activeMiners = await User.countDocuments({ isMining: true });
  const set = { isMining: false, lastMineAt: null };
  let storeRate = 0;
  if (user.storeMiningRate && user.storeMiningExpiresAt) {
    if (user.storeMiningExpiresAt > now) storeRate = user.storeMiningRate;
    else Object.assign(set, { storeMiningRate: 0, storeMiningExpiresAt: null });
  }
  const reward = (1 + (user.bonusMiningRate || 0) + storeRate) * getMiningReward(activeMiners);
  // Claim the mining session exactly once. In particular never reset minedTPC:
  // that field represents independent pending task and paid-ad rewards.
  const updated = await User.findOneAndUpdate(
    { _id: user._id, isMining: true, lastMineAt: user.lastMineAt },
    {
      $set: set,
      $inc: { balance: reward },
      $push: { transactions: { amount: reward, type: 'mining', status: 'delivered', date: now } }
    }, { new: true }
  );
  adopt(user, updated || await User.findById(user._id));
}

export async function startMining(user) {
  const updated = await User.findOneAndUpdate(
    { _id: user._id, isMining: { $ne: true } },
    { $set: { isMining: true, lastMineAt: new Date() } }, { new: true }
  );
  adopt(user, updated || await User.findById(user._id));
}

export async function stopMining(user) {
  const session = user.lastMineAt;
  await updateMiningRewards(user);
  // Do not stop a different session that started concurrently.
  const updated = await User.findOneAndUpdate(
    { _id: user._id, isMining: true, lastMineAt: session },
    { $set: { isMining: false } }, { new: true }
  );
  adopt(user, updated || await User.findById(user._id));
}

export async function claimRewards(user) {
  await updateMiningRewards(user);
  // Read the pending value fresh and use a guarded atomic transfer. A paid
  // callback arriving between the read and update makes the guard retry.
  // A concurrent claim can never spend the same pending amount twice.
  for (let i = 0; i < 12; i++) {
    const current = await User.findById(user._id);
    if (!current) throw new Error('Account unavailable');
    const amount = Number(current.minedTPC || 0);
    if (!Number.isFinite(amount) || amount < 0) throw new Error('Invalid pending amount');
    if (amount === 0) {
      adopt(user, current);
      return 0;
    }
    const updated = await User.findOneAndUpdate(
      { _id: user._id, minedTPC: amount },
      {
        $inc: { minedTPC: -amount, balance: amount },
        $push: { transactions: { amount, type: 'claim', status: 'delivered', date: new Date() } }
      }, { new: true }
    );
    if (updated) {
      adopt(user, updated);
      return amount;
    }
  }
  throw new Error('Pending rewards changed; retry claim');
}
