import { createHash } from 'node:crypto';

const fail = (status, error) => ({ status, error });
const safeId = (id) => typeof id === 'string' && /^[A-Za-z0-9_-]{1,100}$/.test(id);

/**
 * Isolated, single-recipient WebApp ledger rehearsal. Not a wallet route.
 * A caller must resolve a signed owner and only supply a disposable loopback DB.
 * No NFT interaction, notification, fee recipient, or external deposit.
 */
export async function redeemStagedGift({ client, database, accountId, giftId, ownsSignedAccount, clock = () => new Date() }) {
  if (process.env.NODE_ENV !== 'test' ||
      process.env.ENABLE_STAGED_GIFT_REDEMPTION !== '1' ||
      typeof database !== 'string' || !/^gift_redemption_test_[a-z0-9_]+$/.test(database)) {
    return fail(503, 'gift_redemption_disabled');
  }
  const hosts = client?.options?.hosts;
  if (!Array.isArray(hosts) || !hosts.length ||
      hosts.some((host) => !['127.0.0.1', '::1', 'localhost'].includes(host.host))) {
    return fail(503, 'gift_redemption_disabled');
  }
  if (!safeId(accountId) || !safeId(giftId)) return fail(400, 'invalid_gift_redemption');
  if (typeof ownsSignedAccount !== 'function') return fail(403, 'forbidden');

  const accounts = client.db(database).collection('users');
  const receiptId = 'gift-redemption-' +
    createHash('sha256').update(JSON.stringify([accountId, giftId])).digest('hex');
  const date = clock();
  const session = client.startSession();
  try {
    return await session.withTransaction(async () => {
      const row = await accounts.findOne({ accountId }, { session });
      if (!row || row.isBanned || ownsSignedAccount(row) !== true) return fail(403, 'forbidden');
      if (!Array.isArray(row.gifts) || !Array.isArray(row.transactions) ||
          !Number.isFinite(row.balance)) return fail(409, 'wallet_reconciliation_required');

      const matching = row.gifts.filter((gift) => gift?._id === giftId);
      const priorReceipts = row.transactions.filter((entry) => entry?.transactionId === receiptId);
      if (priorReceipts.length) {
        const [previous] = priorReceipts;
        if (priorReceipts.length !== 1 || matching.length ||
            previous.type !== 'gift-receive' || previous.status !== 'delivered' ||
            previous.giftId !== giftId || !Number.isFinite(previous.amount)) {
          return fail(409, 'wallet_reconciliation_required');
        }
        return { status: 200, balance: row.balance, transaction: previous, replay: true };
      }
      if (matching.length === 0) return fail(404, 'gift_not_found');
      const [gift] = matching;
      if (matching.length !== 1 || !Number.isSafeInteger(gift.price) || gift.price < 1 ||
          row.transactions.some((entry) => entry?.giftId === giftId && entry.type === 'gift-receive' &&
            (entry.status !== 'pending' || entry.amount !== 0))) {
        return fail(409, 'wallet_reconciliation_required');
      }
      if (gift.nftTokenId) return fail(409, 'external_gift_outside_sandbox');

      const fee = Math.round(gift.price * .1);
      // Preserve the legacy history legs and their effective total. Pricing/fees
      // and treatment of external gifts must be reviewed separately before rollout.
      const transaction = { transactionId: receiptId, amount: gift.price - fee,
        type: 'gift-receive', token: 'TPG', status: 'delivered', date,
        fromAccount: gift.fromAccount, fromName: gift.fromName, giftId,
        detail: gift.gift, category: String(gift.tier) };
      const feeRow = { amount: -fee, type: 'gift-fee', token: 'TPG', status: 'delivered',
        date, detail: gift.gift };
      const ledger = row.transactions.reduce((sum, tx) => sum + (typeof tx?.amount === 'number' ? tx.amount : 0), 0);
      const balance = Math.max(row.balance, ledger) + transaction.amount + feeRow.amount;
      if (!Number.isFinite(balance)) return fail(409, 'wallet_reconciliation_required');

      const transactions = row.transactions.filter((entry) =>
        !(entry?.giftId === giftId && entry.type === 'gift-receive' && entry.status === 'pending'));
      transactions.push(transaction, feeRow);
      const result = await accounts.updateOne({ _id: row._id, accountId }, {
        $set: { balance, transactions, gifts: row.gifts.filter((item) => item?._id !== giftId) }
      }, { session });
      if (result.matchedCount !== 1) throw new Error('staged_gift_redemption_race');
      return { status: 200, balance, transaction, replay: false };
    });
  } finally {
    await session.endSession();
  }
}
