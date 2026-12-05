import { verifyTelegramInitData } from '../middleware/auth.js';
import { completeWelcomeAccount, DEADLINE, verifiedWelcomeSignupKey } from './welcomeBonusSettlement.js';

const START_CODE = /^(?:welcome_)([A-Za-z0-9_\-]{1,56})$/;
const FRESHNESS_SECONDS = 3600;

export function verifyWelcomeTelegramSignup(initData, {botToken, now = Date.now()} = {}) {
  const data = verifyTelegramInitData(initData, botToken, {now, maxAgeSeconds:FRESHNESS_SECONDS});
  if (!data) return null;
  return { telegramId:JSON.parse(data.user).id, referralCode:START_CODE.exec(data.start_param || '')?.[1] ?? null };
}

/**
 * Call exclusively after the first account-provisioning write inside the same
 * transaction; determine first provisioning through that write, never a read
 * in an earlier request, an accountId default, or a body flag.
 * This helper does not mount a route, persist the account, or credit rewards.
 */
export async function recordWelcomeTelegramSignup({db,session,account,initData,botToken,startsAt,now = Date.now()}) {
  if (!session?.inTransaction()) throw new Error('welcome_signup_requires_provision_transaction');
  if (!Number.isSafeInteger(now) || !Number.isSafeInteger(startsAt) || now < startsAt || now >= DEADLINE) return 'outside_window';
  const signed = verifyWelcomeTelegramSignup(initData, {botToken,now});
  if (!signed || !account?._id || !completeWelcomeAccount(account) ||
      signed.telegramId !== account.telegramId || account.createdAt.getTime() > now) return 'not_verified';

  const inviter = signed.referralCode ? await db.collection('users').findOne({referralCode:signed.referralCode},
    {session,projection:{_id:1,accountId:1,walletAddress:1,telegramId:1,googleId:1,createdAt:1,isBanned:1,isSystem:1}}) : null;
  const inviterId = completeWelcomeAccount(inviter) && String(inviter._id) !== String(account._id) &&
    inviter.createdAt.getTime() < now ? inviter._id : null;
  const result = await db.collection('welcome_bonus_verified_signups').updateOne(
    {_id:verifiedWelcomeSignupKey(account._id)},
    {$setOnInsert:{completedAt:new Date(now),inviterId,provider:'telegram'}},
    {upsert:true,session});
  return result.upsertedCount === 1 ? 'recorded' : 'already_recorded';
}
