import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const source = readFileSync(new URL('../webapp/src/pages/Games/CheckersBattleRoyal.jsx', import.meta.url), 'utf8');
const end = source.indexOf('  }, [appearance, graphicsProfile, rebuildChairs]);');
const start = source.lastIndexOf('  useEffect(() => {', end);
assert.ok(start >= 0 && end > start);
const declarations = source.slice(start, end).replace('  useEffect(() => {', 'return () => {');

function sceneFixture() {
  const scene = {};
  const sceneRef = { current: scene };
  const alignments = [];
  let resolve;
  const pendingChairs = new Promise(done => { resolve = done; });
  const args = {
    sceneRef,
    tableRef: { current: { userData: { selectedTableId: 'table' } } },
    appearance: { tableId: 'table', chairId: 'new-chair' },
    tableLoadRequestRef: { current: 0 },
    rendererRef: { current: {} },
    MURLAN_TABLE_FINISHES: [],
    TABLE_CLOTH_OPTIONS: [],
    activeChairIdRef: { current: 'previous-chair' },
    rebuildChairs: () => pendingChairs,
    alignArenaGroundArtifacts: opts => alignments.push(opts),
    shadowCatcherRef: {},
    venueRef: {},
    gltfBoardRef: {},
    chairsRef: { current: [] },
    CHECKERS_BOARD_THEME_OPTIONS: [],
    boardThemeRef: {},
    proceduralBoardRef: { current: {} }
  };
  const run = new Function(...Object.keys(args), '"use strict";\n' + declarations + '\n};')(...Object.values(args));
  return { run, resolve, alignments, sceneRef };
}

test('Checkers can clean up and re-run appearance effects without crashing', async () => {
  const fixture = sceneFixture();
  const cleanup = fixture.run();
  assert.doesNotThrow(cleanup);
  const secondCleanup = fixture.run();
  fixture.resolve();
  await Promise.resolve();
  assert.equal(fixture.alignments.length, 1, 'only the currently mounted effect may realign the arena');
  assert.doesNotThrow(secondCleanup);
});

test('an obsolete Checkers scene is not touched when its chairs finish loading', async () => {
  const fixture = sceneFixture();
  const cleanup = fixture.run();
  fixture.sceneRef.current = {};
  fixture.resolve();
  await Promise.resolve();
  assert.equal(fixture.alignments.length, 0);
  cleanup();
});
