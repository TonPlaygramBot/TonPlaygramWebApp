import { Router } from 'express';
import authenticate from '../middleware/auth.js';
import selfTpgBalance from '../middleware/selfTpgBalance.js';
import User from '../models/User.js';
import { buildStorefrontWalletUpdate,commitExistingStorefront } from '../utils/storefrontWalletCommit.js';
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
  const load = () => useMemoryStore ? findMemoryUser({accountId}) : User.findOne({accountId}).lean();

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

  const rawItems = bundle.items.filter(Boolean);
  if (!rawItems.length) {
    return res.status(400).json({ error: 'items required' });
  }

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

  try {
    const result=await commitExistingStorefront({load,canAccess:(user)=>canAccessUser(req,user),
      deliver:applyStoreItemDelivery,items,totalPrice,
      commit:async change=>{
        if(useMemoryStore){
          const {row,staged,receipt,next}=change;
          // The test-only in-memory store has no async write between check and save.
          if(findMemoryUser({accountId})!==row)return false;
          saveMemoryUser({...staged,balance:next,transactions:[...(row.transactions??[]),receipt]});
          return true;
        }
        const {filter,update}=buildStorefrontWalletUpdate(change);
        const result=await User.updateOne(filter,update,{runValidators:true});
        return result.modifiedCount===1;
      }});
    return res.status(result.status).json(result.body);
  } catch(error) {
    // A connection failure can contain an ambiguous write outcome; never retry it.
    console.error('Storefront checkout could not confirm a result:',error.name);
    return res.status(503).json({error:'checkout_not_confirmed'});
  }
}

// Signed-in player’s existing TonPlayGram balance. No checkout is enabled here.
router.get('/tirana-streets/balance', selfTpgBalance);

router.post('/purchase-v2', authenticate, handleTpcPurchase);

// Legacy route kept as a compatibility alias while clients migrate.
router.post('/purchase', authenticate, handleTpcPurchase);

export default router;
