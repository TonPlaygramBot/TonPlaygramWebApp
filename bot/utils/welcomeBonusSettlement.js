// Internal settlement only. No HTTP endpoint, automatic job, or production bootstrap.
export const WELCOME_BONUS_ID = 'tpg-welcome-dec-2026';
export const BASE_TPG = 5000;
export const FRIEND_TPG = 5000;
export const DEADLINE = Date.parse('2026-12-21T23:00:00Z');
const txOptions = {readConcern:{level:'snapshot'},writeConcern:{w:'majority'},readPreference:'primary'};

const timestamp = value => value instanceof Date ? value.getTime() : NaN;
export function completeWelcomeAccount(account) {
  return Boolean(account && account.isBanned !== true && account.isSystem !== true &&
    typeof account.accountId === 'string' && account.accountId.trim() &&
    typeof account.walletAddress === 'string' && account.walletAddress.trim() &&
    Number.isFinite(timestamp(account.createdAt)) &&
    ((Number.isSafeInteger(account.telegramId) && account.telegramId > 0) ||
      (typeof account.googleId === 'string' && account.googleId.trim())));
}

const key = (id, kind) => [WELCOME_BONUS_ID, kind, String(id)].join(':');
const accountFields = {_id:1,accountId:1,walletAddress:1,createdAt:1,telegramId:1,googleId:1,isBanned:1,isSystem:1,balance:1};
const oldBonus = (id, kind) => ({_id:id,transactions:{$elemMatch:{
  detail:WELCOME_BONUS_ID,category:kind === 'base' ? 'welcome_signup' : 'welcome_referral',
  token:'TPG',status:'delivered',amount:kind === 'base' ? BASE_TPG : FRIEND_TPG
}}});

const validWindow = (start, now) => Number.isSafeInteger(start) && Number.isSafeInteger(now) &&
  start < DEADLINE && now >= start;
const completedBetween = (event,start,now) => {
  const time=timestamp(event?.completedAt);
  return time >= start && time < DEADLINE && time <= now;
};

/** Canonical server proof must be linked to this account and its first provisioning.
 * Incomplete event rows go to review, never through the existing-user fallback. */
export function isCanonicalWelcomeSignup(user, event) {
  if (!user || !event || user._id?._bsontype !== 'ObjectId' ||
      event._id !== verifiedWelcomeSignupKey(user._id)) return false;
  const createdAt = timestamp(user.createdAt), completedAt = timestamp(event.completedAt);
  if (!Number.isFinite(createdAt) || !Number.isFinite(completedAt) || completedAt < createdAt) return false;
  if (event.inviterId != null && event.inviterId?._bsontype !== 'ObjectId') return false;
  if (event.provider === 'telegram') return Number.isSafeInteger(user.telegramId) && user.telegramId > 0;
  if (event.provider === 'google') return typeof user.googleId === 'string' && Boolean(user.googleId.trim());
  return false;
}

export function classifyBaseEligibility(user, event, startsAt, now) {
  if (!validWindow(startsAt,now) || !completeWelcomeAccount(user) || timestamp(user.createdAt) > now) return null;
  if (completedBetween(event,startsAt,now)) return 'verified_signup';
  if (timestamp(user.createdAt) < startsAt && !event) return 'existing';
  return null;
}

/**
 * Call only from a trusted internal job, against a transaction-capable database.
 * Signup proofs are server-authored, not candidate rows, browser flags or referral counts.
 * Do not wire to production while other balance writers can overwrite atomic credits.
 */
