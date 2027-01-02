import { Router } from 'express';
import {careerStore} from './careerStore.js';
import { arenaSignatureStore } from './arenaSignatureStore.js';
import authenticate from '../middleware/auth.js';
import selfTpgBalance from '../middleware/selfTpgBalance.js';
import User from '../models/User.js';
import { ensureTransactionArray, resolveAccountBalance } from '../utils/userUtils.js';
import {
  findMemoryUser,
  saveMemoryUser,
  shouldUseMemoryUserStore
} from '../utils/memoryUserStore.js';
import { POOL_ROYALE_DEFAULT_UNLOCKS } from '../../webapp/src/config/poolRoyaleInventoryConfig.js';
import { SNOOKER_ROYALE_DEFAULT_UNLOCKS } from '../../webapp/src/config/snookerRoyalInventoryConfig.js';
import { AIR_HOCKEY_DEFAULT_UNLOCKS } from '../../webapp/src/config/airHockeyInventoryConfig.js';

const router = Router();


export const BUNDLES = {};

const STORE_INVENTORY_TARGETS = {
  poolroyale: 'pool',
  snookerroyale: 'snooker',
  airhockey: 'airHockey'
};

function copyDefaults(defaults = {}) {
  return Object.entries(defaults).reduce((acc, [key, values]) => {
    acc[key] = Array.isArray(values) ? [...new Set(values.filter(Boolean))] : [];
    return acc;
  }, {});
}

function normalizeInventory(rawInventory, defaults) {
  const normalized = copyDefaults(defaults);
  if (!rawInventory || typeof rawInventory !== 'object') return normalized;
  Object.entries(rawInventory).forEach(([key, value]) => {
    if (!Array.isArray(value)) return;
    normalized[key] = [...new Set([...(normalized[key] || []), ...value.filter(Boolean)])];
  });
  return normalized;
}

// Reject the whole bundle before debit. Cached clients may still display
// the retired rooms, and silently dropping a paid item would overcharge.
export function includesRetiredEnvironment(items) {
  return items.some(item => item?.type === 'environmentHdri' ||
    String(item?.optionId ?? '').startsWith('custom-hdri:'));
}

export function retiredStoreItemError(items) {
  if (includesRetiredEnvironment(items)) {
    return 'Arena environments are included with the game. Please refresh the store.';
  }
  if (items.some(item => item?.slug === 'airhockey' &&
      ['field', 'table', 'tableBase', 'cushionCloth'].includes(item.type))) {
    return 'Air Hockey now uses one 1v1 table. Please refresh the store.';
  }
  return null;
}

export function applyStoreItemDelivery(user, items = []) {
  const poolInventory = normalizeInventory(user.poolRoyalInventory, POOL_ROYALE_DEFAULT_UNLOCKS);
  const snookerInventory = normalizeInventory(user.snookerRoyalInventory, SNOOKER_ROYALE_DEFAULT_UNLOCKS);
  const airHockeyInventory = normalizeInventory(user.airHockeyInventory, AIR_HOCKEY_DEFAULT_UNLOCKS);
  const delivery = {
    pool: [],
    snooker: [],
    airHockey: [],
    unsupported: []
  };

  items.forEach((item) => {
    const target = STORE_INVENTORY_TARGETS[item.slug];
    if (!target || !item.type || !item.optionId) {
      delivery.unsupported.push(item);
      return;
    }

    if (target === 'pool') {
      const current = new Set(poolInventory[item.type] || []);
      const sizeBefore = current.size;
      current.add(item.optionId);
      poolInventory[item.type] = [...current];
      if (current.size !== sizeBefore) delivery.pool.push(item);
      return;
    }

    if (target === 'snooker') {
      const current = new Set(snookerInventory[item.type] || []);
      const sizeBefore = current.size;
      current.add(item.optionId);
      snookerInventory[item.type] = [...current];
      if (current.size !== sizeBefore) delivery.snooker.push(item);
      return;
    }

    const current = new Set(airHockeyInventory[item.type] || []);
    const sizeBefore = current.size;
    current.add(item.optionId);
    airHockeyInventory[item.type] = [...current];
    if (current.size !== sizeBefore) delivery.airHockey.push(item);
  });

  user.poolRoyalInventory = poolInventory;
  user.snookerRoyalInventory = snookerInventory;
  user.airHockeyInventory = airHockeyInventory;

  return {
    ...delivery,
    poolInventory,
    snookerInventory,
    airHockeyInventory
  };
}

