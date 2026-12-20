import { createHash } from 'node:crypto';
import { v4 as uuidv4, validate as isUuid } from 'uuid';
import User from '../models/User.js';
import { verifiedSelfBalanceFilter } from './selfBalanceIdentity.js';
import { giftConversionQuote } from '../../shared/giftConversion.js';
import NFT_GIFTS from './nftGifts.js';
import { mintGiftNFT } from './nftService.js';

export class GiftError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

function account(value) {
  if (typeof value !== 'string' || !value.trim() || value.length > 255) {
    throw new GiftError(400, 'A valid account ID is required.');
  }
  return value.trim();
}

const displayName = user => user.nickname || user.firstName || '';
// Keep the owner binding at commit time as well as at lookup. Account
// relinking or a ban during checkout must not deliver to another person.
const active = user => ({
  _id: user._id, accountId: user.accountId, isBanned: { $ne: true },
  telegramId: user.telegramId ?? null, googleId: user.googleId ?? null,
  walletAddress: user.walletAddress ?? null
});

async function owner(accountId, claims) {
  const identity = claims.apiToken ? {} : verifiedSelfBalanceFilter(claims);
  const user = identity && await User.findOne({ accountId, ...identity, isBanned: { $ne: true } })
    .select('accountId telegramId googleId balance gifts transactions walletAddress nickname firstName photo').lean();
  if (!user) {
    throw new GiftError(403, 'Sign in with the account that owns these gifts.');
  }
  if ((user.transactions != null && !Array.isArray(user.transactions)) ||
      (user.gifts != null && !Array.isArray(user.gifts))) {
    throw new GiftError(409, 'Your gift history could not be verified.');
  }
  return user;
}

async function recipient(accountId) {
  const user = await User.findOne({ accountId })
    .select('accountId isBanned telegramId googleId walletAddress nickname firstName').lean();
  // AI seat labels and unclaimed placeholder accounts cannot receive a gift.
  if (!user || user.isBanned || !verifiedSelfBalanceFilter(user)) {
    throw new GiftError(404, 'Choose a player with a registered account.');
  }
  return user;
}

function pending(entry) {
  return {
    amount: 0, type: 'gift-receive', token: 'TPG', status: 'pending',
    date: entry.date, fromAccount: entry.fromAccount, fromName: entry.fromName,
    giftId: entry._id, detail: entry.gift, category: String(entry.tier)
  };
}

// Never fall back to two independent writes when the server cannot guarantee
// that a debit and a delivery to a different account commit together.
async function together(operation) {
  let result;
  await User.db.transaction(async session => { result = await operation(session); });
  return result;
}

async function deliver(user, entries, session) {
  const result = await User.updateOne({
    ...active(user), 'gifts._id': { $nin: entries.map(g => g._id) }
  }, {
    $push: { gifts: { $each: entries }, transactions: { $each: entries.map(pending) } }
  }, { session });
  if (!result.matchedCount) throw new GiftError(409, 'Gift delivery could not be completed.');
}

export async function purchaseGift(body, claims) {
  const fromAccount = account(body.fromAccount);
  const toAccount = account(body.toAccount);
  const gift = NFT_GIFTS.find(g => g.id === body.gift);
  if (!gift) throw new GiftError(400, 'Unknown gift.');
  const { requestId = uuidv4() } = body;
  if (typeof requestId !== 'string' || !isUuid(requestId)) throw new GiftError(400, 'Invalid request ID.');
  const sender = await owner(fromAccount, claims);
  const transactionId = 'gift-' + createHash('sha256')
    .update(JSON.stringify([sender._id, requestId.toLowerCase()])).digest('hex');
  function replay(user) {
    const tx = user?.transactions?.find(t => t.transactionId === transactionId);
    if (!tx) return;
    if (tx.type !== 'gift' || tx.toAccount !== toAccount || tx.detail !== gift.id) {
      throw new GiftError(409, 'That request ID already belongs to another purchase.');
    }
    return { success: true, replayed: true, balance: user.balance, transaction: tx, giftId: tx.giftId };
  }
  const previous = replay(sender);
  if (previous) return previous;
  if (!Number.isFinite(sender.balance) || sender.balance < gift.price) {
    throw new GiftError(400, 'Insufficient balance.');
  }
  const self = fromAccount === toAccount;
  const receiver = self ? sender : await recipient(toAccount);
  if (process.env.NFT_API_BASE_URL && !receiver.walletAddress) {
    throw new GiftError(409, 'The recipient needs a wallet before this gift can be delivered.');
  }
  const date = new Date();
  const entry = {
    _id: uuidv4(), gift: gift.id, price: gift.price, tier: gift.tier,
    fromAccount, fromName: displayName(sender), date
  };
  const transaction = {
    transactionId, giftId: entry._id, amount: -gift.price, type: 'gift',
    token: 'TPG', status: 'delivered', date, toAccount, detail: gift.id, category: String(gift.tier)
  };
  const debit = (session, includeGift) => User.findOneAndUpdate({
    ...active(sender), balance: { $gte: gift.price }, 'transactions.transactionId': { $ne: transactionId }
  }, {
    $inc: { balance: -gift.price },
    $push: includeGift ? { transactions: { $each: [transaction, pending(entry)] }, gifts: entry }
      : { transactions: transaction }
  }, { new: true, session, projection: { balance: 1 } }).lean();

  let paid;
  if (self && !process.env.NFT_API_BASE_URL) {
    // The local token reference and inventory entry belong to the same
    // document as the debit. One conditional write also works on standalone.
    entry.nftTokenId = await mintGiftNFT(gift.id, receiver.walletAddress, transactionId);
    paid = await debit(null, true);
  } else {
    paid = await together(async session => {
      const result = await debit(session, false);
      if (!result) return null;
      // A driver retry of this operation must reuse the same mint result.
      entry.nftTokenId ??= await mintGiftNFT(gift.id, receiver.walletAddress, transactionId);
      await deliver(receiver, [entry], session);
      return result;
    });
  }
  if (!paid) {
    const duplicate = replay(await User.findOne(active(sender)).lean());
    if (duplicate) return duplicate;
    throw new GiftError(409, 'Your balance changed. Check it before trying again.');
  }
  return {
    success: true, balance: paid.balance, transaction, giftId: entry._id,
    notification: receiver.telegramId ? {
      telegramId: receiver.telegramId, gift, from: entry.fromName || fromAccount,
      date, senderPhoto: sender.photo
    } : null
  };
}

