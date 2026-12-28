import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import { parse } from '@babel/parser';
import * as THREE from '../webapp/node_modules/three/build/three.cjs';
import { resolvePoolRoyalReleasePower } from '../webapp/src/pages/Games/poolRoyaleShotState.js';

// Exercise the functions used by the live JSX, without mounting its WebGL scene.
const source = fs.readFileSync(new URL('../webapp/src/pages/Games/PoolRoyale.jsx', import.meta.url), 'utf8');
const ast = parse(source, { sourceType: 'module', plugins: ['jsx'] });
const nodes = new Map();
function visit(node) {
  if (!node || typeof node !== 'object') return;
  if ((node.type === 'VariableDeclarator' || node.type === 'FunctionDeclaration') &&
      ['keepLocalCueView', 'isHumanReadyForShot', 'processPreparedShot', 'fire', 'displayedPower', 'liveClearance'].includes(node.id?.name)) {
    nodes.set(node.id.name, node.type === 'VariableDeclarator' ? node.init : node);
  }
  for (const value of Object.values(node)) {
    if (Array.isArray(value)) value.forEach(visit);
    else if (value && typeof value === 'object') visit(value);
  }
}
visit(ast);
const load = (name, scope) => {
  const node = nodes.get(name);
  assert.ok(node, `${name} must exist in the live game`);
  return new Function(...Object.keys(scope), `return (${source.slice(node.start, node.end)});`)(...Object.values(scope));
};

function harness({ players = { readyToShoot: false, players: [
  { seat: 'A', state: 'walking' }, { seat: 'B', state: 'idle' }
] }, disposed = false } = {}) {
  if (players) {
    players.actorsLoaded = players.players.length === 2;
    players.addressedFor = seat => players.readyToShoot &&
      players.players.some(player => player.seat === seat && player.state === 'dragging');
  }
  const preparationStates = [];
  const fireCalls = [];
  const timerClears = [];
  const cue = { id: 'cue', active: true, pos: new THREE.Vector2(2, 3), vel: new THREE.Vector2() };
  const objectBall = { id: 'ball_1', active: true, pos: new THREE.Vector2(5, 6), vel: new THREE.Vector2() };
  const balls = [cue, objectBall];
  const scope = {
    aiShoot: { current: () => scope.retries++ }, retries: 0,
    THREE, referencePlayers: players, disposed, cue, balls, inHandDrag: { active: false },
    BALL_R: 1, MIN_SHOT_POWER_TO_FIRE: 0.02, resolvePoolRoyalReleasePower,
    ballsRef: { current: balls },
    frameRef: { current: { activePlayer: 'A', meta: { state: {} } } },
    frameState: { activePlayer: 'A' },
    hudRef: { current: { turn: 1, inHand: false, over: false } },
    shootingRef: { current: false }, cueStrokeStateRef: { current: null },
    pendingImpactRef: { current: null }, shotPreparationRef: { current: null },
    replayPlaybackRef: { current: null },
    aimDirRef: { current: new THREE.Vector2(0.6, 0.8) },
    spinRequestRef: { current: { x: 0.2, y: -0.4 } },
    spinRef: { current: { x: 0, y: 0 } },
    powerRef: { current: 0.08 },
    cueBallPlacedFromHandRef: { current: true }, inHandPlacementModeRef: { current: false },
    breakRollStateRef: { current: 'done' }, timerRef: { current: 123 },
    allowFullTableInHand: () => true,
    allStopped: list => list.every(ball => !ball.active || ball.vel.lengthSq() === 0),
    setShotPreparing: state => preparationStates.push(state),
    setInHandPlacementMode: () => {}, setBreakRollState: () => {},
    clearInterval: value => timerClears.push(value)
  };
  scope.setHud = updater => { scope.hudRef.current = updater(scope.hudRef.current); };
  scope.isHumanReadyForShot = load('isHumanReadyForShot', scope);
  scope.fire = power => fireCalls.push({
    power, aim: scope.aimDirRef.current.toArray(),
    spin: { ...scope.spinRef.current }, requestedSpin: { ...scope.spinRequestRef.current },
    queued: scope.shotPreparationRef.current
  });
  const process = load('processPreparedShot', scope);
  const request = load('fire', scope);
  const prepare = (power = 0.74) => {
    scope.shotPreparationRef.current = {
      power, aim: new THREE.Vector2(0.6, 0.8), spin: { x: 0.2, y: -0.4 },
      seat: 'A', turn: 1, cuePosition: cue.pos.clone()
    };
    return scope.shotPreparationRef.current;
  };
  const ready = () => {
    if (!players) return;
    players.readyToShoot = true;
    const active = players.players.find(player => player.seat === scope.frameRef.current.activePlayer);
    if (active) active.state = 'dragging';
  };
  return { scope, request, process, prepare, ready, preparationStates, fireCalls, timerClears, objectBall };
}