function resolveUserBalance(user) {
  return resolveAccountBalance(user);
}

function isPrivileged(req) {
  return req.auth?.apiToken === true;
}

function canAccessUser(req, user) {
  if (isPrivileged(req)) return true;
  if (!user) return false;
  if (user.telegramId && req.auth?.telegramId && user.telegramId === req.auth.telegramId) return true;
  if (user.googleId && req.auth?.googleId && user.googleId === req.auth.googleId) return true;
  if (user.accountId && req.auth?.accountId && user.accountId === req.auth.accountId) return true;
  return !user.telegramId && !user.googleId;
}

async function handleTpcPurchase(req, res) {
  const { accountId, bundle, txHash } = req.body;
  const useMemoryStore = shouldUseMemoryUserStore();
  const findUser = async (query) =>
    useMemoryStore ? findMemoryUser(query) : User.findOne(query);
  const persistUser = async (user) =>
    useMemoryStore ? saveMemoryUser(user) : user.save();

  if (!accountId) {
    return res.status(400).json({ error: 'accountId required' });
  }

  if (txHash) {
    return res.status(400).json({ error: 'GRAM payments are disabled. Use TPG balance only.' });
  }

  const isItemBundle =
    bundle &&
    typeof bundle === 'object' &&
    !Array.isArray(bundle) &&
    Array.isArray(bundle.items);

  if (!isItemBundle) {
    return res.status(400).json({ error: 'items bundle required' });
  }

  const user = await findUser({ accountId });
  if (!user) return res.status(404).json({ error: 'account not found' });
  if (!canAccessUser(req, user)) {
    return res.status(403).json({ error: 'forbidden' });
  }

  const rawItems = bundle.items.filter(Boolean);
  if (!rawItems.length) {
    return res.status(400).json({ error: 'items required' });
  }

  const retiredError = retiredStoreItemError(rawItems);
  if (retiredError) return res.status(410).json({ error: retiredError });

  const items = rawItems.map((item) => ({
    slug: item.slug,
    type: item.type,
    optionId: item.optionId,
    price: Number(item.price) || 0
  }));

  const totalPrice = items.reduce((sum, item) => sum + (Number(item.price) || 0), 0);
  if (!Number.isFinite(totalPrice) || totalPrice < 0) {
    return res.status(400).json({ error: 'invalid bundle total' });
  }

  ensureTransactionArray(user);
  const balance = resolveUserBalance(user);
  if (balance < totalPrice) {
    return res.status(400).json({ error: 'insufficient balance' });
  }

  const txDate = new Date();

  const delivery = applyStoreItemDelivery(user, items);

  user.transactions.push({
    amount: -totalPrice,
    type: 'storefront',
    token: 'TPG',
    status: 'delivered',
    date: txDate,
    detail: 'Storefront purchase',
    items: items.map((item) => JSON.stringify(item))
  });
  user.balance = balance - totalPrice;
  await persistUser(user);

  return res.json({
    balance: user.balance,
    date: txDate,
    paymentToken: 'TPG',
    delivery: {
      pool: delivery.pool.length,
      snooker: delivery.snooker.length,
      airHockey: delivery.airHockey.length,
      unsupported: delivery.unsupported.length
    }
  });
}

// Signed-in player’s existing TonPlayGram balance.
router.get('/tirana-streets/balance', selfTpgBalance);
router.use('/tirana-streets', careerStore());
router.use('/arena-signature', arenaSignatureStore());

router.post('/purchase-v2', authenticate, handleTpcPurchase);

// Legacy route kept as a compatibility alias while clients migrate.
router.post('/purchase', authenticate, handleTpcPurchase);

export default router;
