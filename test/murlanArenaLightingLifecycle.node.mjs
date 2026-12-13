import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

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

test('late Murlan model completion cannot add a table or trigger a fallback in a replacement venue', async () => {
  // The scene is synchronous now. The table is still an async participant.
  const start = murlan.indexOf('  const rebuildTable = useCallback(');
  const end = murlan.indexOf('  const rebuildChairs = useCallback(', start);
  assert.ok(start >= 0 && end > start);
  const pending = [];
  const released = [];
  const generation = {current:0};
  const create = new Function(
    'useCallback', 'threeStateRef', 'tableBuildTokenRef', 'activeTextureResolutionOrder',
    'createPolyhavenInstance', 'TABLE_MODEL_TARGET_HEIGHT', 'disposeObjectResources',
    'createMurlanStyleTable', murlan.slice(start, end) + '\nreturn rebuildTable;'
  );
  const store = {current:{arena:{add:assert.fail}, renderer:{}}};
  const build = create(
    fn=>fn, store, generation, [], () => new Promise(resolve=>pending.push(resolve)),
    1, model=>released.push(model), assert.fail
  );
  const theme = {source:'polyhaven',assetId:'table'};
  const job = build(theme, {}, {}, {});
  assert.equal(pending.length,1);
  const cleanup = murlan.slice(murlan.indexOf('    setup().catch('));
  assert.match(cleanup,/\+\+tableBuildTokenRef\.current/);
  generation.current++;
  store.current = {arena:{add:assert.fail}, renderer:{}};
  const previousModel = {};
  pending.shift()(previousModel);
  assert.equal(await job,null);
  assert.deepEqual(released,[previousModel]);
  assert.equal(store.current.tableInfo,undefined);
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