test('live readiness waits for the active player to finish walking and settle into the aiming stance', () => {
  const game = harness();
  assert.equal(game.scope.isHumanReadyForShot(), false);
  game.scope.referencePlayers.readyToShoot = true;
  assert.equal(game.scope.isHumanReadyForShot(), false);
  game.ready();
  assert.equal(game.scope.isHumanReadyForShot(), true);
  game.scope.frameRef.current.activePlayer = 'B';
  assert.equal(game.scope.isHumanReadyForShot(), false);
  game.scope.referencePlayers.players[1].state = 'dragging';
  assert.equal(game.scope.isHumanReadyForShot(), true);
  game.scope.referencePlayers.readyToShoot = false;
  assert.equal(game.scope.isHumanReadyForShot(), false);
});

test('a local release while walking is rejected, never stored, and leaves the timer and aim alone', () => {
  const game = harness();
  const {scope} = game;
  scope.hudRef.current.turn = 0;
  for (const power of [.74, .2, null]) {
    assert.equal(game.request(power), false);
    assert.equal(scope.shotPreparationRef.current, null);
  }
  game.ready();
  game.process();
  assert.deepEqual(game.fireCalls, []);
  assert.deepEqual(game.timerClears, []);
  assert.deepEqual(game.preparationStates, []);
  assert.deepEqual(scope.aimDirRef.current.toArray(), [.6, .8]);
  assert.deepEqual(scope.spinRequestRef.current, { x: .2, y: -.4 });
});

test('a stale slider release cannot schedule a shot for the AI', () => {
  const game = harness();
  assert.equal(game.request(.74), false);
  assert.equal(game.scope.shotPreparationRef.current, null);
});

test('a full-table default placement starts the approach but needs a fresh stroke', () => {
  const game = harness();
  const {scope} = game;
  scope.hudRef.current = { turn: 0, inHand: true };
  scope.frameRef.current.meta.state.ballInHand = true;
  scope.cueBallPlacedFromHandRef.current = false;
  scope.inHandPlacementModeRef.current = true;
  assert.equal(game.request(.7), false);
  assert.equal(scope.cueBallPlacedFromHandRef.current, true);
  assert.equal(scope.inHandPlacementModeRef.current, false);
  assert.equal(scope.shotPreparationRef.current, null);
  game.ready();
  game.process();
  assert.deepEqual(game.fireCalls, []);
});

test('AI preparation captures the plan once before the player is ready', () => {
  const game = harness();
  game.scope.powerRef.current = .74;
  game.request();
  const captured = game.scope.shotPreparationRef.current;
  assert.ok(captured);
  assert.equal(captured.power, 0.74);
  assert.deepEqual(captured.aim.toArray(), [0.6, 0.8]);
  assert.deepEqual(captured.spin, { x: 0.2, y: -0.4 });
  assert.deepEqual(captured.cuePosition.toArray(), [2, 3]);
  assert.equal(captured.seat, 'A');
  assert.deepEqual(game.preparationStates, [true]);
  assert.deepEqual(game.timerClears, [123]);
  game.scope.aimDirRef.current.set(-1, 0);
  game.scope.spinRequestRef.current.x = -0.3;
  game.scope.powerRef.current = .9;
  game.request();
  assert.equal(game.scope.shotPreparationRef.current, captured);
  assert.equal(captured.power, 0.74);
  assert.deepEqual(captured.aim.toArray(), [0.6, 0.8]);
  assert.deepEqual(captured.spin, { x: 0.2, y: -0.4 });
  assert.deepEqual(game.preparationStates, [true]);
});

