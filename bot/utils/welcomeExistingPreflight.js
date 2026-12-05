import { BASE_TPG, DEADLINE, WELCOME_BONUS_ID, classifyBaseEligibility, verifiedWelcomeSignupKey } from './welcomeBonusSettlement.js';

const baseKey = id => `${WELCOME_BONUS_ID}:base:${String(id)}`;
const canonicalBaseReceipt = (receipt, id, startsAt, now) => {
  const creditedAt = receipt.creditedAt instanceof Date ? receipt.creditedAt.getTime() : NaN;
  return receipt.kind === 'base' && receipt.recipient?._bsontype === 'ObjectId' &&
    String(receipt.recipient) === String(id) && receipt.amount === BASE_TPG &&
    creditedAt >= startsAt && creditedAt <= now;
};
const oldKey = id => `${WELCOME_BONUS_ID}:${String(id)}`;
const baseTxn = {
  detail:WELCOME_BONUS_ID, category:'welcome_signup', token:'TPG', status:'delivered', amount:BASE_TPG
};
const MAX_DURATION_MS = 25000;
const QUERY_MAX_MS = 5000;
const SCAN_DEADLINE = Symbol('welcomeScanDeadline');
const fields = {
  _id:1, accountId:1, walletAddress:1, createdAt:1, telegramId:1, googleId:1, isBanned:1, isSystem:1,
  balance:1, transactions:{ $elemMatch:baseTxn }
};

export function parseWelcomePreflightOptions(env = process.env, now = Date.now()) {
  const raw = env.WELCOME_BONUS_STARTS_AT;
  if (typeof raw !== 'string' || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/.test(raw)) {
    throw new Error('provide WELCOME_BONUS_STARTS_AT in UTC');
  }
  const startsAt = Date.parse(raw);
  if (!Number.isSafeInteger(startsAt) || startsAt > now || startsAt >= DEADLINE ||
      new Date(startsAt).toISOString().replace('.000Z','Z') !== raw) throw new Error('invalid campaign start');
  const parseCount = (rawValue, label, min, max) => {
    if (typeof rawValue !== 'string' || !/^\d+$/.test(rawValue)) throw new Error(`provide ${label}`);
    const value = Number(rawValue);
    if (!Number.isSafeInteger(value) || value < min || value > max) throw new Error(`invalid ${label}`);
    return value;
  };
  return {
    startsAt, now, cap:parseCount(env.WELCOME_PREFLIGHT_CAP_TPG,'WELCOME_PREFLIGHT_CAP_TPG',BASE_TPG,Number.MAX_SAFE_INTEGER),
    maxRows:parseCount(env.WELCOME_PREFLIGHT_MAX_ROWS ?? '2000','WELCOME_PREFLIGHT_MAX_ROWS',1,10000)
  };
}

