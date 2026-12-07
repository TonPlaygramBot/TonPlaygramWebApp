import { createHash } from 'node:crypto';

const slug = value => typeof value === 'string' && /^[a-z0-9][a-z0-9-]{0,63}$/.test(value);
const safePositive = value => Number.isSafeInteger(value) && value > 0;
const validDate = value => value instanceof Date && Number.isFinite(value.getTime());
const failure = (status, code) => Object.assign(new Error(code), {status, code});
const campaignAccountKey = (campaign, account) =>
  createHash('sha256').update(JSON.stringify([campaign, account])).digest('hex');

export function welcomeBonusSelector(claims) {
  const filter = {};
  if (claims?.telegramId != null) {
    if (!safePositive(claims.telegramId)) return null;
    filter.telegramId = claims.telegramId;
  }
  if (claims?.googleId != null) {
    if (typeof claims.googleId !== 'string' || !claims.googleId || claims.googleId.length > 255) return null;
    filter.googleId = claims.googleId;
  }
  return Object.keys(filter).length ? filter : null;
}

export function welcomeBonusCampaignId(env = process.env) {
  return env.WELCOME_BONUS_CLAIMS_ENABLED === 'true' && slug(env.WELCOME_BONUS_CAMPAIGN_ID)
    ? env.WELCOME_BONUS_CAMPAIGN_ID : null;
}

const options = {readConcern:{level:'snapshot'}, writeConcern:{w:'majority'}, readPreference:'primary'};
const readyCampaign = (campaign, now) => campaign?.state === 'open' &&
  campaign.termsApproved === true && safePositive(campaign.joinAmount) &&
  safePositive(campaign.inviteAmount) && safePositive(campaign.cap) &&
  Number.isSafeInteger(campaign.credited) && campaign.credited >= 0 && campaign.credited <= campaign.cap &&
  [campaign.startsAt,campaign.endsAt,campaign.claimEndsAt].every(validDate) &&
  campaign.startsAt < campaign.endsAt && campaign.endsAt <= campaign.claimEndsAt &&
  now >= campaign.startsAt && now < campaign.claimEndsAt;

// Public campaign terms only. Never return eligibility, account data or cap.
export async function readWelcomeBonusStatus({db,campaignId,now=new Date()}) {
  if(!slug(campaignId)||!validDate(now))return {state:'closed'};
  const campaign=await db.collection('welcome_bonus_campaigns').findOne({_id:campaignId});
  if(!readyCampaign(campaign,now) || Math.min(campaign.joinAmount,campaign.inviteAmount)>campaign.cap-campaign.credited)
    return {state:'closed'};
  return {state:'open',joinAmount:campaign.joinAmount,inviteAmount:campaign.inviteAmount,
    includeExisting:campaign.includeExisting===true,endsAt:campaign.endsAt.toISOString(),
    claimEndsAt:campaign.claimEndsAt.toISOString()};
}

/** Signed user claim. Eligibility is an owner-reviewed server projection, never
 * constructed from a referral claim body or legacy User.createdAt. Each row is
 * keyed by campaign and canonical account. No collection provisioning, UID
 * issuance, third-party calls or support for admin wildcard grants. */
