import { resolvePoolRoyalCueStrike } from '../webapp/src/pages/Games/snookerRoyalSpinUtils.js';
import fs from 'node:fs';
import vm from 'node:vm';
import { parse } from '@babel/parser';
import * as THREE from '../webapp/node_modules/three/build/three.cjs';
import { PowerSlider } from '../power-slider.js';
import { deliverOrQueueSnookerShot } from '../webapp/src/pages/Games/snookerShotRelease.js';
import { resolvePoolRoyalReleasePower, resolveSnookerRoyalShotPowerScale } from '../webapp/src/pages/Games/poolRoyaleShotState.js';
import { inspectSnookerDirectContact } from '../webapp/src/utils/snookerVisibility.js';
import {
  cueStrikeDuration, sampleCueStrokeTimeline,
  resolveCueBallContact
} from '../webapp/src/pages/Games/poolRoyaleCueStrokeTimeline.js';
import { resolveCueShotClearance, cueStrokeIsClear } from '../webapp/src/pages/Games/shared/cueShotClearance.js';

// Execute the production release callback itself. Scene presentation is stubbed;
// Three.js vectors, the slider release, stroke timing and ball impulse are real.
const source = fs.readFileSync(
  'webapp/src/pages/Games/SnookerRoyal.jsx',
  'utf8'
);
const ast = parse(source, { sourceType: 'module', plugins: ['jsx'] });
let fireCode, pocketIntentCode;
const cueHelpers = new Map();
function walk(node) {
  if (!node || typeof node !== 'object') return;
  if (node.type === 'VariableDeclarator' && node.id.name === 'resolveLikelyPocketIntent')
    pocketIntentCode = source.slice(node.init.start, node.init.end);
  if (node.type === 'VariableDeclarator' && node.id.name === 'fire')
    fireCode = source.slice(node.init.start, node.init.end);
  if (node.type === 'VariableDeclarator' &&
      ['solveCue','poseCue','applyLegalSpin','computeSpinOffsets'].includes(node.id.name)) {
    cueHelpers.set(node.id.name, source.slice(node.init.start,node.init.end));
  }
  for (const value of Object.values(node)) {
    if (Array.isArray(value)) value.forEach(walk);
    else if (value?.type) walk(value);
  }
}
walk(ast);
function rig() {
  const raf = [],
    timers = new Map();
  let timerId = 0,
    now = 0;
  const cue = {
    id: 'cue',
    active: true,
    pos: new THREE.Vector2(),
    vel: new THREE.Vector2(),
    spin: new THREE.Vector2(),
    omega: new THREE.Vector3(),
    pendingSpin: new THREE.Vector2()
  };
  cue.mesh = new THREE.Object3D();
  const context = {
    THREE,
    Math,
    Number,
    Boolean,
    Array,
    Set,
    performance: { now: () => now },
    cue,
    table: { userData: { uploadedTable: true, loadState: 'ready' } },
    balls: [cue],
    cueStick: new THREE.Object3D(),
    resolvePoolRoyalReleasePower,
    resolveSnookerRoyalShotPowerScale,
    resolvePoolRoyalCueStrike,
    inspectSnookerDirectContact,
    cueStrikeDuration, sampleCueStrokeTimeline,
    resolveCueBallContact,
    requestAnimationFrame: (fn) => {
      raf.push(fn);
      return raf.length;
    },
    clearInterval: () => {},
    clearTimeout: (id) => timers.delete(id),
    window: {
      setTimeout: (fn) => {
        timers.set(++timerId, fn);
        return timerId;
      }
    },
    disposed: false,
    shooting: false,
    cueAnimating: false,
    shotImpactPending: false,
    pendingAddress: null,
    humanPlayers: { enabled: { current: false } },
    needsAddress: () => false,
    shotImpactFallbackTimer: null,
    camera: new THREE.PerspectiveCamera(),
    world: new THREE.Group(),
    humanShotCamera: { beginShot: jest.fn(), markImpact: jest.fn() },
    snookerRoyalFallbackEye: (ball) => ({ position: ball.clone(), target: ball.clone(), blend: 1 }),
    SNOOKER_PLAYER_FOLLOW_THROUGH_MS: 900,
    TABLE_Y: 0,
    BALL_CENTER_Y: 1,
    characterShotCueBall: new THREE.Vector3(),
    updatePlayerCharacters: jest.fn(),
    activeHumanCueViewRef: { current: null },
    aiOpponentEnabled: true,
    activeBroadcastSystem: null,
    activeShotView: null,
    queuedPocketView: null,
    suspendedActionView: null,
    cueLen: 1,
    cueTipLocal: new THREE.Vector3(0, 0, -0.5),
    cueButtLocal: new THREE.Vector3(0, 0, 0.5),
    frameState: {
      activePlayer: 'A',
      currentBreak: 0,
      meta: { variant: 'snooker', state: { ballInHand: false } }
    },
    allowFullTableInHand: () => false,
    allStopped: (balls) =>
      balls.every((b) => !b.active || b.vel.lengthSq() < 0.0001),
    calcTarget: () => ({ tHit: 10, targetBall: null }),
    computePullTargetFromPower: (p) => p * 0.25,
    applyVisualPullCompensation: (v) => v,
    cueStrikeDuration,
    resolveCueShotClearance,
    normalizeSpinInput: offset => offset ?? { x: 0, y: 0 },
    SNOOKER_CLEARANCE_MAX_PULL: .24,
    clampedCueFollow: power => .03 * (0.08 + power * 0.18),
    cueAxisZ: new THREE.Vector3(0,0,1),
    cueButtRadius: .016,
    MAX_SPIN_VISUAL_LIFT: .024,
    MAX_SPIN_CONTACT_OFFSET: .024,
    cueBoxes: [],
    spinStatusRef: { current: null },
    mapSpinForPhysics: (s) => s,
    resolveUserCueLift: () => 0,
    normalizeCueLift: () => 0,
    computeSpinOffsets: () => ({ side: 0, vert: 0, hasSpin: false }),
    resolveCueObstructionTilt: () => ({
      obstructionTilt: 0,
      obstructionLift: 0,
      obstructionTiltFromLift: 0
    }),
    resolveCueTipTarget: (dir, pull) =>
      dir.clone().multiplyScalar(-pull - 0.03),
    resolveCueFollowGuideDir2D: () => new THREE.Vector2(0, 1),
    serializeVector3Snapshot: (v) => ({ x: v.x, y: v.y, z: v.z }),
    serializeQuaternionSnapshot: (q) => ({ x: q.x, y: q.y, z: q.z, w: q.w }),
    captureBallSnapshot: () => [],
    makeActionCameraView: () => null,
    makePocketCameraView: () => null,
    easeInOutQuad: (t) => t,
    easeOutCubic: (t) => 1 - (1 - t) ** 3,
    clampOrbitRadius: (v) => v,
    playCueHit: jest.fn(),
    spawnCueImpactDust: jest.fn(),
    careerMatch: null,
    isOnlineMatch: false,
    isTraining: false,
    trainingModeRef: { current: 'solo' },
    setPracticeReplay: jest.fn(),
    skipAllReplaysRef: { current: false }
  };
  for (const key of [
    'CAMERA_SWITCH_MIN_HOLD_MS',
    'AI_CAMERA_DROP_BLEND',
    'AI_POST_SHOT_CAMERA_HOLD_MS',
    'MAX_POWER_CAMERA_HOLD_MS',
    'CUE_IMPACT_CAMERA_HOLD_MS'
  ])
    context[key] = 100;
  for (const key of [
    'CUE_Y',
    'BALL_CENTER_Y',
    'MAX_BACKSPIN_TILT',
    'CUE_PULL_VISUAL_FUDGE',
    'CUE_PULL_MIN_VISUAL',
    'CUE_TIP_GAP'
  ])
    context[key] = 0.01;
  Object.assign(context, {
    BALL_R: 0.03,
    CUE_TIP_RADIUS: 0.005,
    CUE_PULL_BASE: 0.25,
    ENABLE_CUE_STROKE_ANIMATION: true,
    SHORT_SHOT_CAMERA_DISTANCE: 1,
    RAIL_OVERHEAD_OPPOSITE_DIRECTION_DOT: 0.45,
    LONG_SHOT_DISTANCE: 20,
    LONG_SHOT_SPEED_SWITCH_THRESHOLD: 50,
    MAX_POWER_BOUNCE_THRESHOLD: 0.95,
    POWER_REPLAY_THRESHOLD: 0.8,
    SPIN_REPLAY_THRESHOLD: 0.5,
    SHOT_MIN_FACTOR: 0.1,
    SHOT_POWER_RANGE: 0.9,
    SHOT_BASE_SPEED: 100,
    SHOT_BREAK_MULTIPLIER: 1.2,
    SIDE_SPIN_MULTIPLIER: 1,
    BACKSPIN_MULTIPLIER: 1,
    TOPSPIN_MULTIPLIER: 1,
    JUMP_SHOT_POWER_THRESHOLD: 0.9,
    JUMP_SHOT_LIFT_THRESHOLD: 0.5,
    CUE_OBSTRUCTION_CLEARANCE: 0.1,
    CUE_OBSTRUCTION_RAIL_CLEARANCE: 0.1,
    CUE_OBSTRUCTION_RAIL_INFLUENCE: 1,
    RAIL_LIMIT_X: 5,
    RAIL_LIMIT_Y: 10,
    CAMERA: { minPhi: 0, maxPhi: Math.PI },
    BREAK_VIEW: { radius: 5 }
  });
  for (const key of [
    'shootingRef',
    'cueBallPlacedFromHandRef',
    'aiShotCueViewRef',
    'aimFocusRef',
    'replayPlaybackRef',
    'cameraRef',
    'sphRef',
    'activeRenderCameraRef',
    'cameraBoundsRef',
    'lastCameraTargetRef',
    'broadcastSystemRef',
    'pocketSwitchIntentRef',
    'lastPocketBallRef',
    'cueImpactCameraRef',
    'shotReplayRef',
    'topViewRef',
    'lookModeRef',
    'topViewLockedRef',
    'tipGroupRef'
  ])
    context[key] = { current: null };
  for (const key of [
    'aiTurnShotCountRef',
    'powerImpactHoldRef',
    'cuePullCurrentRef',
    'cuePullTargetRef',
    'timerRef',
    'aiCueViewBlendRef'
  ])
    context[key] = { current: 0 };
  Object.assign(context, {
    hudRef: { current: { turn: 0, inHand: false, over: false } },
    frameRef: { current: context.frameState },
    localSeatRef: { current: 'A' },
    ballsRef: { current: [cue] },
    powerRef: { current: 0 },
    aimDirRef: { current: new THREE.Vector2(0, 1) },
    spinRef: { current: { x: 0, y: 0 } },
    spinRequestRef: { current: { x: 0, y: 0 } },
    spinLegalityRef: { current: {} },
    spinAppliedRef: { current: {} },
    spinRangeRef: { current: { offsetSide: .024, offsetVertical: .024 } },
    cueLiftRef: { current: {} },
    cueStickAnchorRef: { current: new THREE.Vector3() },
    shotContextRef: { current: {} },
    resetSpinRef: { current: () => {} }
  });
  context.lastCameraTargetRef.current = new THREE.Vector3();
  for (const key of [
    'alignStandingCameraToAim',
    'setAiShotCueViewActive',
    'setAiShotPreviewActive',
    'cancelCameraBlendTween',
    'applyCameraBlend',
    'updateCamera',
    'setHud',
    'recordReplayFrame',
    'applyCueButtTilt',
    'clampCueTipOffset',
    'applyCueObstructionLift',
    'setIsTopDownView',
    'syncBlendToSpherical',
    'updatePocketCameraState'
  ])
    context[key] = () => {};
  for (const key of [
    'TMP_VEC3_CUE_TIP_OFFSET',
    'TMP_VEC3_CUE_BUTT_OFFSET',
    'TMP_VEC3_CAM_DIR',
    'TMP_VEC3_BUTT'
  ])
    context[key] = new THREE.Vector3();
  context.setShootingState = (value) => {
    context.shooting = value;
    context.shootingRef.current = value;
  };
  vm.createContext(context);
  vm.runInContext(`let lastCueClearance; const boundsForCue=()=>cueBoxes; const updateSpinDotPosition=()=>{};
    ${[...cueHelpers].map(([name,init])=>`this.${name}=${init};`).join('\n')}
    this.resolveLikelyPocketIntent=${pocketIntentCode}; this.fire=${fireCode}`, context);
  const slider = Object.create(PowerSlider.prototype);
  Object.assign(slider, {
    value: 65,
    dragging: true,
    activePointerId: 7,
    _feedbackBand: 2,
    el: {
      releasePointerCapture: () => {},
      removeEventListener: () => {},
      classList: { remove: () => {} }
    },
    _playShotAnimation: () => {},
    animateToMin: () => {},
    onCommit: (p) =>
      deliverOrQueueSnookerShot({
        fire: context.fire,
        power: p / 100,
        pendingRef: { current: null }
      })
  });
  return {
    context,
    cue,
    slider,
    timers,
    advance(t) {
      now = t;
      raf.splice(0).forEach((fn) => fn(t));
    }
  };
}

