import User from '../models/User.js';
import { incrementReferralBonus } from './userUtils.js';

export const WELCOME_REWARD_TPG = 5000;

// Reject local time, date-only values and calendar dates normalized by Date.parse.
function utcDate(value) {
  if (typeof value !== 'string' ||
      !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{3})?Z$/.test(value)) return null;
  const date = new Date(value);
  return Number.isFinite(date.getTime()) &&
    date.toISOString() === value.replace(/(\d{2}:\d{2}:\d{2})Z$/, '$1.000Z') ? date : null;
}

export function welcomeWindow(now = new Date(), env = process.env) {
  const startsAt = utcDate(env.TPG_WELCOME_AIRDROP_START_AT);
  const endsAt = utcDate(env.TPG_WELCOME_AIRDROP_END_AT);
  if (env.TPG_WELCOME_AIRDROP_ENABLED !== 'true' || !startsAt || !endsAt || startsAt >= endsAt) {
    return { status: 'closed', startsAt: null, endsAt: null };
  }
  const status = now < startsAt ? 'scheduled' : now < endsAt ? 'open' : 'ended';
  return { status, startsAt, endsAt };
}

export function joinedInWindow(user, campaign) {
  return Boolean(campaign.startsAt && user.createdAt instanceof Date &&
    user.createdAt >= campaign.startsAt && user.createdAt < campaign.endsAt);
}

// The normal referral code can be a private Google subject or Telegram ID.
// A campaign link uses a separate opaque token and expires with the window.
export function findInviter(code, campaign) {
  if (/^w_[A-Za-z0-9_-]{24}$/.test(code)) {
    if (campaign.status !== 'open') return null;
    return User.findOne({
      welcomeInviteCode: code, isBanned: { $ne: true },
      createdAt: { $gte: campaign.startsAt, $lt: campaign.endsAt },
      welcomeSignupAt: { $gte: campaign.startsAt, $lt: campaign.endsAt }
    });
  }
  return User.findOne({ referralCode: code });
}

// Called from the Telegram bot and the referral API. Only an authenticated
// joining account can establish a welcome invite. A legacy referredBy alone
// is never proof of a qualifying signup.
export async function recordReferral(user, inviter, campaign) {
  if (user.referredBy || user.isBanned || inviter.isBanned || user.referralCode === inviter.referralCode ||
      user._id.equals(inviter._id)) return false;
  const filter = { _id: user._id, referredBy: null, isBanned: { $ne: true } };
  const changes = { referredBy: inviter.referralCode };
  if (campaign.status === 'open' && joinedInWindow(user, campaign)) {
    if (inviter.createdAt > user.createdAt) return false;
    filter.welcomeSignupAt = null;
    changes.welcomeInviterId = inviter._id;
  }
  const result = await User.updateOne(filter, { $set: changes });
  if (!result.modifiedCount) return false;
  await incrementReferralBonus(inviter.referralCode);
  return true;
}
