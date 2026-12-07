import { createHash, randomBytes } from 'node:crypto';
import { TPG_PRESALE_PILOT_TERMS as terms, quotePresaleQuantity, readPresaleOrderQuote } from './presalePilotTerms.mjs';

const activationValue = 'authorized-standalone-ton-presale';
const closed = Object.freeze({ status: 'closed' });
const hex = v => typeof v === 'string' && /^[a-f0-9]{64}$/.test(v);
const address = v => typeof v === 'string' && /^0:[a-f0-9]{64}$/.test(v);
const account = v => typeof v === 'string' && /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(v);
const second = v => Number.isSafeInteger(v) && v > 0;
const txOptions = { readConcern: { level: 'snapshot' }, writeConcern: { w: 'majority' }, readPreference: 'primary' };

// Internal boundary. Only a standalone signed-session handler can supply identity.
// Verify the connected wallet cryptographically before issuing any payment request.
export async function openPresaleOrders({
  User, activation, collectorAddress, opensAt, closesAt, verifyPayer, normalizeWalletAddress, now = Date.now,
} = {}) {
  if (activation !== activationValue) return { issue: async () => closed, reserve: async () => closed };
  const db = User?.db;
  if (!db?.db || typeof db.startSession !== 'function' || typeof User.findOne !== 'function' ||
      typeof verifyPayer !== 'function' || typeof normalizeWalletAddress !== 'function' || !address(collectorAddress) || !second(opensAt) ||
      !second(closesAt) || opensAt >= closesAt) throw new Error('presale order configuration unavailable');
  const challenges = db.db.collection('tpg_presale_payer_challenges');
  const orders = db.db.collection('tpg_presale_checkout_orders');
  const slots = db.db.collection('tpg_presale_allocation');
  await challenges.createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 });
  await orders.createIndex({ offerVersion: 1, buyerAccountId: 1 }, { unique: true });
  const slotId = terms.offerVersion;
  // Deliberately never reset this counter in app startup: a deleted allocation
  // record must stop new claims rather than make a second batch sellable.
  const scope = identity => identity?.kind === 'authenticated-standalone-webapp' &&
    account(identity.accountId) && hex(identity.sessionKey);
  const open = at => second(at) && at >= opensAt && at < closesAt;
  const sessionDigest = key => createHash('sha256').update('tpg-presale-session-v1:' + key).digest('hex');
  const read = row => row.status === 'awaiting_payment' ? {
    status: 'awaiting_payment', orderId: row._id, payerAddress: row.verifiedPayerAddress,
    collectorAddress, paymentUnits: row.paymentUnits, tokenUnits: row.tokenUnits,
    closesAt: row.closesAt,
  } : { status: 'payment_finalized', orderId: row._id };

  return {
    async issue(identity) {
      if (!scope(identity)) return { status: 'authentication_required' };
      const at = now();
      if (!open(Math.floor(at / 1000))) return closed;
      const wallet = await User.findOne({accountId:identity.accountId}, {_id:1}).lean();
      if (!wallet) return { status: 'authentication_required' };
      const payload = randomBytes(32).toString('hex');
      await challenges.insertOne({_id:payload, buyerAccountId:identity.accountId,
        sessionDigest:sessionDigest(identity.sessionKey), expiresAt:new Date(Math.min(closesAt*1000,at+120_000))},
      {writeConcern:{w:'majority'}});
      return { status: 'proof_required', payload };
    },
    async reserve(identity, walletAccount, proof, quantity) {
      if (!scope(identity)) return { status: 'authentication_required' };
      if (!open(Math.floor(now()/1000))) return closed;
      const quote = quotePresaleQuantity(quantity);
      if (!quote) return { status: 'invalid_quantity' };
      if (!hex(proof?.payload)) return { status: 'wallet_proof_invalid' };
      let payer;
      try { payer = await verifyPayer(walletAccount, proof, Math.floor(now()/1000)); }
      catch { return { status: 'wallet_proof_invalid' }; }
      if (!address(payer) || payer === collectorAddress) return { status: 'wallet_proof_invalid' };
      const session = await db.startSession();
      try {
        let result;
        await session.withTransaction(async () => {
          const at = now();
          const opened = Math.floor(at/1000);
          if (!open(opened)) { result = closed; return; }
          const challenge = await challenges.deleteOne({_id:proof.payload, buyerAccountId:identity.accountId,
            sessionDigest:sessionDigest(identity.sessionKey), expiresAt:{$gt:new Date(at)}},{session});
          if (challenge.deletedCount !== 1) { result = { status: 'wallet_proof_invalid' }; return; }
          const authority = await User.findOne({accountId:identity.accountId},{walletAddress:1},{session}).lean();
          if (!authority || normalizeWalletAddress(authority.walletAddress) !== payer) {
            result = { status: 'linked_wallet_required' }; return;
          }
          const existing = await orders.findOne({ offerVersion:slotId, buyerAccountId:identity.accountId },{session});
          if (existing) {
            result = existing.verifiedPayerAddress === payer && existing.collectorAddress === collectorAddress &&
              readPresaleOrderQuote(existing) && existing.tokenUnits === quote.tokenUnits &&
              existing.closesAt === closesAt && ['awaiting_payment','payment_finalized'].includes(existing.status)
              ? read(existing) : { status:'existing_order_locked' };
            return;
          }
          const claimed = await slots.updateOne({_id:slotId,
            reserved:{$type:'int',$gte:0,$lt:terms.maximumPacks},
            cap:terms.maximumPacks, collectorAddress, opensAt, closesAt},{$inc:{reserved:1}},{session});
          if (claimed.modifiedCount !== 1) { result = { status: 'allocation_unavailable' }; return; }
          const order = {_id:randomBytes(32).toString('hex'), status:'awaiting_payment', offerVersion:slotId,
            buyerAccountId:identity.accountId, verifiedPayerAddress:payer, collectorAddress,
            ...quote, opensAt:opened, closesAt};
          await orders.insertOne(order,{session});
          result = read(order);
        },txOptions);
        return result;
      } finally { await session.endSession(); }
    },
  };
}
