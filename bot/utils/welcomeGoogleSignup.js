import { createHash, randomBytes } from 'node:crypto';
import { completeWelcomeAccount, DEADLINE, verifiedWelcomeSignupKey } from './welcomeBonusSettlement.js';

const TOKEN = /^[A-Za-z0-9_-]{43}$/;
const CODE = /^[A-Za-z0-9_-]{1,56}$/;
const TEN_MINUTES = 600_000;
const matches = (pattern,value) => typeof value === 'string' && pattern.test(value);
const hash = value => createHash('sha256').update(value).digest('hex');
const windowOpen = (start,now) => Number.isSafeInteger(start) && Number.isSafeInteger(now) && start <= now && now < DEADLINE;

/** Internal only. The browser session ID must come from a server-validated
 * first-party session cookie, never from a request body or URL parameter. */
export async function createWelcomeGoogleIntent({db,browserSessionId,referralCode,startsAt,now = Date.now()}) {
  if (!windowOpen(startsAt,now) || !matches(TOKEN,browserSessionId) || !matches(CODE,referralCode)) return null;
  const inviter = await db.collection('users').findOne({referralCode},
    {projection:{_id:1,accountId:1,walletAddress:1,telegramId:1,googleId:1,createdAt:1,isBanned:1,isSystem:1}});
  if (!completeWelcomeAccount(inviter) || inviter.createdAt.getTime() >= now) return null;
  const token = randomBytes(32).toString('base64url');
  await db.collection('welcome_bonus_google_intents').insertOne({
    _id:hash(token), browser:hash(browserSessionId), inviterId:inviter._id,
    expiresAt:new Date(Math.min(now + TEN_MINUTES, DEADLINE))
  });
  return token;
}

/** A verified Google credential and the winning first-provision write must have
 * already succeeded. Same transaction as the account write. Never called on
 * returning login. No credits or production route. */
export async function recordWelcomeGoogleSignup({db,session,account,verifiedGoogleId,browserSessionId,intentToken,startsAt,now = Date.now()}) {
  if (!session?.inTransaction()) throw new Error('welcome_signup_requires_provision_transaction');
  if (!windowOpen(startsAt,now)) return 'outside_window';
  if (!account?._id || !completeWelcomeAccount(account) || typeof verifiedGoogleId !== 'string' ||
      !verifiedGoogleId || account.googleId !== verifiedGoogleId || account.createdAt.getTime() > now) return 'not_verified';

  const proofs = db.collection('welcome_bonus_verified_signups');
  const _id = verifiedWelcomeSignupKey(account._id);
  if (await proofs.findOne({_id},{session,projection:{_id:1}})) return 'already_recorded';

  let inviterId = null;
  if (matches(TOKEN,browserSessionId) && matches(TOKEN,intentToken)) {
    const intent = await db.collection('welcome_bonus_google_intents').findOneAndDelete(
      {_id:hash(intentToken),browser:hash(browserSessionId),expiresAt:{$gt:new Date(now)}},
      {session,includeResultMetadata:false});
    if (intent?.inviterId != null && String(intent.inviterId) !== String(account._id)) {
      const inviter = await db.collection('users').findOne({_id:intent.inviterId},
        {session,projection:{_id:1,accountId:1,walletAddress:1,telegramId:1,googleId:1,createdAt:1,isBanned:1,isSystem:1}});
      if (completeWelcomeAccount(inviter) && inviter.createdAt.getTime() < now) inviterId = inviter._id;
    }
  }
  await proofs.insertOne({_id,completedAt:new Date(now),inviterId,provider:'google'},{session});
  return 'recorded';
}
