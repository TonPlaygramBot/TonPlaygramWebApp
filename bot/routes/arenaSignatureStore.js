import { createHash } from 'node:crypto';
import { Router } from 'express';
import User from '../models/User.js';
import { verifyRequestedIdentity, sendIdentityError } from '../middleware/accountIdentity.js';
import { verifiedSelfBalanceFilter, selfBalanceMatchesSelectedAccount } from '../utils/selfBalanceIdentity.js';
import { resolveAccountBalance } from '../utils/userUtils.js';
import {
  ARENA_SIGNATURE_DEFAULT_ID as DEFAULT_ID,
  ARENA_SIGNATURE_SKUS, isArenaSignatureSetId
} from '../../webapp/src/config/arenaSignatureCommerce.js';

const inventoryPath = 'arenaSignatureInventory';
const ownedPath = inventoryPath + '.ownedSetIds';
const selectedPath = inventoryPath + '.selectedSetId';
const selectionFields = 'accountId isBanned ' + inventoryPath;
const fields = 'accountId balance isBanned transactions.amount transactions.transactionId transactions.category ' + inventoryPath;
const fail = (res, error, status = 409) => res.status(status).json({ error });

export function approvedArenaSignatureOffers(enabled, rawPrices, walletCutover) {
  if (enabled !== 'true' || walletCutover !== 'verified' || typeof rawPrices !== 'string') return [];
  try {
    const prices = JSON.parse(rawPrices);
    if (!prices || Array.isArray(prices) || typeof prices !== 'object' ||
        Object.keys(prices).length !== ARENA_SIGNATURE_SKUS.length - 1) return [];
    const premium = ARENA_SIGNATURE_SKUS.filter(({id}) => id !== DEFAULT_ID);
    if (!premium.every(({id}) => Object.hasOwn(prices, id) &&
        Number.isSafeInteger(prices[id]) && prices[id] > 0)) return [];
    return ARENA_SIGNATURE_SKUS.map(({id, label}) => ({ id, label, priceTPG: id === DEFAULT_ID ? 0 : prices[id] }));
  } catch {
    return [];
  }
}

function selectionStatement(user) {
  const inv = user.arenaSignatureInventory;
  const ownedSetIds = [...new Set([DEFAULT_ID, ...(Array.isArray(inv?.ownedSetIds)
    ? inv.ownedSetIds.filter(isArenaSignatureSetId)
    : [])])];
  const equipped = ownedSetIds.includes(inv?.selectedSetId);
  return {
    accountId: user.accountId,
    ownedSetIds,
    selectedSetId: equipped ? inv.selectedSetId : DEFAULT_ID,
    selectionMode: equipped ? 'signature' : 'legacy'
  };
}

const statement = user => ({ ...selectionStatement(user), balanceTPG: resolveAccountBalance(user) });

const receiptId = (account, key) => 'arena-signature-' + createHash('sha256')
  .update(JSON.stringify([account, key])).digest('hex');