export async function claimWelcomeBonus({
  client, db, usersCollection = 'users', campaignId, selector, now = new Date()
}) {
  if (!slug(campaignId) || !selector || !validDate(now)) throw failure(404,'welcome_bonus_closed');
  const identity = welcomeBonusSelector(selector);
  if (!identity) throw failure(401,'reauthentication_required');
  const campaigns = db.collection('welcome_bonus_campaigns');
  const eligibility = db.collection('welcome_bonus_eligibility');
  const receipts = db.collection('welcome_bonus_receipts');
  const users = db.collection(usersCollection);
  const session = client.startSession();
  let result;
  try {
    // The pinned Mongo driver returns a commit reply, not the callback value.
    // Keep the last successful attempt separately; never expose it before commit.
    await session.withTransaction(async () => {
      result = undefined;
      const campaign = await campaigns.findOne({_id:campaignId}, {session});
      if (!readyCampaign(campaign, now)) throw failure(404,'welcome_bonus_closed');
      const user = await users.findOne(identity,{session,
        projection:{_id:1,accountId:1,balance:1,isBanned:1,transactions:1}});
      if (!user?.accountId || user.isBanned) throw failure(403,'account_unavailable');
      const proofKey = campaignAccountKey(campaignId,user.accountId);
      const proof = await eligibility.findOne({_id:proofKey,campaignId,accountId:user.accountId},{session});
      const eligibleAt = row => row?.signedJoin === true && validDate(row.joinedAt) &&
        row.joinedAt <= now && row.joinedAt < campaign.endsAt;
      if (!eligibleAt(proof) || proof.ledgerResolved !== true || typeof proof.joinPreviouslyCredited !== "boolean" ||
          typeof proof.invitePreviouslyCredited !== "boolean" ||
          (proof.joinedAt < campaign.startsAt && campaign.includeExisting !== true))
        throw failure(409,'welcome_bonus_eligibility_unverified');

      // One invitee with signed, verified join inside the campaign. Reject
      // referrals created after the fact, legacy referral claims and self links.
      let canInvite = false;
      if (typeof proof.qualifyingFriendAccountId === 'string' &&
          proof.qualifyingFriendAccountId !== user.accountId) {
        const friendAccountId = proof.qualifyingFriendAccountId;
        const friend = await eligibility.findOne({
          _id:campaignAccountKey(campaignId,friendAccountId),campaignId,accountId:friendAccountId,
          verifiedAttribution:true,attributedInviterAccountId:user.accountId
        },{session});
        canInvite = eligibleAt(friend) && friend.joinedAt >= campaign.startsAt &&
          friend.joinedAt > proof.joinedAt && Boolean(await users.findOne({accountId:friendAccountId,
            isBanned:{$ne:true}},{projection:{_id:1},session}));
      }

      if (!Number.isFinite(user.balance) || user.balance < 0 || !Array.isArray(user.transactions) ||
          user.transactions.some(tx => typeof tx?.amount !== 'number' || !Number.isFinite(tx.amount)) ||
          user.transactions.reduce((total,tx) => total + tx.amount, 0) > user.balance)
        throw failure(409,'welcome_bonus_ledger_review');
      const candidates = [['join',campaign.joinAmount,proof.joinPreviouslyCredited===true]];
      if (canInvite) candidates.push(['invite',campaign.inviteAmount,proof.invitePreviouslyCredited===true]);

      const pending = [];
      for (const [kind,amount,creditedBefore] of candidates) {
        const id = proofKey + ':' + kind;
        const tx = user.transactions.find(t => t?.transactionId === id);
        const receipt = await receipts.findOne({_id:id},{session});
        if (tx || receipt) {
          if (tx?.amount !== amount || tx.type !== 'airdrop' || tx.status !== 'delivered' ||
              receipt?.accountId !== user.accountId || receipt.amount !== amount || receipt.campaignId !== campaignId)
            throw failure(409,'welcome_bonus_ledger_review');
          continue;
        }
        if (!creditedBefore) pending.push({id,kind,amount});
      }
      if (!pending.length) { result = {credited:0,status:'up_to_date'}; return; }
      // The base bonus is earned before the invite bonus. If only one
      // milestone fits, commit that milestone rather than blocking both.
      let total = 0;
      let payableCount = 0;
      for (const {amount} of pending) {
        const next = total + amount;
        if (!safePositive(next) || next > campaign.cap - campaign.credited ||
            user.balance + next > Number.MAX_SAFE_INTEGER) break;
        total = next;
        payableCount++;
      }
      if (!payableCount) throw failure(409,'welcome_bonus_not_available');
      const payable = pending.slice(0,payableCount);

      const reserved = await campaigns.updateOne({_id:campaignId,state:'open',credited:campaign.credited,
        cap:campaign.cap, joinAmount:campaign.joinAmount, inviteAmount:campaign.inviteAmount},
        {$inc:{credited:total}}, {session});
      if (reserved.modifiedCount !== 1) throw failure(409,'welcome_bonus_not_available');
      const posted = await users.updateOne({_id:user._id,...identity,isBanned:{$ne:true},balance:user.balance},
        {$inc:{balance:total},$push:{transactions:{$each:payable.map(({id,kind,amount}) => ({
          transactionId:id,amount,type:'airdrop',category:'welcome_bonus',detail:kind,
          token:'TPG',status:'delivered',date:now
        }))}}}, {session});
      if (posted.modifiedCount !== 1) throw failure(409,'welcome_bonus_ledger_review');
      await receipts.insertMany(payable.map(({id,kind,amount}) => ({
        _id:id,campaignId,accountId:user.accountId,kind,amount,date:now
      })),{session});
      result = {credited:total,status:'claimed'};
    },options);
    if (!result) throw Error('missing committed welcome bonus result');
    return result;
  } finally {
    await session.endSession();
  }
}