test('a returning slider cannot unwind the preview before the queued stroke', () => {
  const game = harness();
  game.scope.powerRef.current = .74;
  game.request();
  for (const slider of [.74, .3, .14, 0]) {
    game.scope.powerRef.current = slider;
    game.process();
    const displayedPower = load('displayedPower', game.scope);
    assert.equal(displayedPower, .74);
    const clearance = load('liveClearance', {
      displayedPower, isSettledCue: true, aimDir: game.scope.aimDirRef.current,
      computePullTargetFromPower: power => power * 10,
      applySpinConstraints: (aim, update, options) => options
    });
    assert.equal(clearance.pull, 7.4);
  }
  game.scope.cue.active = false;
  game.process();
  assert.equal(load('displayedPower', game.scope), 0);
  assert.equal(game.fireCalls.length, 0);
});

test('a blocked deferred strike releases its captured power for the retry', () => {
  const game = harness();
  game.scope.powerRef.current = .74;
  game.request();
  game.scope.powerRef.current = 0;
  game.ready();
  const process = load('processPreparedShot', { ...game.scope, fire: () => false });
  process();
  assert.equal(game.scope.shotPreparationRef.current, null);
  assert.equal(load('displayedPower', game.scope), 0);
  assert.deepEqual(game.preparationStates, [true, false]);
});

test('prepared shot waits, restores captured controls and fires exactly once when the human is ready', () => {
  const game = harness();
  game.scope.powerRef.current = .74;
  game.request();
  game.scope.aimDirRef.current.set(-1, 0);
  game.scope.spinRequestRef.current = { x: -0.1, y: 0.3 };
  game.scope.spinRef.current = { x: 0, y: 0 };
  game.scope.powerRef.current = 0.01;
  for (let i = 0; i < 5; i += 1) game.process();
  assert.equal(game.fireCalls.length, 0);
  assert.ok(game.scope.shotPreparationRef.current);
  assert.deepEqual(game.preparationStates, [true]);
  game.ready();
  game.process();
  assert.equal(game.scope.shotPreparationRef.current, null);
  assert.deepEqual(game.preparationStates, [true, false]);
  assert.equal(game.scope.powerRef.current, 0.74);
  assert.deepEqual(game.fireCalls, [{
    power: 0.74, aim: [0.6, 0.8], spin: { x: 0.2, y: -0.4 },
    requestedSpin: { x: 0.2, y: -0.4 }, queued: null
  }]);
  assert.notEqual(game.scope.spinRequestRef.current, game.scope.spinRef.current);
  game.process();
  game.process();
  assert.equal(game.fireCalls.length, 1);
});

for (const [reason, invalidate] of [
  ['turn changed', game => { game.scope.frameRef.current.activePlayer = 'B'; }],
  ['HUD ownership changed', game => { game.scope.hudRef.current.turn = 0; }],
  ['cue position changed', game => { game.scope.cue.pos.x += 0.01; }],
  ['another ball started moving', game => { game.objectBall.vel.x = 0.1; }],
  ['another shot started', game => { game.scope.shootingRef.current = true; }],
  ['replay started', game => { game.scope.replayPlaybackRef.current = {}; }],
  ['game ended', game => { game.scope.hudRef.current.over = true; }],
  ['cue was removed', game => { game.scope.cue.active = false; }]
]) {
  test(`prepared shot cancels immediately when ${reason}`, () => {
    const game = harness();
    game.prepare();
    invalidate(game);
    game.process();
    assert.equal(game.scope.shotPreparationRef.current, null);
    assert.deepEqual(game.preparationStates, [false]);
    assert.equal(game.fireCalls.length, 0);
    game.ready();
    game.process();
    assert.equal(game.fireCalls.length, 0);
  });
}

test('prepared shot cancels on scene disposal without invoking the previous scene fire function', () => {
  const game = harness({ disposed: true });
  game.prepare();
  game.process();
  assert.equal(game.scope.shotPreparationRef.current, null);
  assert.equal(game.fireCalls.length, 0);
});

