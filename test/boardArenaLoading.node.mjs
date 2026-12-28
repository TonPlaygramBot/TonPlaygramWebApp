import { releaseBoardSurfaceFinish } from '../webapp/src/utils/boardSurfaceFinish.js';
import { releaseLudoGlaze } from '../webapp/src/utils/ludoPremiumBoardSurface.ts';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { parse } from '@babel/parser';
import * as THREE from '../webapp/node_modules/three/build/three.module.js';

const game = name => readFileSync(new URL(`../webapp/src/pages/Games/${name}BattleRoyal.jsx`, import.meta.url), 'utf8');
const ludo = game('Ludo');
const chess = game('Chess');
const definitions = parse(ludo, { sourceType: 'module', plugins: ['jsx'] }).program.body;

// Exercise the shipped Three.js closures with controlled downloads.
function evaluate(code, scope) {
  return Function(...Object.keys(scope), code)(...Object.values(scope));
}

function ludoFunction(name, scope = {}) {
  const node = definitions.find(entry => entry.type === 'FunctionDeclaration' && entry.id.name === name);
  return evaluate(`return (${ludo.slice(node.start, node.end)})`, { THREE, ...scope });
}

function block(source, start, end) {
  const a = source.indexOf(start);
  const b = source.indexOf(end, a);
  assert.ok(a >= 0 && b > a);
  return source.slice(a, b);
}

test('Ludo starts all distinct avatars immediately, shares duplicate models and retries failed seats', async () => {
  const requests = [];
  const options = ['local', 'guest', 'ai'].map(id => ({ id, preserveMaterials: true, modelUrls: [id] }));
  const loader = {
    setCrossOrigin() {},
    loadAsync(id) {
      const task = Promise.withResolvers();
      requests.push({ id, ...task });
      return task.promise;
    }
  };
  const prepared = [];
  const loadSeatedHumanTemplate = ludoFunction('loadSeatedHumanTemplate', {
    TURI_CHARACTER: options[0],
    prepareCareerTuri(model) { prepared.push(model); return model; },
    HUMAN_CHARACTER_OPTIONS: options, seatedHumanTemplatePromiseById: new Map(),
    createConfiguredGLTFLoader: () => loader, applyModelQualityToObject() {},
    fetchBuffer: async () => { throw Error('offline'); }
  });
  const load = ludoFunction('loadLudoSeats', {
    loadSeatedHumanTemplate, HUMAN_CHARACTER_OPTIONS: options, console: { warn() {} }
  });
  const first = load({}, [0, 1, 1, 2], () => false);
  assert.deepEqual(requests.map(r => r.id), ['local', 'guest', 'ai']);
  const local = new THREE.Group(), guest = new THREE.Group();
  requests[2].reject(Error('temporary error'));
  requests[1].resolve({ scene: guest });
  requests[0].resolve({ scene: local });
  const seats = await first;
  assert.deepEqual(seats, [local, guest, guest, local]);
  assert.deepEqual(prepared, [local, local]);
  const retry = load({}, [2], () => true);
  assert.equal(requests.length, 4);
  requests[3].reject(Error('left scene'));
  assert.deepEqual(await retry, [null]);
});

test('Ludo appearance swap waits for a quiet frame and keeps turn, roll, selection and online position', () => {
  const apply = ludoFunction('applyPendingBoardSkin', {
    setTokenHighlight: ludoFunction('setTokenHighlight', { TOKEN_SELECTION_SCALE: 1.08 }),
    disposeBoardGroup: ludoFunction('disposeBoardGroup', { releaseBoardSurfaceFinish, releaseLudoGlaze })
  });
  const table = new THREE.Group(), previous = new THREE.Group(), next = new THREE.Group();
  table.add(previous);
  previous.position.y = 3;
  previous.rotation.y = 0.42;
  previous.scale.setScalar(2.6);
  const token = new THREE.Group(), die = new THREE.Mesh(), skin = new THREE.Group(), extraDie = new THREE.Mesh();
  previous.add(token, die);
  next.add(skin, extraDie);
  token.position.set(0.42, 0.1, -0.14);
  token.userData.isSelectable = true;
  const disposed = [];
  for (const item of [die, extraDie]) item.geometry.addEventListener('dispose', () => disposed.push(item));
  const arena = { boardGroup: previous, tableInfo: { group: table },
    pendingBoardSkin: { group: next, data: { tokens: [[skin]], dice: extraDie, turnIndicator: new THREE.Mesh() } } };
  const state = { progress: [[18]], turn: 1, onlineRevision: 9, onlinePendingRoll: 3, tokens: [[token]], animation: {} };
  assert.equal(apply(arena, state, die, false), false);
  state.animation = null;
  die.userData.isRolling = true;
  assert.equal(apply(arena, state, die, false), false);
  die.userData.isRolling = false;
  assert.equal(apply(arena, state, die, true), false);
  assert.equal(previous.parent, table);
  assert.equal(apply(arena, state, die, false), true);
  assert.equal(apply(arena, state, die, false), false);
  assert.equal(next.parent, table);
  assert.equal(previous.parent, null);
  assert.equal(die.parent, next);
  assert.deepEqual(disposed, [extraDie]);
  assert.ok(next.position.equals(previous.position) && next.scale.equals(previous.scale) && next.quaternion.equals(previous.quaternion));
  assert.ok(skin.position.equals(token.position) && skin.userData.isSelectable);
  assert.equal(state.tokens[0][0], skin);
  assert.deepEqual([state.progress[0][0], state.turn, state.onlineRevision, state.onlinePendingRoll], [18, 1, 9, 3]);
});