test('solo practice records contact for manual review with automatic replays disabled', () => {
  const r = rig();
  r.context.isTraining = true;
  r.context.skipAllReplaysRef.current = true;
  r.context.recordReplayFrame = () => r.context.shotRecording.frames.push({ t: 0 });
  r.slider._pointerUp({ type: 'pointerup', pointerId: 7 });
  expect(r.context.setPracticeReplay).toHaveBeenCalledWith(null);
  const stroke = r.context.shotRecording.cueStroke;
  expect(stroke.firstMotionFrame).toBeUndefined();
  r.advance(320);
  expect(stroke.firstMotionFrame).toEqual(1);
  expect(r.cue.vel.length()).toBeGreaterThan(0);
  expect(r.context.playCueHit).toHaveBeenCalledTimes(1);
});

// Independent samples of the established shot curve. The top 40% of
// the slider adds a quadratic boost, reaching 3% at full power.
test.each([[10, 19], [50, 55], [60, 64], [80, 82.75], [100, 103]])(
  'production slider release at %i%% launches the ball once',
  (power, expectedSpeed) => {
    const r = rig();
    r.slider.value = power;
    r.slider._pointerUp({ type: 'pointerup', pointerId: 7 });
    expect(r.context.shootingRef.current).toBe(true);
    expect(r.cue.vel.length()).toBe(0);
    // Resetting the UI before contact must not erase the committed impulse.
    r.context.powerRef.current = 0;
    r.advance(120);
    r.advance(270);
    expect(r.cue.vel.y).toBeCloseTo(expectedSpeed);
    expect(r.cue.vel.x).toBeCloseTo(0);
    expect(r.context.playCueHit).toHaveBeenCalledTimes(1);
    r.advance(300);
    r.advance(530);
    expect(r.context.cueAnimating).toBe(false);
    expect(r.context.playCueHit).toHaveBeenCalledTimes(1);
  }
);
test.each([false, true])('production shot records actual legal-target visibility (blocked: %s)', (blocked) => {
  const r = rig();
  r.context.frameRef.current.ballOn = ['RED'];
  const red = { id: 'RED_1', active: true, pos: new THREE.Vector2(0, 1), vel: new THREE.Vector2() };
  r.context.balls.push(red);
  if (blocked) r.context.balls.push({ id: 'BLUE', active: true,
    pos: new THREE.Vector2(0, .5), vel: new THREE.Vector2() });
  r.context.ballsRef.current = r.context.balls;
  expect(r.context.fire(.5)).toBe(true);
  expect(r.context.shotContextRef.current.clearPathToBallOn).toBe(!blocked);
  expect(r.context.shotContextRef.current.fullBallContactAvailable).toBe(!blocked);
});
test('fallback launches exactly once when the stroke frame is dropped', () => {
  const r = rig();
  r.context.fire(0.85);
  for (const fn of r.timers.values()) fn();
  expect(r.cue.vel.length()).toBeGreaterThan(0);
  r.advance(500);
  expect(r.context.playCueHit).toHaveBeenCalledTimes(1);
  expect(r.context.spawnCueImpactDust).toHaveBeenCalledTimes(1);
  expect(r.context.spawnCueImpactDust.mock.calls[0][2]).toBeCloseTo(0.85);
});
test('cancel, unrelated finger, busy state and opponent ownership never fire', () => {
  for (const event of [
    { type: 'pointercancel', pointerId: 7 },
    { type: 'lostpointercapture', pointerId: 7 },
    { type: 'pointerup', pointerId: 8 }
  ]) {
    const r = rig();
    r.slider._pointerUp(event);
    r.advance(500);
    expect(r.cue.vel.length()).toBe(0);
  }
  const r = rig();
  r.context.hudRef.current.turn = 1;
  expect(r.context.fire(0.7)).toBe(false);
  r.context.hudRef.current.turn = 0;
  r.context.shootingRef.current = true;
  expect(r.context.fire(0.7)).toBe(false);
});
test.each([false, true])('ball-in-hand cannot be bypassed by shooting (full table: %s)', (fullTable) => {
  const r = rig();
  r.context.hudRef.current.inHand = true;
  r.context.cueBallPlacedFromHandRef.current = true;
  r.context.allowFullTableInHand = () => fullTable;
  expect(r.context.fire(0.7)).toBe(false);
  expect(r.context.hudRef.current.inHand).toBe(true);
  expect(r.cue.vel.length()).toBe(0);
});