export function createWelcomeBonusSettlement({client,db,startsAt,cap,clock=Date.now}) {
  if (!Number.isSafeInteger(cap) || cap < BASE_TPG || !validWindow(startsAt,startsAt)) throw new Error('invalid_welcome_bonus_config');
  const users=db.collection('users'), receipts=db.collection('welcome_bonus_receipts_v2'),
    signups=db.collection('welcome_bonus_verified_signups'), legacy=db.collection('welcome_campaign_ledger');
  const budgetKey=key('pool','budget');

  async function receiptStatus(user, kind, now, session) {
    const id = key(user._id,kind);
    const receipt = await receipts.findOne({_id:id},{session,
      projection:{kind:1,recipient:1,reason:1,amount:1,creditedAt:1}});
    if (!receipt) return 'missing';
    const paidAt = timestamp(receipt.creditedAt);
    const validReason = kind === 'base'
      ? ['verified_signup','existing'].includes(receipt.reason)
      : receipt.reason === 'referred_verified_signup';
    const valid = receipt.kind === kind && validReason &&
      receipt.recipient?._bsontype === 'ObjectId' && String(receipt.recipient) === String(user._id) &&
      receipt.amount === (kind === 'base' ? BASE_TPG : FRIEND_TPG) && paidAt >= startsAt && paidAt <= now;
    if (!valid) return 'receipt_review_required';

    // Read only the scoped wallet history rows, from the same transaction.
    // Two results prove a duplicate; don't load or return the full history.
    const [wallet] = await users.aggregate([
      {$match:{_id:user._id}},
      {$project:{rows:{$filter:{
        input:{$cond:[{$isArray:'$transactions'},'$transactions',[]]},
        as:'row', cond:{$eq:['$$row.transactionId',id]}, limit:2
      }}}}
    ],{session}).toArray();
    const rows = wallet?.rows;
    if (!Array.isArray(rows) || rows.length !== 1) return 'receipt_review_required';
    const [row] = rows;
    const category = kind === 'base' ? 'welcome_signup' : 'welcome_referral';
    return row.type === 'airdrop' && row.token === 'TPG' && row.status === 'delivered' &&
      row.category === category && row.detail === WELCOME_BONUS_ID &&
      row.amount === receipt.amount && timestamp(row.date) === paidAt
      ? 'already_credited' : 'receipt_review_required';
  }

  async function credit(user, kind, reason, now, session, receiptState) {
    const receiptKey=key(user._id,kind), amount=kind === 'base' ? BASE_TPG : FRIEND_TPG;
    if (receiptState === 'already_credited') return 'already_credited';
    if (await users.findOne(oldBonus(user._id,kind),{session,projection:{_id:1}})) return 'already_credited';
    if (kind==='base' && await legacy.findOne({_id:WELCOME_BONUS_ID+':'+String(user._id),signup:BASE_TPG},{session,projection:{_id:1}})) return 'already_credited';
    if (!Number.isSafeInteger(user.balance) || user.balance > Number.MAX_SAFE_INTEGER-amount) throw new Error('invalid_account_balance');
    const budget=await receipts.updateOne({_id:budgetKey,spent:{$lte:cap-amount}},{$inc:{spent:amount}},{session});
    if (budget.modifiedCount!==1) return 'budget_reached';
    await receipts.insertOne({_id:receiptKey,kind,recipient:user._id,reason,amount,creditedAt:new Date(now)},{session});
    const result=await users.updateOne({_id:user._id,isBanned:{$ne:true},balance:user.balance},
      {$inc:{balance:amount},$push:{transactions:{transactionId:receiptKey,amount,token:'TPG',type:'airdrop',
        status:'delivered',category:kind==='base'?'welcome_signup':'welcome_referral',date:new Date(now),detail:WELCOME_BONUS_ID}}},{session});
    if(result.modifiedCount!==1) throw new Error('concurrent_balance_update');
    return 'credited';
  }

  // Explicit call from a controlled maintenance process, NOT on app startup.
  async function initializeBudget() {
    await receipts.updateOne({_id:budgetKey},{$setOnInsert:{spent:0}},{upsert:true});
  }

  async function settleAccount(userId) {
    const session=client.startSession();
    try {
      return await session.withTransaction(async()=>{
        const now=clock();
        if(!validWindow(startsAt,now)) return {base:'not_eligible',friend:'not_eligible'};
        const user=await users.findOne({_id:userId},{session,projection:accountFields});
        const event=await signups.findOne({_id:key(userId,'signup')},{session});
        if (event && !isCanonicalWelcomeSignup(user,event)) {
          return {base:'proof_review_required',friend:'not_eligible'};
        }
        const reason=classifyBaseEligibility(user,event,startsAt,now);
        if(!reason) return {base:'not_eligible',friend:'not_eligible'};
        const baseStatus = await receiptStatus(user,'base',now,session);
        if (baseStatus === 'receipt_review_required') return {base:baseStatus,friend:'not_eligible'};
        let inviter = null, friendStatus;
        if (reason === 'verified_signup' && event.inviterId && String(event.inviterId) !== String(user._id)) {
          inviter = await users.findOne({_id:event.inviterId},{session,projection:accountFields});
          if (!completeWelcomeAccount(inviter) || timestamp(inviter.createdAt) >= timestamp(event.completedAt)) inviter = null;
          if (inviter) {
            friendStatus = await receiptStatus(inviter,'friend',now,session);
            if (friendStatus === 'receipt_review_required') {
              return {base:'blocked_by_receipt_review',friend:friendStatus};
            }
          }
        }
        const base=await credit(user,'base',reason,now,session,baseStatus);
        if(base==='budget_reached'||!inviter) return {base,friend:'not_eligible'};
        const friend=await credit(inviter,'friend','referred_verified_signup',now,session,friendStatus);
        return {base,friend};
      },txOptions);
    } finally {
      await session.endSession();
    }
  }

  // Read-only preflight, bounded by an operator's fixed snapshot. Returns aggregates
  // and a cursor only: never export account profiles or a list of recipients.
  async function previewExistingBatch({after,maxId,limit=250}) {
    if (!maxId || !Number.isInteger(limit)||limit<1||limit>500) throw new Error('invalid_preview_window');
    const now=clock();
    if(!validWindow(startsAt,now))throw new Error('invalid_preview_time');
    const idRange=after?{$gt:after,$lte:maxId}:{$lte:maxId};
    const rows=await users.find({_id:idRange,createdAt:{$lt:new Date(startsAt)}},
      {projection:accountFields}).sort({_id:1}).limit(limit).toArray();
    let eligible=0, alreadyCredited=0, balanceReview=0;
    for(const user of rows) {
      const event=await signups.findOne({_id:key(user._id,'signup')},{projection:{completedAt:1}});
      if(classifyBaseEligibility(user,event,startsAt,now)!=='existing') continue;
      if (await receipts.findOne({_id:key(user._id,'base')},{projection:{_id:1}}) ||
          await users.findOne(oldBonus(user._id,'base'),{projection:{_id:1}}) ||
          await legacy.findOne({_id:WELCOME_BONUS_ID+':'+String(user._id),signup:BASE_TPG},{projection:{_id:1}})) {
        alreadyCredited++;
      } else if (!Number.isSafeInteger(user.balance) || user.balance > Number.MAX_SAFE_INTEGER-BASE_TPG) balanceReview++;
      else eligible++;
    }
    return {scanned:rows.length,eligible,alreadyCredited,balanceReview,neededTPG:eligible*BASE_TPG,
      nextAfter:rows.length===limit?rows.at(-1)._id:null};
  }

  return {initializeBudget,settleAccount,previewExistingBatch};
}

// The applicant's identity must be verified and provisioning completed by the server
// before its onboarding producer can use this stable key.
export function verifiedWelcomeSignupKey(userId) { return key(userId,'signup'); }
