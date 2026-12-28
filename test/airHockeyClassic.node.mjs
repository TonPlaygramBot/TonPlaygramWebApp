import assert from 'node:assert/strict';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { build } from '../webapp/node_modules/esbuild/lib/main.js';

// Include dynamic imports. A hidden actor would still fetch and retain the rig on mobile.
test('the playable Air Hockey route loads the rink and mallets without player rigs', async () => {
  const { metafile } = await build({
    absWorkingDir: fileURLToPath(new URL('../webapp/', import.meta.url)),
    entryPoints: ['src/pages/Games/AirHockey.jsx', 'src/pages/Games/AirHockeyLobby.jsx'],
    bundle: true,
    packages: 'external',
    format: 'esm',
    jsx: 'automatic',
    loader: { '.js': 'jsx', '.webp': 'file', '.svg': 'file', '.jpg': 'file', '.png': 'file', '.mp3': 'file' },
    outdir: 'dist',
    write: false,
    metafile: true,
    logLevel: 'silent'
  });
  const inputs = Object.keys(metafile.inputs);
  for (const path of ['AirHockey3D.jsx', 'airHockey/arenaTable.mjs', 'airHockey/arenaCamera.mjs', 'airHockey/rinkSurface.mjs', 'airHockey/collisions.ts', 'airHockey/pointer.mjs']) {
    assert.ok(inputs.includes('src/components/' + path), path);
  }
  assert.deepEqual(inputs.filter(path => /airHockey\/(livePlayers|turiPlayer|[Ee]limination[^.]*)\./.test(path)), []);
});

test('only the working rink cosmetics are listed and saved table receipts survive', async () => {
  const { AIR_HOCKEY_CUSTOMIZATION, AIR_HOCKEY_DEFAULT_LOADOUT, AIR_HOCKEY_STORE_ITEMS } =
    await import('../webapp/src/config/airHockeyInventoryConfig.js');
  const allowed = ['puck', 'mallet', 'goals'];
  assert.deepEqual(Object.keys(AIR_HOCKEY_CUSTOMIZATION), allowed);
  assert.deepEqual(AIR_HOCKEY_DEFAULT_LOADOUT.map(slot => slot.type), allowed);
  assert.deepEqual([...new Set(AIR_HOCKEY_STORE_ITEMS.map(item => item.type))], allowed);
  const { getAirHockeyInventory } = await import('../webapp/src/utils/airHockeyInventory.js');
  const previous = globalThis.window;
  const receipts = { table: ['darkWood'], field: ['bust-onyx'], tableBase: ['openPortal'], cushionCloth: ['blue'] };
  let saved = JSON.stringify({ owner: receipts });
  try {
    globalThis.window = { localStorage: { getItem: () => saved, setItem: (_, data) => { saved = data; } } };
    getAirHockeyInventory('owner');
    for (const [slot, ids] of Object.entries(receipts)) assert.deepEqual(JSON.parse(saved).owner[slot], ids);
  } finally {
    if (previous === undefined) delete globalThis.window;
    else globalThis.window = previous;
  }
});