test('tiny harmless cue-position roundoff does not cancel a prepared shot', () => {
  const game = harness();
  game.prepare();
  game.scope.cue.pos.x += game.scope.BALL_R * 0.0001;
  game.ready();
  game.process();
  assert.equal(game.fireCalls.length, 1);
});

for (const [label, players] of [
  ['missing human system', null],
  ['models still unavailable', { readyToShoot: false, players: [] }],
  ['one model failed to load', { readyToShoot: false, players: [{ seat: 'A', state: 'idle' }] }]
]) {
  test(`${label} cannot deadlock a prepared shot`, () => {
    const game = harness({ players });
    game.prepare();
    assert.equal(game.scope.isHumanReadyForShot(), true);
    game.process();
    assert.equal(game.scope.shotPreparationRef.current, null);
    assert.equal(game.fireCalls.length, 1);
    assert.deepEqual(game.preparationStates, [false]);
  });
}

test('a stalled AI stance requests another plan without forcing a stroke', () => {
  const game = harness();
  const before = performance.now();
  game.scope.powerRef.current = .6;
  assert.equal(game.request(), true);
  const request = game.scope.shotPreparationRef.current;
  assert.ok(request.deadline >= before + 650);
  assert.ok(request.deadline <= performance.now() + 650);
  request.deadline = 0;
  game.process();
  game.process();
  assert.equal(game.fireCalls.length, 0);
  assert.equal(game.scope.retries, 1);
  assert.equal(game.scope.shotPreparationRef.current, null);
});

test('the AI can wait through a long approach without losing its plan', () => {
  const game = harness();
  const { scope } = game;
  scope.hudRef.current = { turn: 1, inHand: false };
  scope.frameRef.current.activePlayer = 'B';
  scope.referencePlayers.extendAddress = request => { request.deadline = performance.now() + 650; };
  scope.powerRef.current = .5;
  assert.equal(game.request(), true);
  scope.shotPreparationRef.current.deadline = 0;
  game.process();
  assert.equal(game.fireCalls.length, 0);
  game.ready();
  game.process();
  game.process();
  assert.equal(game.fireCalls.length, 1);
  assert.equal(game.fireCalls[0].power, .5);
});

test('a replay during an AI walk requests a fresh visit instead of losing the turn', () => {
  const game = harness();
  const { scope } = game;
  scope.hudRef.current.turn = 1;
  scope.frameRef.current.activePlayer = 'B';
  assert.equal(game.request(null), true);
  scope.replayPlaybackRef.current = {};
  game.process();
  game.process();
  assert.equal(scope.retries, 1);
  assert.equal(game.fireCalls.length, 0);
});


test('local handoff aligns to the new white immediately at the selected height and preserves manual views', () => {
  const calls = [];
  const ref = current => ({ current });
  const scope = {
    humanPlayers: { enabled: ref(true) }, localSeatRef: ref('B'),
    cue: { active: true }, cameraRef: ref({}), sphRef: ref({}),
    topViewRef: ref(false), lookModeRef: ref(false), cueGalleryStateRef: ref(null),
    inHandPlacementModeRef: ref(false), replayPlaybackRef: ref(null),
    aimDirRef: ref(new THREE.Vector2(0, 1)), playerHeightRef: ref(.35),
    cancelCameraBlendTween: () => calls.push('stop'),
    alignStandingCameraToAim: (ball, direction) => calls.push(ball, direction),
    applyCameraBlend: height => calls.push(height)
  };
  const handoff = load('keepLocalCueView', scope);
  const visit = { activePlayer: 'B' };
  assert.equal(handoff(visit, false), true);
  assert.deepEqual(calls, ['stop', scope.cue, scope.aimDirRef.current, .35]);
  calls.length = 0;
  assert.equal(handoff({ activePlayer: 'A' }, false), false);
  assert.equal(handoff(visit, true), true);
  for (const manual of [scope.topViewRef, scope.lookModeRef, scope.replayPlaybackRef, scope.inHandPlacementModeRef]) {
    manual.current = true;
    assert.equal(handoff(visit, false), true);
    manual.current = false;
  }
  scope.humanPlayers.enabled.current = false;
  assert.equal(handoff(visit, false), false);
  assert.deepEqual(calls, []);
});