/** Aggregate-only read path. Run in one Mongo snapshot with read-only credentials. */
export async function readExistingWelcomePreflight({
  db, session, startsAt, now, cap, maxRows, pageSize = 250, maxDurationMs = MAX_DURATION_MS, clock = () => performance.now()
}) {
  if (session?.snapshotEnabled !== true || session.hasEnded || !Number.isSafeInteger(startsAt) || !Number.isSafeInteger(now) || startsAt > now || startsAt >= DEADLINE ||
      !Number.isSafeInteger(cap) || cap < BASE_TPG || !Number.isSafeInteger(maxRows) || maxRows < 1 || maxRows > 10000 ||
      !Number.isSafeInteger(pageSize) || pageSize < 1 || pageSize > 500 || !Number.isSafeInteger(maxDurationMs) ||
      maxDurationMs < 1 || maxDurationMs > MAX_DURATION_MS || typeof clock !== 'function') throw new Error('invalid preflight inputs');
  const startedAt = clock();
  if (!Number.isFinite(startedAt)) throw new Error('invalid preflight clock');
  const stopAt = startedAt+maxDurationMs;
  const remaining = () => {
    const at=clock();
    if (!Number.isFinite(at) || at<startedAt) throw new Error('invalid preflight clock');
    return stopAt-at;
  };
  const read = async (operation) => {
    const left = Math.floor(remaining());
    if (left < 1) throw SCAN_DEADLINE;
    try {
      const result=await operation({session,maxTimeMS:Math.min(QUERY_MAX_MS,left)});
      if (remaining() <= 0) throw SCAN_DEADLINE;
      return result;
    } catch (error) {
      if (error?.code === 50 && (left <= QUERY_MAX_MS || remaining() <= 0)) throw SCAN_DEADLINE;
      throw error;
    }
  };
  const users = db.collection('users');
  const signups = db.collection('welcome_bonus_verified_signups');
  const receipts = db.collection('welcome_bonus_receipts_v2');
  const legacy = db.collection('welcome_campaign_ledger');
  const totals = { scanned:0, eligible:0, alreadyCredited:0, balanceReview:0, receiptReview:0, excluded:0 };
  const baseFilter = { createdAt:{ $lt:new Date(startsAt) } };
  let after, budget, confirmedScopedReceipts=0, scanComplete=false, noncanonicalAccountIds=false;
  try {
    // Mongo range predicates type-bracket _id. A mixed-type cohort could silently
    // become a smaller 'complete' scan, and campaign keys stringify identities.
    // Confirm the schema's ObjectId invariant in this same bounded snapshot.
    noncanonicalAccountIds = Boolean(await read(opts => users.findOne(
      { ...baseFilter, _id:{ $not:{ $type:'objectId' } } },{ ...opts, projection:{_id:1} })));
    if (!noncanonicalAccountIds) budget = await read(opts => receipts.findOne(
      { _id:`${WELCOME_BONUS_ID}:budget:pool` },{ ...opts, projection:{spent:1} }));
    while (!noncanonicalAccountIds && totals.scanned < maxRows) {
      const limit = Math.min(pageSize, maxRows-totals.scanned);
      const filter = after === undefined ? baseFilter : { ...baseFilter, _id:{ $gt:after } };
      const batch = await read(opts => users.find(filter,{ ...opts, projection:fields }).sort({_id:1}).limit(limit+1).toArray());
      const rows = batch.slice(0,limit);
      if (!rows.length) { scanComplete=true; break; }
      const ids = rows.map(row => row._id);
      // Serialize reads in one session. Never classify a partially joined page.
      const proofKeys = await read(opts => signups.find({ _id:{ $in:ids.map(verifiedWelcomeSignupKey) } },
        { ...opts, projection:{completedAt:1} }).toArray());
      const receiptByKey = new Map((await read(opts => receipts.find({ _id:{ $in:ids.map(baseKey) } },
        { ...opts, projection:{_id:1,kind:1,recipient:1,amount:1,creditedAt:1} }).toArray())).map(entry => [entry._id,entry]));
      const oldKeys = new Set((await read(opts => legacy.find({ _id:{ $in:ids.map(oldKey) }, signup:BASE_TPG },
        { ...opts, projection:{_id:1} }).toArray())).map(entry => entry._id));
      const proofByKey = new Map(proofKeys.map(proof => [proof._id,proof]));
      for (const row of rows) {
        totals.scanned++;
        const receipt=receiptByKey.get(baseKey(row._id));
        const validReceipt=receipt && canonicalBaseReceipt(receipt,row._id,startsAt,now);
        // Count even excluded recipients for the conservative lower bound: ban or
        // identity changes cannot undo a previously confirmed debit to the pool.
        if (validReceipt) confirmedScopedReceipts++;
        if (receipt && !validReceipt) {
          // A receipt-shaped key alone cannot establish either paid or unpaid.
          totals.receiptReview++;
        } else if (classifyBaseEligibility(row,proofByKey.get(verifiedWelcomeSignupKey(row._id)),startsAt,now) !== 'existing') {
          totals.excluded++;
        } else if (validReceipt || oldKeys.has(oldKey(row._id)) || row.transactions?.length) {
          totals.alreadyCredited++;
        } else if (!Number.isSafeInteger(row.balance) || row.balance > Number.MAX_SAFE_INTEGER-BASE_TPG) {
          totals.balanceReview++;
        } else {
          totals.eligible++;
        }
      }
      after = rows.at(-1)._id;
      scanComplete = batch.length <= limit;
      if (scanComplete) break;
    }
  } catch (error) {
    if (error !== SCAN_DEADLINE) throw error;
  }
  const existingBaseTPG = totals.eligible*BASE_TPG;
  const remainingTPG = Number.isSafeInteger(budget?.spent) && budget.spent >= 0 ? Math.max(0,cap-budget.spent) : null;
  const existingBaseTPGIncludingBalanceReview = (totals.eligible+totals.balanceReview)*BASE_TPG;
  const budgetUnderstatesReceipts = remainingTPG != null && budget.spent < confirmedScopedReceipts*BASE_TPG;
  const publishAmounts = scanComplete && !totals.receiptReview && !budgetUnderstatesReceipts;
  const budgetCheck = noncanonicalAccountIds ? 'noncanonical_account_ids' : !scanComplete ? 'partial_scan' :
    totals.receiptReview ? 'receipt_review_required' : budgetUnderstatesReceipts ? 'budget_below_receipt_floor' : remainingTPG == null ? 'budget_uninitialized_or_invalid' :
    budget.spent > cap ? 'budget_overrun' : remainingTPG < existingBaseTPG ? 'insufficient_for_existing' :
    totals.balanceReview ? 'balance_review_required' : 'covers_existing_only';
  return {
    campaign:WELCOME_BONUS_ID, asOf:new Date(now).toISOString(),
    cohortCreatedBefore:new Date(startsAt).toISOString(), scanLimit:maxRows, scanComplete, ...totals,
    existingBaseTPG:publishAmounts ? existingBaseTPG : null,
    existingBaseTPGIncludingBalanceReview:publishAmounts ? existingBaseTPGIncludingBalanceReview : null,
    capTPG:cap, remainingTPG:publishAmounts ? remainingTPG : null, budgetCheck,
    scope:'existing accounts only; excludes future signup or referral liability',
    activation:false
  };
}