test('a disposed scene cannot receive a late cue impact', () => {
  const r = rig();
  r.context.fire(0.7);
  r.context.disposed = true;
  r.advance(220);
  for (const fn of r.timers.values()) fn();
  expect(r.cue.vel.length()).toBe(0);
});

test.each(['loading', 'error'])('the uploaded table cannot be played while %s', (state) => {
  const r = rig();
  r.context.table.userData.loadState = state;
  expect(r.context.fire(0.8)).toBe(false);
  r.advance(220);
  expect(r.cue.vel.length()).toBe(0);
});


test.each([{x:0,y:.75}, {x:0,y:-.75}, {x:.5,y:-.3}])(
  'actual cue contact preserves shared spin impulse %j and applies it once', (offset) => {
    const r = rig();
    r.context.spinRequestRef.current = offset;
    r.context.fire(.7);
    r.advance(120); r.advance(270);
    const expected = resolvePoolRoyalCueStrike({ spin: offset, direction: {x:0,y:1},
      speed: 73.1875, radius: r.context.BALL_R });
    expect(r.cue.vel.x).toBeCloseTo(expected.velocity.x);
    expect(r.cue.vel.y).toBeCloseTo(expected.velocity.y);
    expect(r.cue.omega.toArray()).toEqual([expected.omega.x, expected.omega.y, expected.omega.z]);
    const omega = r.cue.omega.clone();
    for (const fn of r.timers.values()) fn();
    r.advance(500);
    expect(r.cue.omega.toArray()).toEqual(omega.toArray());
    expect(r.context.playCueHit).toHaveBeenCalledTimes(1);
  }
);

