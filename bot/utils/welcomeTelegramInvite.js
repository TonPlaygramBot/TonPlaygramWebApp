import { createHmac } from 'node:crypto';
import { WELCOME_BONUS_ID, DEADLINE, completeWelcomeAccount } from './welcomeBonusSettlement.js';

const COLLECTION = 'welcome_bonus_telegram_invites';
const CODE = /^w1_[A-Za-z0-9_-]{32}$/;
const ISO_SECONDS = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/;
const ACCOUNT_FIELDS = { _id:1, accountId:1, walletAddress:1, telegramId:1, googleId:1, createdAt:1, isSystem:1, isBanned:1 };
const idFor = code => `${WELCOME_BONUS_ID}:${code}`;

export function inviteIssuanceKey(env = process.env, now = Date.now()) {
  if (env.WELCOME_TELEGRAM_INVITES_ENABLED !== 'true' || env.WELCOME_TELEGRAM_SIGNUP_PROOF_ENABLED !== 'true' ||
      !env.BOT_TOKEN || !ISO_SECONDS.test(env.WELCOME_BONUS_STARTS_AT ?? '')) return null;
  const startsAt = Date.parse(env.WELCOME_BONUS_STARTS_AT);
  if (!Number.isSafeInteger(startsAt) || startsAt > now || now >= DEADLINE ||
      new Date(startsAt).toISOString().replace('.000Z', 'Z') !== env.WELCOME_BONUS_STARTS_AT) return null;
  const raw = env.WELCOME_TELEGRAM_INVITE_KEY;
  if (typeof raw !== 'string' || !/^[A-Za-z0-9_-]{43}$/.test(raw)) return null;
  const key = Buffer.from(raw, 'base64url');
  return key.length === 32 && key.toString('base64url') === raw ? key : null;
}

export async function issueWelcomeTelegramInvite({ db, issuerId, accountId, key, now = Date.now() }) {
  if (!issuerId || !accountId || !Buffer.isBuffer(key) || key.length !== 32 || now >= DEADLINE) return null;
  const issuer = await db.collection('users').findOne({ _id:issuerId, accountId }, { projection:ACCOUNT_FIELDS });
  if (!completeWelcomeAccount(issuer) || issuer.createdAt.getTime() > now) return null;
  const code = 'w1_' + createHmac('sha256', key)
    .update(`${WELCOME_BONUS_ID}:telegram-invite:${String(issuer._id)}`)
    .digest().subarray(0,24).toString('base64url');
  await db.collection(COLLECTION).updateOne(
    { _id:idFor(code), inviterId:issuer._id },
    { $setOnInsert:{ inviterId:issuer._id, createdAt:new Date(now), expiresAt:new Date(DEADLINE) } },
    { upsert:true }
  );
  return `https://t.me/TonPlaygramBot?startapp=welcome_${code}`;
}

export async function resolveWelcomeTelegramInviter({ db, session, code, now }) {
  if (typeof code !== 'string' || !CODE.test(code)) return null;
  const invite = await db.collection(COLLECTION).findOne(
    { _id:idFor(code), expiresAt:{ $gt:new Date(now) }, createdAt:{ $lte:new Date(now) } },
    { session, projection:{ inviterId:1 } }
  );
  if (!invite?.inviterId) return null;
  return db.collection('users').findOne({ _id:invite.inviterId }, { session, projection:ACCOUNT_FIELDS });
}
