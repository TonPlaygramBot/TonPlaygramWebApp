import accountRouter from '../bot/routes/account.js';
import User from '../bot/models/User.js';
import { createMemoryUser, deleteMemoryUser, findMemoryUser } from '../bot/utils/memoryUserStore.js';
import router, { applyStoreItemDelivery, includesRetiredEnvironment } from '../bot/routes/store.js';

jest.mock('../bot/bot.js', () => ({}));

describe('applyStoreItemDelivery', () => {
  test('delivers Pool, Snooker, and Air Hockey unlocks and tracks unsupported items', () => {
    const user = {
      poolRoyalInventory: { tableFinish: ['classic_green'] },
      snookerRoyalInventory: { cueStyle: ['stock'] },
      airHockeyInventory: { field: ['bust-marble'] }
    };

    const result = applyStoreItemDelivery(user, [
      { slug: 'poolroyale', type: 'tableFinish', optionId: 'neo_carbon' },
      { slug: 'snookerroyale', type: 'cueStyle', optionId: 'pro_black' },
      { slug: 'airhockey', type: 'table', optionId: 'ice_blue' }
    ]);

    expect(result.pool).toHaveLength(1);
    expect(result.snooker).toHaveLength(1);
    expect(result.airHockey).toHaveLength(1);
    expect(result.unsupported).toHaveLength(0);
    expect(user.poolRoyalInventory.tableFinish).toEqual(
      expect.arrayContaining(['classic_green', 'neo_carbon'])
    );
    expect(user.snookerRoyalInventory.cueStyle).toEqual(
      expect.arrayContaining(['stock', 'pro_black'])
    );
    expect(user.airHockeyInventory.table).toContain('ice_blue');
  });

  test('does not duplicate already owned items', () => {
    const user = {
      poolRoyalInventory: { tableFinish: ['neo_carbon'] },
      snookerRoyalInventory: { cueStyle: [] }
    };

    const result = applyStoreItemDelivery(user, [
      { slug: 'poolroyale', type: 'tableFinish', optionId: 'neo_carbon' }
    ]);

    expect(result.pool).toHaveLength(0);
    expect(user.poolRoyalInventory.tableFinish).toContain('neo_carbon');
    expect(user.poolRoyalInventory.tableFinish.filter((entry) => entry === 'neo_carbon')).toHaveLength(1);
  });
});

test('rejects old rooms even when bundled with a valid item, preserving prior receipts', () => {
  const item = { slug: 'poolroyale', type: 'tableFinish', optionId: 'neo_carbon' };
  const old = { slug: 'poolroyale', type: 'environmentHdri', optionId: 'musicHall02' };
  expect(includesRetiredEnvironment([item])).toBe(false);
  expect(includesRetiredEnvironment([item, old])).toBe(true);
  expect(includesRetiredEnvironment([{ ...item, optionId: 'custom-hdri:001' }])).toBe(true);
  const user = { poolRoyalInventory: { environmentHdri: [old.optionId] } };
  applyStoreItemDelivery(user, [item]);
  expect(user.poolRoyalInventory.environmentHdri).toContain(old.optionId);
});

test.each(['/purchase', '/purchase-v2'])('%s leaves a stale mixed purchase untouched', async path => {
  const original = process.env.MONGO_URI;
  process.env.MONGO_URI = 'memory';
  const { accountId } = createMemoryUser({ balance: 500 });
  try {
    const route = router.stack.find(layer => layer.route?.path === path).route;
    const purchase = route.stack.at(-1).handle;
    const req = { auth: { accountId }, body: { accountId, bundle: { items: [
      { slug: 'poolroyale', type: 'cueStyle', optionId: 'carbon-matrix', price: 100 },
      { slug: 'poolroyale', type: 'environmentHdri', optionId: 'musicHall02', price: 200 }
    ] } } };
    const res = { status: jest.fn().mockReturnThis(), json: jest.fn() };
    await purchase(req, res);
    expect(res.status).toHaveBeenCalledWith(410);
    expect(findMemoryUser({accountId})).toMatchObject({balance:500, transactions:[]});
    req.body.bundle.items.pop();
    await purchase(req, res);
    const saved = findMemoryUser({accountId});
    expect(saved.balance).toBe(400);
    expect(saved.transactions).toHaveLength(1);
    expect(saved.poolRoyalInventory.cueStyle).toContain('carbon-matrix');
  } finally {
    deleteMemoryUser(accountId);
    if (original === undefined) delete process.env.MONGO_URI;
    else process.env.MONGO_URI = original;
  }
});