test('an unrealizable stroke never starts physics, a timer, or a replay', () => {
  const r = rig();
  r.context.cueBoxes.push({min:{x:-1,y:-1,z:-.09},max:{x:1,y:1,z:-.039}});
  r.context.spinRequestRef.current = {x:0,y:-0.9};
  expect(r.context.fire(.65)).toBe(false);
  expect(r.context.shooting).toBe(false);
  expect(r.context.spinRef.current).toEqual({x:0,y:0});
  expect(r.context.spinLegalityRef.current.blocked).toBe(true);
  expect(r.timers.size).toBe(0);
  r.advance(800);
  expect(r.cue.vel.length()).toBe(0);
});

test('close rear ball reduces low offset; rendered/committed cue uses the same reachable spin', () => {
  const r = rig();
  const requested = {x:0,y:-0.96};
  r.context.spinRequestRef.current = requested;
  // Starts two diameters behind the intended tip, where a deep draw cue would clip.
  r.context.balls.push({id: 'BLACK',active:true,pos:new THREE.Vector2(0,-.073),vel:new THREE.Vector2()});
  const solved = r.context.solveCue(r.context.aimDirRef.current,requested,.65,0);
  expect(solved.limited || solved.blocked).toBe(true);
  if (solved.blocked) {
    expect(r.context.fire(.65)).toBe(false);
    return;
  }
  expect(cueStrokeIsClear(solved, { balls:[{x:0,y:r.context.BALL_CENTER_Y,z:-.073,radius:r.context.BALL_R}],
    tipRadius:r.context.CUE_TIP_RADIUS,buttRadius:r.context.cueButtRadius,clothY:r.context.BALL_CENTER_Y-r.context.BALL_R })).toBe(true);
  expect(r.context.fire(.65)).toBe(true);
  expect(r.context.spinRef.current).toEqual(solved.spin);
  r.advance(270);
  const expected=resolvePoolRoyalCueStrike({spin:solved.spin,direction:{x:0,y:1},speed:68.546875,radius:r.context.BALL_R});
  expect(r.cue.vel.y).toBeCloseTo(expected.velocity.y);
  expect(r.cue.omega.x).toBeCloseTo(expected.omega.x);
});

