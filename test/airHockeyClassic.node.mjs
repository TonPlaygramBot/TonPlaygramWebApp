import assert from 'node:assert/strict';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { build } from '../webapp/node_modules/esbuild/lib/main.js';

// Include dynamic imports. A hidden actor would still fetch and retain the rig on mobile.
test('the playable Air Hockey route loads the rink and mallets without player rigs', async () => {
  const { metafile } = await build({
    absWorkingDir: fileURLToPath(new URL('../webapp/', import.meta.url)),
    entryPoints: ['src/pages/Games/AirHockey.jsx'],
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
  for (const path of ['AirHockey3D.jsx', 'airHockey/arenaTable.mjs', 'airHockey/collisions.ts', 'airHockey/pointer.mjs']) {
    assert.ok(inputs.includes('src/components/' + path), path);
  }
  assert.deepEqual(inputs.filter(path => /airHockey\/(livePlayers|turiPlayer)\./.test(path)), []);
});
