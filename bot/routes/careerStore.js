import { createHash } from 'node:crypto';
import { Router } from 'express';
import User from '../models/User.js';
import {
  verifyRequestedIdentity,
  sendIdentityError
} from '../middleware/accountIdentity.js';
import {
  verifiedSelfBalanceFilter,
  selfBalanceMatchesSelectedAccount
} from '../utils/selfBalanceIdentity.js';
import { resolveAccountBalance } from '../utils/userUtils.js';
import { CAREER_PRODUCTS } from '../../webapp/src/games/tiranastreets-november/careerProducts.mjs';
import { CITY_PRODUCTS } from '../../webapp/src/games/tiranastreets-november/cityProducts.mjs';

const fields =
  'accountId balance isBanned transactions.amount transactions.transactionId transactions.category tiranaStreetsInventory tiranaCityBusinesses';
const ownedPath = 'tiranaStreetsInventory.ownedWeaponIds';
const pendingPath = 'tiranaStreetsInventory.pendingPack';
const keyPattern = /^[a-zA-Z0-9_-]{16,80}$/;
const receiptId = (account, key) =>
  'career-' +
  createHash('sha256')
    .update(JSON.stringify([account, key]))
    .digest('hex');
const fail = (res, error, status = 409) => res.status(status).json({ error });

function statement(user) {
  const inv = user.tiranaStreetsInventory;
  const ids = Array.isArray(inv?.ownedWeaponIds) ? inv.ownedWeaponIds : [];
  const cityBusinesses = {};
  for (const { district, level } of CITY_PRODUCTS.values()) {
    if (user.tiranaCityBusinesses?.[district] === level) cityBusinesses[district] = level;
  }
  return {
    accountId: user.accountId,
    balanceTPG: resolveAccountBalance(user),
    ownedWeaponIds: ids.filter((id) => CAREER_PRODUCTS.has('tirana-' + id)),
    cityBusinesses,
    pendingPack: inv?.pendingPack || null
  };
}