test.each(['/purchase', '/purchase-v2'])('%s retires only the old Air Hockey table items before debit', async path => {
  const original = process.env.MONGO_URI;
  process.env.MONGO_URI = 'memory';
  const { accountId } = createMemoryUser({ balance: 500 });
  try {
    const purchase = router.stack.find(layer => layer.route?.path === path).route.stack.at(-1).handle;
    const puck = { slug: 'airhockey', type: 'puck', optionId: 'volt', price: 220 };
    const req = { auth: { accountId }, body: { accountId, bundle: { items: [puck] } } };
    const res = { status: jest.fn().mockReturnThis(), json: jest.fn() };
    for (const type of ['field', 'table', 'tableBase', 'cushionCloth']) {
      req.body.bundle.items = [puck, { slug: 'airhockey', type, optionId: 'retired', price: 100 }];
      res.status.mockClear();
      await purchase(req, res);
      expect(res.status).toHaveBeenCalledWith(410);
      expect(findMemoryUser({ accountId })).toMatchObject({ balance: 500, transactions: [] });
    }
    req.body.bundle.items = [puck];
    await purchase(req, res);
    const saved = findMemoryUser({ accountId });
    expect(saved.balance).toBe(280);
    expect(saved.transactions).toHaveLength(1);
    expect(saved.airHockeyInventory.puck).toEqual(expect.arrayContaining(['carbon', 'volt']));
  } finally {
    deleteMemoryUser(accountId);
    if (original === undefined) delete process.env.MONGO_URI;
    else process.env.MONGO_URI = original;
  }
});

test('/account/store-purchase rejects retired Air Hockey items before changing balance or receipts', async () => {
  const purchase = accountRouter.stack.find(layer => layer.route?.path === '/store-purchase').route.stack.at(-1).handle;
  const accountId = 'fixture-player';
  const receipt = { type: 'storefront', amount: -100 };
  const user = {
    accountId, balance: 500, transactions: [receipt],
    airHockeyInventory: { field: ['legacy-field'] }, save: jest.fn()
  };
  const lookup = jest.spyOn(User, 'findOne').mockResolvedValue(user);
  const puck = { slug: 'airhockey', type: 'puck', optionId: 'volt', price: 220 };
  const req = { auth: { accountId }, body: { fromAccount: accountId, bundle: {} } };
  const res = { status: jest.fn().mockReturnThis(), json: jest.fn() };
  try {
    for (const type of ['field', 'table', 'tableBase', 'cushionCloth']) {
      req.body.bundle.items = [puck, { slug: 'airhockey', type, optionId: 'retired', price: 100 }];
      res.status.mockClear();
      await purchase(req, res);
      expect(res.status).toHaveBeenCalledWith(410);
      expect(user.save).not.toHaveBeenCalled();
      expect(user).toMatchObject({ balance: 500, transactions: [receipt] });
      expect(user.airHockeyInventory).toEqual({ field: ['legacy-field'] });
    }
    req.body.bundle.items = [puck];
    await purchase(req, res);
    expect(user.save).toHaveBeenCalledTimes(1);
    expect(user.balance).toBe(280);
    expect(user.transactions).toHaveLength(2);
    expect(user.airHockeyInventory.puck).toContain('volt');
    expect(user.airHockeyInventory.field).toContain('legacy-field');
  } finally {
    lookup.mockRestore();
  }
});