export function arenaSignatureStore({
  users = User,
  verify = verifyRequestedIdentity,
  offers = () => approvedArenaSignatureOffers(
    process.env.ARENA_SIGNATURE_COMMERCE_ENABLED,
    process.env.ARENA_SIGNATURE_TPG_PRICES,
    process.env.ARENA_SIGNATURE_WALLET_ATOMIC_CUTOVER
  )
} = {}) {
  const router = Router();
  router.get('/catalog', (_req, res) => {
    res.set('Cache-Control', 'no-store');
    const items = offers();
    res.json({ enabled: items.length > 0, items });
  });
  router.use(async (req, res, next) => {
    res.set('Cache-Control', 'private, no-store');
    let claims;
    try { claims = await verify(req); } catch (error) { return sendIdentityError(res, error); }
    const identity = verifiedSelfBalanceFilter(claims);
    if (!identity) return sendIdentityError(res);
    try {
      const user = await users.findOne(identity).select(req.path === '/selection' ? selectionFields : fields).lean();
      if (!user) return fail(res, 'account_not_found', 404);
      if (user.isBanned) return fail(res, 'forbidden', 403);
      if (!user.accountId || !selfBalanceMatchesSelectedAccount(user, req.get('x-tpc-account-id')) ||
          (req.method !== 'GET' && req.body?.accountId !== user.accountId)) return fail(res, 'account_mismatch');
      res.locals.arenaUser = user;
      res.locals.arenaOwner = { ...identity, _id: user._id, accountId: user.accountId, isBanned: { $ne: true } };
      next();
    } catch (error) { next(error); }
  });
  router.get('/selection', (_req, res) => res.json(selectionStatement(res.locals.arenaUser)));
  router.get('/inventory', (_req, res) => res.json(statement(res.locals.arenaUser)));
  router.post('/equip', async (req, res, next) => {
    const itemId = req.body?.itemId;
    if (!isArenaSignatureSetId(itemId)) return fail(res, 'unknown_set', 400);
    const { arenaUser: user, arenaOwner: owner } = res.locals;
    if (!statement(user).ownedSetIds.includes(itemId)) return fail(res, 'not_owned', 403);
    try {
      const matched = itemId === DEFAULT_ID ? owner : { ...owner, [ownedPath]: itemId };
      const saved = await users.findOneAndUpdate(matched, { $set: { [selectedPath]: itemId } }, { new: true })
        .select(fields).lean();
      return saved ? res.json(statement(saved)) : fail(res, 'inventory_changed');
    } catch (error) { next(error); }
  });
  router.post('/checkout', async (req, res, next) => {
    const { itemId, expectedPrice, idempotencyKey } = req.body || {};
    if (!isArenaSignatureSetId(itemId) || itemId === DEFAULT_ID ||
        typeof idempotencyKey !== 'string' || !/^[a-zA-Z0-9_-]{16,80}$/.test(idempotencyKey))
      return fail(res, 'invalid_order', 400);
    const { arenaUser: user, arenaOwner: owner } = res.locals;
    const txid = receiptId(user.accountId, idempotencyKey);
    function replay(account) {
      const receipt = account.transactions?.find(t => t.transactionId === txid);
      if (!receipt) return false;
      if (receipt.category !== itemId) fail(res, 'key_conflict');
      else res.json({ ...statement(account), receiptId: txid });
      return true;
    }
    try {
      if (replay(user)) return;
      const offer = offers().find(item => item.id === itemId);
      if (!offer || !Number.isSafeInteger(offer.priceTPG) || offer.priceTPG <= 0)
        return fail(res, 'store_unavailable', 503);
      if (expectedPrice !== offer.priceTPG) return fail(res, 'price_changed');
      const { ownedSetIds, balanceTPG } = statement(user);
      if (ownedSetIds.includes(itemId)) return fail(res, 'already_owned');
      if (!Number.isFinite(balanceTPG) || balanceTPG < offer.priceTPG)
        return fail(res, 'insufficient_balance');
      const filter = {
        ...owner,
        balance: user.balance ?? null,
        [ownedPath]: { $ne: itemId },
        'transactions.transactionId': { $ne: txid },
        $expr: { $eq: [{ $size: { $ifNull: ['$transactions', []] } }, user.transactions?.length ?? 0] }
      };
      const change = {
        $set: { balance: balanceTPG - offer.priceTPG },
        $addToSet: { [ownedPath]: itemId },
        $push: { transactions: {
          transactionId: txid,
          game: 'arena-signature', amount: -offer.priceTPG, token: 'TPG',
          status: 'delivered', date: new Date(), type: 'storefront',
          detail: 'TonPlayGram Arena Signature · ' + offer.label, category: itemId,
          items: [JSON.stringify({ slug: 'arena-signature', type: 'furnitureSet', optionId: itemId, price: offer.priceTPG })]
        } }
      };
      const saved = await users.findOneAndUpdate(filter, change, { new: true }).select(fields).lean();
      if (saved) return res.json({ ...statement(saved), receiptId: txid });
      const latest = await users.findOne(owner).select(fields).lean();
      if (latest && replay(latest)) return;
      if (latest && statement(latest).ownedSetIds.includes(itemId)) return fail(res, 'already_owned');
      return fail(res, 'wallet_changed');
    } catch (error) { next(error); }
  });
  return router;
}