test('near cushion reduces draw before release without blocking a reachable stroke', () => {
  const r = rig();
  r.context.cueBoxes.push({min:{x:-.4,y:-.02,z:-.2},max:{x:.4,y:.009,z:-.065}});
  const requested = {x:0,y:-.95};
  r.context.spinRequestRef.current = requested;
  const solved = r.context.solveCue(r.context.aimDirRef.current,requested,.65,0);
  expect(solved.blocked).toBe(false);
  expect(solved.limited).toBe(true);
  expect(solved.spin.y).toBeGreaterThan(requested.y);
  expect(solved.spin.y).toBeLessThan(0);
  expect(cueStrokeIsClear(solved, {boxes:r.context.cueBoxes,
    tipRadius:r.context.CUE_TIP_RADIUS,buttRadius:r.context.cueButtRadius})).toBe(true);
  expect(r.context.fire(.65)).toBe(true);
  expect(r.context.spinRef.current).toEqual(solved.spin);
  r.advance(270);
  const expected = resolvePoolRoyalCueStrike({spin:solved.spin,direction:{x:0,y:1},speed:68.546875,radius:r.context.BALL_R});
  expect(r.cue.omega.x).toBeCloseTo(expected.omega.x);
  expect(r.context.playCueHit).toHaveBeenCalledTimes(1);
});
