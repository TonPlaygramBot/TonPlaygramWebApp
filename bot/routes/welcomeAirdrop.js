import { randomBytes } from 'node:crypto';
import { Router } from 'express';
import User from '../models/User.js';
import { sendIdentityError, verifyRequestedIdentity } from '../middleware/accountIdentity.js';
import { verifiedSelfBalanceFilter, selfBalanceMatchesSelectedAccount } from '../utils/selfBalanceIdentity.js';
import { resolveAccountBalance } from '../utils/userUtils.js';
import { joinedInWindow, welcomeWindow, WELCOME_REWARD_TPG } from '../utils/welcomeAirdrop.js';

const receiptFields = { signup: 'welcomeSignupAt', referral: 'welcomeReferralAt' };
const statusFields = 'accountId isBanned createdAt referralCode referredBy +welcomeInviterId ' +
  '+welcomeInviteCode welcomeSignupAt welcomeReferralAt';
const claimFields = statusFields + ' balance transactions.amount';
const fail = (res, error, status = 409) => res.status(status).json({ error });

async function statement(users, campaign, now, user) {
  const data = {
    ...campaign, signupTPG: WELCOME_REWARD_TPG, referralTPG: WELCOME_REWARD_TPG,
    accountId: user?.accountId || null,
    referralCode: null,
    signup: user?.welcomeSignupAt ? 'claimed' : 'locked',
    referral: user?.welcomeReferralAt ? 'claimed' : 'locked'
  };
  if (!user || campaign.status !== 'open') return data;
  // Do not assume that a legacy referral transaction is unpaid. When it
  // predates verified campaign invites, fail closed instead of paying twice.
  const legacyReward = user.referredBy && !user.welcomeInviterId &&
    await users.exists({ _id: user._id, 'transactions.type': 'referral' });
  if (!joinedInWindow(user, campaign) || user.createdAt > now || legacyReward) {
    if (!user.welcomeSignupAt) data.signup = 'ineligible';
    if (!user.welcomeReferralAt) data.referral = 'ineligible';
  } else if (!user.welcomeSignupAt) {
    data.signup = 'ready';
  } else if (!user.welcomeReferralAt && user.referralCode) {
    data.referralCode = user.welcomeInviteCode || null;
    if (await users.exists({
      welcomeInviterId: user._id,
      _id: { $ne: user._id },
      referredBy: user.referralCode,
      isBanned: { $ne: true },
      createdAt: { $gte: user.createdAt, $lte: now },
      welcomeSignupAt: { $gte: campaign.startsAt, $lte: now }
    })) data.referral = 'ready';
  }
  return data;
}

export function welcomeAirdrop({
  users = User, verify = verifyRequestedIdentity, clock = () => new Date(), env = process.env
} = {}) {
  const router = Router();

  async function handle(req, res) {
    res.set('Cache-Control', 'private, no-store');
    const claim = req.method === 'POST';
    if (!claim && !req.get('x-telegram-init-data') && !req.get('x-google-id-token')) {
      const now = clock();
      return res.json(await statement(users, welcomeWindow(now, env), now));
    }

    let claims;
    try {
      claims = await verify(req);
    } catch (error) {
      return sendIdentityError(res, error);
    }
    const identity = verifiedSelfBalanceFilter(claims);
    if (!identity) return sendIdentityError(res);
    const reward = req.body?.reward;
    if (claim && (typeof reward !== 'string' || !Object.hasOwn(receiptFields, reward) ||
        Object.keys(req.body).some((key) => !['accountId', 'reward'].includes(key)))) {
      return fail(res, 'invalid_request', 400);
    }
    if (users.db.readyState !== 1) return fail(res, 'temporarily_unavailable', 503);
    // Home and Earn status reads don't need to load the wallet history.
    const user = await users.findOne(identity).select(claim ? claimFields : statusFields).lean();
    if (!user) return fail(res, 'account_not_found', 404);
    if (user.isBanned) return fail(res, 'forbidden', 403);
    if (!user.accountId || !selfBalanceMatchesSelectedAccount(user, req.get('x-tpc-account-id')) ||
        (claim && req.body.accountId !== user.accountId)) return fail(res, 'account_mismatch');

    const now = clock();
    const campaign = welcomeWindow(now, env);
    const status = await statement(users, campaign, now, user);
    if (!claim) return res.json(status);
    const result = (account, state, alreadyClaimed) => res.json({
      ...state, balanceTPG: resolveAccountBalance(account), alreadyClaimed
    });
    if (status[reward] === 'claimed') return result(user, status, true);
    if (campaign.status !== 'open') return fail(res, 'campaign_closed');
    if (status[reward] !== 'ready') return fail(res, 'not_eligible');

    const marker = receiptFields[reward];
    const transactionId = 'welcome-v1-' + reward + '-' + user._id;
    const owner = { ...identity, _id: user._id, accountId: user.accountId, isBanned: { $ne: true } };
    const balance = resolveAccountBalance(user) + WELCOME_REWARD_TPG;
    if (!Number.isFinite(balance) || Math.abs(balance) > Number.MAX_SAFE_INTEGER) {
      return fail(res, 'temporarily_unavailable', 503);
    }
    // The receipt, ledger entry and balance are one document write. Guard
    // the exact wallet snapshot used to reconcile any legacy ledger balance.
    const saved = await users.findOneAndUpdate({
      ...owner,
      [marker]: null,
      createdAt: user.createdAt,
      balance: user.balance ?? null,
      'transactions.transactionId': { $ne: transactionId },
      $expr: { $eq: [{ $size: { $ifNull: ['$transactions', []] } }, user.transactions.length] }
    }, {
      $set: {
        [marker]: now, balance,
        ...(reward === 'signup' ? { welcomeInviteCode: 'w_' + randomBytes(18).toString('base64url') } : {})
      },
      $push: { transactions: {
        transactionId, type: 'airdrop', category: 'welcome-' + reward,
        amount: WELCOME_REWARD_TPG, token: 'TPG', status: 'delivered', date: now
      } }
    }, { new: true }).select(claimFields).lean();

    // An identical request may have won the race. Re-read the durable
    // receipt without crediting again, even when retrying a lost response.
    const account = saved || await users.findOne(owner).select(claimFields).lean();
    if (!account?.[marker]) return fail(res, 'temporarily_unavailable', 503);
    return result(account, await statement(users, campaign, now, account), !saved);
  }

  const respond = (req, res) => handle(req, res)
    .catch(() => fail(res, 'temporarily_unavailable', 503));
  router.get('/', respond);
  router.post('/claim', respond);
  return router;
}
