import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import * as THREE from '../webapp/node_modules/three/build/three.module.js';
import {
  createMurlanStyleTable, DEFAULT_TABLE_CLOTH_OPTION, TABLE_SHAPE_OPTIONS
} from '../webapp/src/utils/murlanTable.js';

const readGame = (name) => readFile(new URL(
  '../webapp/src/pages/Games/' + name + 'Arena.jsx', import.meta.url
), 'utf8');
const murlan = await readGame('MurlanRoyale');
const texas = await readGame('TexasHoldem');

for (const [name, source] of [['Murlan', murlan], ['Texas Hold’em', texas]]) {
  test(name + ' has one local arena per scene and no pending lighting requests on exit', () => {
    assert.doesNotMatch(source, /RGBELoader|EXRLoader|\.hdr\b|\.exr\b|hdri/i);
    const match = source.match(/installTonPlayGramArena\(scene, renderer,/g);
    assert.equal(match?.length, 1);
    const install = source.indexOf(match[0]);
    const cleanup = source.indexOf('return () => {', install);
    const release = source.slice(cleanup).search(/venue\??\.dispose\(\)/);
    assert.ok(cleanup > install);
    assert.ok(release > 0 && release < source.slice(cleanup).search(/renderer\??\.dispose\??\.?\(\)/));
    assert.match(source, /venue\??\.cheer\(\)/);
  });
}

test('Murlan replaces a local table and releases an invalidated build without touching the next venue', async () => {
  const start = murlan.indexOf('  const rebuildTable = useCallback(');
  const end = murlan.indexOf('  const rebuildChairs = useCallback(', start);
  assert.ok(start >= 0 && end > start);
  const transforms = murlan.slice(murlan.indexOf('function groundObjectToY('), murlan.indexOf('function fitModelToHeight('));
  const arena = new THREE.Group();
  const store = { current: { arena, renderer: {} } };
  const generation = { current: 0 };
  const released = [];
  const cleanup = murlan.slice(murlan.indexOf('    setup().catch('));
  assert.match(cleanup, /\+\+tableBuildTokenRef\.current/);
  assert.match(cleanup, /store\.tableInfo\.dispose\?\.\(\)/);
  const create = new Function(
    'useCallback', 'threeStateRef', 'tableBuildTokenRef', 'THREE', 'createMurlanStyleTable',
    'const activeTextureResolutionOrder = [], TABLE_RADIUS = 2, TABLE_SIDE_TRIM_SCALE = 1, TABLE_HEIGHT = .73, ' +
    'ARENA_GROUND_Y = 0, CARD_SURFACE_OFFSET = .02, TABLE_CARD_AREA_FORWARD_SHIFT = .4, ' +
    'DISCARD_PILE_OFFSET = new THREE.Vector3();\n' +
    transforms + murlan.slice(start, end) + '\nreturn rebuildTable;'
  );
  const build = create(fn => fn, store, generation, THREE, options => {
    const table = createMurlanStyleTable({ ...options, textures: false });
    table.materials.surfaceMat.addEventListener('dispose', () => released.push(table.group));
    return table;
  });
  const rebuild = () => build({ source: 'polyhaven', id: 'saved-table' }, {}, DEFAULT_TABLE_CLOTH_OPTION, TABLE_SHAPE_OPTIONS[0]);
  const first = await rebuild();
  const second = await rebuild();
  assert.deepEqual(arena.children, [second.group]);
  assert.deepEqual(released, [first.group]);
  assert.equal(store.current.tableInfo, second);
  // Scene construction is synchronous. Invalidate at attachment, before
  // the table can be registered in the replacement scene's state.
  arena.addEventListener('childadded', () => {
    generation.current++;
    store.current = { arena: new THREE.Group(), renderer: {} };
  });
  assert.equal(await rebuild(), null);
  assert.equal(arena.children.length, 0);
  assert.equal(released.length, 3);
  assert.equal(new Set(released).size, 3);
  assert.equal(store.current.tableInfo, undefined);
  assert.equal(store.current.arena.children.length, 0);
});

test('late Murlan chair completion releases its template after teardown', async () => {
  const start = murlan.indexOf('      const chairBuild = await buildChairTemplate(stoolTheme, renderer,');
  const end = murlan.indexOf('      const chairTemplate = chairBuild.chairTemplate;', start);
  assert.ok(start >= 0 && end > start);
  const run = new Function('buildChairTemplate', 'disposeObjectResources',
    'let disposed = false; const stoolTheme = {}, renderer = {}, textureLoader = {}, maxAnisotropy = 1, ' +
    'fallbackTexture = {}, threeStateRef = {current:{}}, activeTextureResolutionOrder = [];\n' +
    'const pending = (async () => {\n' + murlan.slice(start, end) +
    '\nthrow Error("stale scene"); })(); disposed = true; return pending;'
  );
  const released = [];
  const chair = new THREE.Group();
  await run(async () => ({ chairTemplate: chair }), model => released.push(model));
  assert.deepEqual(released, [chair]);
});

test('late Texas chair completion releases the model without rebuilding the previous scene', async () => {
  const start = texas.indexOf('      const chairBuild = await buildChairTemplate(initialChair, renderer);');
  const end = texas.indexOf('      const chairTemplate = chairBuild.chairTemplate;',start);
  assert.ok(start >= 0 && end > start);
  const run = new Function('buildChairTemplate', 'disposeObjectResources', 'initialChair', 'renderer',
    'return (async () => { const disposed = true;\n'+texas.slice(start,end)+'\nthrow Error("stale scene"); })();');
  const released = [];
  const chair = {};
  await run(async()=>({chairTemplate:chair}), obj=>released.push(obj), {}, {});
  assert.deepEqual(released,[chair]);
});