function receipt(gift, date, receiver) {
  const base = {
    token: 'TPG', status: 'delivered', date, giftId: gift._id, detail: gift.gift,
    category: String(gift.tier)
  };
  if (receiver) return [{
    ...base, amount: 0, type: 'gift-transfer',
    toAccount: receiver.accountId, toName: displayName(receiver)
  }];
  const { gross, fee } = giftConversionQuote([gift]);
  // Record the gross amount and the fee as separate ledger entries. Recording
  // the net here would charge the fee twice on the next balance reconciliation.
  return [
    { ...base, amount: gross, type: 'gift-receive', fromAccount: gift.fromAccount, fromName: gift.fromName },
    { ...base, amount: -fee, type: 'gift-fee' }
  ];
}

export async function convertOwnedGifts(body, claims) {
  const accountId = account(body.accountId);
  const { giftIds, action = 'burn' } = body;
  if (!['quote', 'burn', 'transfer'].includes(action) || !Array.isArray(giftIds) ||
      !giftIds.length || giftIds.some(id => typeof id !== 'string' || !id.trim())) {
    throw new GiftError(400, 'Choose a valid gift and action.');
  }
  const ids = new Set(giftIds);
  if (ids.size !== giftIds.length) throw new GiftError(400, 'Choose each gift only once.');
  const user = await owner(accountId, claims);
  const selected = (user.gifts || []).filter(g => ids.has(g?._id));
  const conversion = giftConversionQuote(selected);
  // An old receipt may be missing altogether. Never convert an inventory
  // row twice if a settled credit or fee survived alongside that row.
  const settled = user.transactions?.some(tx => ids.has(tx?.giftId) && (
    tx.type === 'gift-fee' || (tx.type === 'gift-receive' && (tx.status !== 'pending' || tx.amount))
  ));
  if (selected.length !== ids.size || !conversion || settled) {
    throw new GiftError(409, 'Gift unavailable. Refresh your collection.');
  }
  if (action === 'quote') return { success: true, balance: user.balance, gifts: user.gifts, conversion };
  const target = action === 'transfer' ? account(body.toAccount) : null;
  if (target === accountId) throw new GiftError(400, 'Choose a different recipient.');
  const receiver = target && await recipient(target);
  const date = new Date();
  const receipts = selected.flatMap(g => receipt(g, date, receiver));
  // Check every ID and its recorded value at commit time, including for
  // overlapping batch requests. Filter only matching pending receipts from
  // the current ledger. Never overwrite unrelated writes or rebuild a legacy
  // account's persisted balance from an incomplete transaction history.
  const remove = async session => {
    const selectedId = { $literal: giftIds };
    const pendingReceipt = { $and: [
      { $in: ['$$this.giftId', selectedId] }, { $eq: ['$$this.type', 'gift-receive'] },
      { $eq: ['$$this.status', 'pending'] }
    ] };
    const remaining = { $filter: {
      input: { $ifNull: ['$transactions', []] }, cond: { $not: [pendingReceipt] }
    } };
    const updated = await User.findOneAndUpdate({
      ...active(user),
      gifts: { $all: selected.map(({ _id, gift, price }) => ({ $elemMatch: { _id, gift, price } })) }
    }, [{ $set: {
      gifts: { $filter: { input: '$gifts', cond: { $not: [{ $in: ['$$this._id', selectedId] }] } } },
      transactions: { $concatArrays: [remaining, { $literal: receipts }] },
      ...(receiver ? {} : { balance: { $add: [{ $ifNull: ['$balance', 0] }, conversion.net] } })
    } }], { new: true, session, projection: { balance: 1, gifts: 1 } }).lean();
    if (!updated) throw new GiftError(409, 'Gift unavailable. Refresh your collection.');
    return { success: true, balance: updated.balance, gifts: updated.gifts };
  };
  if (!receiver) return { ...await remove(null), conversion };
  return together(async session => {
    const result = await remove(session);
    await deliver(receiver, selected.map(g => ({
      ...g, fromAccount: accountId, fromName: displayName(user), date
    })), session);
    return result;
  });
}
