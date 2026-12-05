import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

const assetUrl = new URL('../webapp/public/domino-royal-game.js', import.meta.url);

test('Domino runtime can initialize again from the same module after a graphics failure', async () => {
  // Strip only browser-served static imports. The application startup below is the
  // actual engine; its renderer dependency is injected to simulate unavailable WebGL.
  const source = (await readFile(assetUrl, 'utf8'))
    .replace(/^import .*;\n/gm, '')
    .replace('export function startDominoRoyal()', 'function startDominoRoyal()');
  let attempts = 0;
  const app = { innerHTML: '' };
  const deniedRenderer = class { constructor() { attempts++; throw new Error('WebGL denied'); } };
  const three = new Proxy({
    WebGLRenderer: deniedRenderer,
    MathUtils: { clamp: (n, floor, ceiling) => Math.max(floor, Math.min(ceiling, n)) }
  }, { get: (obj, key) => obj[key] ?? class {} });
  const load = new Function('window', 'document', 'THREE', 'console', source + '\nreturn startDominoRoyal;');
  const start = load(
    { location: { search: '' }, matchMedia: () => ({ matches: false }) },
    { getElementById: () => app },
    three,
    { warn() {}, error() {} }
  );
  assert.equal(attempts, 0);
  for (let mount = 0; mount < 2; mount++) {
    app.innerHTML = '';
    assert.throws(start, /WebGL denied/);
    assert.equal(attempts, (mount + 1) * 3);
    assert.match(app.innerHTML, /Unable to initialize 3D graphics/);
  }
});