// One Mongo document owns the wallet, debit receipt, unlocks and any pack
// awaiting a durable Career checkpoint. No client price or balance is trusted.
export function careerStore({
  users = User,
  verify = verifyRequestedIdentity
} = {}) {
  const router = Router();
  router.use(async (req, res, next) => {
    res.set('Cache-Control', 'private, no-store');
    let claims;
    try {
      claims = await verify(req);
    } catch (error) {
      return sendIdentityError(res, error);
    }
    const identity = verifiedSelfBalanceFilter(claims);
    if (!identity) return sendIdentityError(res);
    try {
      const user = await users.findOne(identity).select(fields).lean();
      if (!user) return fail(res, 'account_not_found', 404);
      if (user.isBanned) return fail(res, 'forbidden', 403);
      if (
        !user.accountId ||
        !selfBalanceMatchesSelectedAccount(user, req.get('x-tpc-account-id')) ||
        (req.method !== 'GET' && req.body?.accountId !== user.accountId)
      )
        return fail(res, 'account_mismatch');
      res.locals.careerUser = user;
      res.locals.owner = {
        ...identity,
        _id: user._id,
        accountId: user.accountId,
        isBanned: { $ne: true }
      };
      next();
    } catch (error) {
      next(error);
    }
  });
  router.get('/inventory', (_req, res) =>
    res.json(statement(res.locals.careerUser))
  );
  router.post('/checkout', async (req, res, next) => {
    const { itemId, expectedPrice, idempotencyKey } = req.body || {};
    const city = CITY_PRODUCTS.get(itemId);
    const offer = city || CAREER_PRODUCTS.get(itemId);
    if (
      !offer ||
      typeof idempotencyKey !== 'string' ||
      !keyPattern.test(idempotencyKey) ||
      !Number.isSafeInteger(offer.priceTPG) ||
      offer.priceTPG < 0
    )
      return fail(res, 'invalid_order', 400);
    const { owner, careerUser: user } = res.locals;
    const txid = receiptId(user.accountId, idempotencyKey);
    function replay(account) {
      const receipt = account.transactions?.find(
        (t) => t.transactionId === txid
      );
      if (!receipt) return false;
      if (receipt.category !== offer.id) fail(res, 'key_conflict');
      else res.json({ ...statement(account), receiptId: txid });
      return true;
    }
    try {
      if (replay(user)) return;
      if (expectedPrice !== offer.priceTPG) return fail(res, 'price_changed');
      const { ownedWeaponIds, balanceTPG, pendingPack, cityBusinesses } = statement(user);
      if (city) {
        const current = cityBusinesses[city.district] || 0;
        if (current >= city.level) return fail(res, 'already_owned');
        if (current + 1 !== city.level) return fail(res, 'level_required');
      } else if (!offer.rounds && ownedWeaponIds.includes(offer.weaponId))
        return fail(res, 'already_owned');
      if (offer.rounds && pendingPack) return fail(res, 'pack_pending');
      if (!Number.isFinite(balanceTPG) || balanceTPG < offer.priceTPG)
        return fail(res, 'insufficient_balance');
      const tx = {
        transactionId: txid,
        game: 'tiranastreets',
        amount: -offer.priceTPG,
        token: 'TPG',
        status: 'delivered',
        date: new Date(),
        type: 'storefront',
        detail: 'Tirana 27 · Career · ' + (city ? city.id : offer.rounds ? 'Refill' : 'Unlock'),
        category: itemId,
        items: [
          JSON.stringify({
            slug: 'tiranastreets',
            type: city ? 'city' : offer.rounds ? 'refill' : 'unlock',
            optionId: itemId,
            price: offer.priceTPG
          })
        ]
      };
      // Compare the persisted balance and ledger used to resolve legacy balances.
      // Simultaneous purchases and other wallet mutations must not overwrite one another.
      const filter = {
        ...owner,
        balance: user.balance ?? null,
        'transactions.transactionId': { $ne: txid },
        $expr: {
          $eq: [
            { $size: { $ifNull: ['$transactions', []] } },
            user.transactions?.length ?? 0
          ]
        }
      };
      const change = {
        $set: { balance: balanceTPG - offer.priceTPG },
        $push: { transactions: tx }
      };
      if (city) {
        // Both the path and next level come exclusively from the shared catalog.
        const path = 'tiranaCityBusinesses.' + city.district;
        filter[path] = city.level === 1 ? null : city.level - 1;
        change.$set[path] = city.level;
      } else if (offer.rounds) {
        filter[pendingPath] = null;
        change.$set[pendingPath] = {
          receiptId: txid,
          weaponId: offer.weaponId,
          rounds: offer.rounds
        };
      } else {
        filter[ownedPath] = { $ne: offer.weaponId };
        change.$addToSet = { [ownedPath]: offer.weaponId };
      }
      const saved = await users
        .findOneAndUpdate(filter, change, { new: true })
        .select(fields)
        .lean();
      if (saved) return res.json({ ...statement(saved), receiptId: txid });
      const latest = await users.findOne(owner).select(fields).lean();
      if (latest && replay(latest)) return;
      return fail(res, 'wallet_changed');
    } catch (error) {
      next(error);
    }
  });
  router.post('/received', async (req, res, next) => {
    const receipt = req.body?.receiptId;
    if (typeof receipt !== 'string' || !/^career-[0-9a-f]{64}$/.test(receipt))
      return fail(res, 'invalid_receipt', 400);
    try {
      // A retry of an old acknowledgement can never consume the next pack.
      await users.updateOne(
        { ...res.locals.owner, [pendingPath + '.receiptId']: receipt },
        { $unset: { [pendingPath]: 1 } }
      );
      res.json({ received: true });
    } catch (error) {
      next(error);
    }
  });
  return router;
}
