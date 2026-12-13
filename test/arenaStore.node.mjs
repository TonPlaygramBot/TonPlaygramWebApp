import assert from 'node:assert/strict';
import test from 'node:test';
import { getAirHockeyInventory } from '../webapp/src/utils/airHockeyInventory.js';
import { SHARED_ROOM_RECEIPTS, COMPACT_ROOM_RECEIPTS } from '../webapp/src/config/retiredRoomReceipts.js';

test('all arena games retain their cosmetics without selling or equipping old rooms', async () => {
  const games = ['poolRoyale', 'snookerRoyal', 'airHockey', 'chessBattle', 'dominoRoyal',
    'fourInRow', 'ludoBattle', 'murlan', 'snake', 'texasHoldem'];
  for (const slug of games) {
    const config = await import('../webapp/src/config/' + slug + 'InventoryConfig.js');
    const catalogs = Object.entries(config).filter(([key]) => key.endsWith('_STORE_ITEMS'));
    assert.ok(catalogs.length, slug);
    for (const [name, items] of catalogs) {
      assert.ok(items.length > 0, name);
      assert.ok(!items.some(item => item.type === 'environmentHdri' || item.optionId?.startsWith?.('custom-hdri:')), name);
    }
    for (const [key, slots] of Object.entries(config)) {
      if (key.endsWith('_DEFAULT_LOADOUT')) assert.doesNotMatch(JSON.stringify(slots), /environmentHdri/, key);
    }
  }
  for (const receipt of [...SHARED_ROOM_RECEIPTS, ...COMPACT_ROOM_RECEIPTS]) {
    assert.deepEqual(Object.keys(receipt).sort(), ['id', 'name']);
  }
});

test('reading old inventory keeps bought and custom rooms, including another account', () => {
  const rooms = ['blockyPhotoStudio', 'custom-hdri:guest-123'];
  const original = { user1: { environmentHdri: rooms, puck: ['jade'] }, user2: { goals: ['ghostNet'] } };
  const store = new Map([['airHockeyInventoryByAccount', JSON.stringify(original)]]);
  const previous = globalThis.window;
  try {
    globalThis.window = { localStorage: { getItem: key => store.get(key), setItem: (key, value) => store.set(key, value) } };
    const inventory = getAirHockeyInventory('user1');
    assert.ok(rooms.every(id => inventory.environmentHdri.includes(id)));
    assert.ok(inventory.puck.includes('jade'));
    const result = JSON.parse(store.get('airHockeyInventoryByAccount'));
    assert.deepEqual(result.user2, original.user2);
    assert.deepEqual(result.user1, inventory);
  } finally {
    if (previous === undefined) delete globalThis.window;
    else globalThis.window = previous;
  }
});
