import { Router } from 'express';
import User from '../models/User.js';
import { sendIdentityError, verifyRequestedIdentity } from '../middleware/accountIdentity.js';
import { findInviter, joinedInWindow, recordReferral, welcomeWindow } from '../utils/welcomeAirdrop.js';
import bot from '../bot.js';
import { sendTPCNotification } from '../utils/notifications.js';

const REWARD = 5000;

const router = Router();

router.post('/code', async (req, res) => {
  const { telegramId } = req.body;
  if (!telegramId) return res.status(400).json({ error: 'telegramId required' });

  const user = await User.findOneAndUpdate(
    { telegramId },
    { $setOnInsert: { referralCode: telegramId.toString() } },
    { upsert: true, new: true, setDefaultsOnInsert: true }
  );

  const count = await User.countDocuments({ referredBy: user.referralCode });
  const storeRate =
    user.storeMiningRate && user.storeMiningExpiresAt &&
    user.storeMiningExpiresAt > new Date()
      ? user.storeMiningRate
      : 0;
  res.json({
    referralCode: user.referralCode,
    referralCount: count,
    bonusMiningRate: (user.bonusMiningRate || 0) + storeRate,
    storeMiningRate: storeRate,
    storeMiningExpiresAt: storeRate ? user.storeMiningExpiresAt : null,
  });
});

async function claimReferral(req, res) {
  const { telegramId, code } = req.body || {};
  if (!['string', 'number'].includes(typeof telegramId) ||
      !/^[1-9]\d*$/.test(String(telegramId)) || !Number.isSafeInteger(Number(telegramId)) ||
      typeof code !== 'string' || !code || code.length > 255) {
    return res.status(400).json({ error: 'telegramId and code required' });
  }

  try {
    await verifyRequestedIdentity(req, { telegramId: Number(telegramId) });
  } catch (error) {
    return sendIdentityError(res, error);
  }
  const campaign = welcomeWindow();
  if (process.env.TPG_WELCOME_AIRDROP_ENABLED === 'true' && campaign.status === 'closed') {
    return res.status(503).json({ error: 'temporarily_unavailable' });
  }
  const inviter = await findInviter(code, campaign);
  if (!inviter) return res.status(400).json({ error: 'invalid code' });

  const user = await User.findOneAndUpdate(
    { telegramId: Number(telegramId) },
    { $setOnInsert: { referralCode: String(telegramId) } },
    { upsert: true, new: true, setDefaultsOnInsert: true }
  );

  if (user.referredBy) {
    return res.json({ message: 'already claimed' });
  }
  if (user._id.equals(inviter._id)) {
    return res.json({ message: 'cannot claim own code' });
  }

  // Never auto-pay the same signup through the legacy referral path, even
  // after the campaign has closed or the operator has disabled it.
  const campaignJoin = joinedInWindow(user, campaign);
  const open = campaign.status === 'open';
  if (user.welcomeSignupAt || open !== campaignJoin) {
    return res.status(409).json({ error: 'not_eligible' });
  }
  if (!(await recordReferral(user, inviter, campaign))) {
    return res.status(409).json({ error: 'not_eligible' });
  }
  if (campaignJoin) {
    return res.json({ message: 'invite recorded', total: await User.countDocuments({ referredBy: inviter.referralCode }) });
  }

  const txDate = new Date();
  const userTx = {
    amount: REWARD,
    type: 'referral',
    token: 'TPG',
    status: 'delivered',
    date: txDate,
  };
  // Preserve the legacy rewards outside the welcome window. Increment
  // balances in place so a simultaneous wallet update cannot be lost.
  for (const recipient of [user, inviter]) {
    const transactionId = 'referral-' + user._id + '-' + recipient._id;
    await User.updateOne(
      { _id: recipient._id, 'transactions.transactionId': { $ne: transactionId } },
      { $inc: { balance: REWARD }, $push: { transactions: { ...userTx, transactionId } } }
    );
  }

  if (inviter.telegramId) {
    try {
      await sendTPCNotification(
        bot,
        inviter.telegramId,
        `\u{1FA99} You received ${REWARD} TPG for referring a friend`,
      );
    } catch (err) {
      console.error('Failed to send Telegram notification:', err.message);
    }
  }

  if (user.telegramId) {
    try {
      await sendTPCNotification(
        bot,
        user.telegramId,
        `\u{1FA99} You received ${REWARD} TPG for joining via referral`,
      );
    } catch (err) {
      console.error('Failed to send Telegram notification:', err.message);
    }
  }

  const count = await User.countDocuments({ referredBy: code });
  res.json({ message: 'claimed', total: count });
}

router.post('/claim', (req, res, next) => {
  claimReferral(req, res).catch(next);
});

router.get('/list/:code', async (req, res) => {
  const { code } = req.params;
  const users = await User.find(
    { referredBy: code },
    'telegramId nickname firstName lastName'
  ).lean();
  res.json(users);
});

export default router;