test('Chess keeps the board visible during a change and discards a superseded table', async () => {
  const request = Promise.withResolvers();
  const previous = new THREE.Group(), board = new THREE.Group();
  previous.add(board);
  const arena = { tableInfo: { group: previous }, boardGroup: board };
  const swap = block(chess, 'const rebuildTable = async () =>', 'if (themeChanged || shapeChanged');
  const rebuild = evaluate(`${swap}return rebuildTable;`, {
    arena, buildTableFromTheme: () => request.promise, isCurrentAppearance: () => false,
    tableTheme: {}, COFFEE_TABLE_01_REFERENCE_RADIUS: 1, shapeTableHeight: 1,
    woodOption: {}, clothOption: {}, baseOption: {}, shapeOption: {}, rotationY: 0
  });
  const pending = rebuild();
  assert.equal(board.parent, previous);
  let disposed = 0;
  request.resolve({ dispose() { disposed++; } });
  await pending;
  assert.equal(disposed, 1);
  assert.equal(board.parent, previous);
});

test('Chess releases only its own debug scene on exit', () => {
  const release = block(chess, 'if (renderer && window.__CHESS_DEBUG__', 'controls?.dispose()');
  const renderer = {}, window = { __CHESS_DEBUG__: { renderer } };
  evaluate(release, { window, renderer: {} });
  assert.equal(window.__CHESS_DEBUG__.renderer, renderer);
  evaluate(release, { window, renderer });
  assert.ok(!('__CHESS_DEBUG__' in window));
});

test('Ludo keeps the active scene during a table download and ignores an older late response', async () => {
  const oldGroup = new THREE.Group(), board = new THREE.Group();
  const arena = { boardGroup: board, arenaGroup: new THREE.Group(),
    tableInfo: { group: oldGroup, dispose() { assert.notEqual(board.parent, oldGroup); oldGroup.removeFromParent(); } } };
  arena.arenaGroup.add(oldGroup);
  oldGroup.add(board);
  const first = Promise.withResolvers(), second = Promise.withResolvers();
  const stale = new THREE.Group(), latest = new THREE.Group();
  const discarded = [];
  const body = block(ludo, 'const rebuildTable = useCallback(', 'const rebuildChairs = useCallback(');
  const rebuild = evaluate(body + 'return rebuildTable', {
    THREE, useCallback: fn => fn, arenaRef: { current: arena }, rendererRef: { current: {} },
    textureLoaderRef: {}, maxAnisotropyRef: {}, fallbackTextureRef: {}, textureCacheRef: {},
    textureResolutionStack: [], tableBuildTokenRef: { current: 0 }, DEFAULT_CLOTH_OPTION: {},
    TABLE_HEIGHT: 2, BOARD_GROUP_SURFACE_OFFSET: 0, stripTableBase() {}, groundArenaToFloor() {},
    updateTokenSurfaceOffset() {}, applyBoardGroupScale() {},
    refitLudoLocalChair() {},
    buildLudoArenaTable: async (parent, renderer, theme) => {
      const group = await (theme.id === 'first' ? first.promise : second.promise);
      parent.add(group);
      return { group, surfaceY: 2, radius: 5, dispose() { group.removeFromParent(); discarded.push(group); } };
    }
  });
  const select = id => rebuild({ source: 'polyhaven', assetId: id, id }, null);
  const a = select('first'), b = select('second');
  assert.equal(board.parent, oldGroup);
  second.resolve(latest);
  const result = await b;
  assert.equal(board.parent, result.group);
  assert.equal(oldGroup.parent, null);
  first.resolve(stale);
  assert.equal(await a, null);
  assert.deepEqual(discarded, [stale]);
  assert.equal(arena.tableThemeId, 'second');
  assert.equal(arena.arenaGroup.children.length, 1);
});
