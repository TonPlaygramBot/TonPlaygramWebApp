import { referenceCuePull } from '../webapp/src/pages/Games/poolRoyaleCueStrokeTimeline.js';
import { solvePoolRoyaleCue } from '../webapp/src/pages/Games/poolRoyaleCueClearance.js';
import { bindRoyalSpinDial } from '../webapp/src/pages/Games/royalCuePointer.js';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';
import { parse } from '@babel/parser';
import * as THREE from '../webapp/node_modules/three/build/three.module.js';
import { captureRoyalPlayerView } from '../webapp/src/pages/Games/shared/royalCameraControls.ts';
import { resolvePoolRoyalReleasePower } from '../webapp/src/pages/Games/poolRoyaleShotState.js';
import { PoolRoyalHumanPlayers } from '../webapp/src/pages/Games/shared/PoolRoyalHumanPlayers.ts';
import { PoolRoyalShotCamera } from '../webapp/src/pages/Games/shared/poolRoyalShotCamera.ts';
import { poolRoyalHudLayout, POOL_SPIN_DIAMETER_PX, POOL_AVATAR_SIZE_PX } from '../webapp/src/pages/Games/poolRoyalHudLayout.js';
import { normalizeSpinInput, spinFromScreenPoint, smoothDamp } from '../webapp/src/pages/Games/poolRoyaleSpinUtils.js';
import { loadPoseModel } from './fixtures/poolRoyalPoseTrace.mjs';
import { readPoolRoyalMetrics } from '../scripts/read-pool-royal-metrics.mjs';

// Execute the actual JSX call sites and native handlers without importing the
// entire authenticated app or replacing its renderer with a look-alike demo.
const source = await readFile(process.env.POOL_VIEW_SOURCE || new URL('../webapp/src/pages/Games/PoolRoyale.jsx', import.meta.url), 'utf8');
const nodes = [];
function visit(node) {
  if (!node || typeof node !== 'object') return;
  if (node.type) nodes.push(node);
  for (const [key, value] of Object.entries(node)) {
    if (key === 'loc') continue;
    if (Array.isArray(value)) value.forEach(visit);
    else if (value && typeof value === 'object') visit(value);
  }
}
visit(parse(source, { sourceType: 'module', plugins: ['jsx'] }).program);
const text = node => source.slice(node.start, node.end);
const variable = name => nodes.find(node => node.type === 'VariableDeclarator' && node.id.name === name);
const evaluate = (node, context) => vm.runInNewContext(`(${text(node)})`, context);
const ref = current => ({ current });
// The live game now addresses the cue directly and snapshots the selected view
// on power release. Execute the actual release path up to the first stroke.
const fire = variable('fire').init;
const strokeStart = fire.body.body.find(node => node.type === 'ExpressionStatement' &&
  text(node.expression) === 'setShootingState(true)');
const release = source.slice(fire.start, strokeStart.end) + '}';
const canShowCue = variable('canShowCue').init;
// Run the production pull, clearance, and spin commit path against a clear table.
const dimensions = await readPoolRoyalMetrics();
function installClearTable(c) {
  const m = dimensions;
  Object.assign(c, {
    BALL_R: m.ballR, BALL_CENTER_Y: m.ballY, CUE_TIP_RADIUS: m.cueRadius, CUE_TIP_GAP: m.cueGap,
    referenceCuePull, solvePoolRoyaleCue, table: { userData: { cueSolidBoxes: [] } },
    cueClearanceCache: new Map(), cueTipLocal: new THREE.Vector3(0, 0, -m.cueLength / 2),
    cueButtLocal: new THREE.Vector3(0, 0, m.cueLength / 2), buttTilt: 0,
    spinRef: ref(null), spinLegalityRef: ref(null), spinAppliedRef: ref(null),
    disposed: false, cueAnimating: false, updateSpinDotPosition() {}
  });
  c.cue.pos = new THREE.Vector2();
  c.CUE_PULL_BASE = evaluate(variable('CUE_PULL_BASE').init, c);
  c.computePullTargetFromPower = evaluate(variable('computePullTargetFromPower').init, c);
  c.resolvePoolCuePose = evaluate(nodes.find(node =>
    node.type === 'FunctionDeclaration' && node.id?.name === 'resolvePoolCuePose'), c);
  c.applySpinConstraints = evaluate(variable('applySpinConstraints').init, c);
  const dial = nodes.find(node => node.type === 'AssignmentExpression' &&
    text(node.left) === 'resolveSpinDialRef.current' && node.right.type === 'ArrowFunctionExpression');
  c.resolveSpinDialRef = ref(evaluate(dial.right, c));
}
function shotRig(world = new THREE.Group()) {
  const hud = { inHand: true, over: false, turn: 0 };
  const c = {
    THREE, world, worldScaleFactor: world.scale.x, captureRoyalPlayerView, resolvePoolRoyalReleasePower,
    now: 1000, performance: { now: () => c.now }, MIN_SHOT_POWER_TO_FIRE: .02, normalizeSpinInput,
    shotCameraHoldTimeoutRef: ref(null), preShotTopViewRef: ref(false), preShotTopViewLockRef: ref(false),
    topViewLockedRef: ref(false), shooting: false, shotStartedAt: 0, getNow: () => c.now,
    window: { setTimeout: () => 1 }, SHOT_CAMERA_HOLD_MS: 1000, clearTimeout() {},
    hudRef: ref(hud), cueBallPlacedFromHandRef: ref(false), inHandPlacementModeRef: ref(true),
    inHandDrag: { active: false }, breakRollStateRef: ref('done'), breakWinnerSeatRef: ref(null),
    frameRef: ref({ activePlayer: 'A', meta: { variant: 'american', state: { ballInHand: true } } }),
    cue: { active: true }, ballsRef: ref([]), balls: [], allStopped: () => true,
    isPlayerTurn: true, remoteShotActive: false, previewingAiShot: false, aiCueViewActive: false,
    shootingRef: ref(false), cueStrokeStateRef: ref(null), pendingImpactRef: ref(null),
    shotPreparationRef: ref(null), referencePlayers: null,
    powerRef: ref(0), replayPlaybackRef: ref(null), allowFullTableInHand: () => true,
    aiOpponentEnabled: false, chalkAssistEnabledRef: ref(false), activeChalkIndexRef: ref(null),
    aiShotCueViewRef: ref(false), aiCueViewBlendRef: ref(.5), aimDirRef: ref(new THREE.Vector2(0, 1)),
    cameraBlendRef: ref(0), spinRequestRef: ref({ x: .2, y: -.3 }), shotContextRef: ref({}),
    humanShotCamera: new PoolRoyalShotCamera(), topViewRef: ref(false), lookModeRef: ref(false),
    cueGalleryStateRef: ref(null), localSeatRef: ref('A'), characterShotShooterRef: ref('A'),
    activeRenderCameraRef: ref(new THREE.PerspectiveCamera(66, 390 / 844)),
    lastCameraTargetRef: ref(new THREE.Vector3()),
    ensureOrbitFocus: () => ({ target: new THREE.Vector3() }),
    setInHandPlacementMode() {}, setHud() {}, setAiShotCueViewActive() {}, setAiShotPreviewActive() {},
    alignStandingCameraToAim() {}, cancelCameraBlendTween() {}, applyCameraBlend() {},
    updateCamera() {
      // Realignment changes the source camera in place. The frozen player view
      // must have been captured before any of these changes.
      c.activeRenderCameraRef.current.position.set(17, 88, 45);
      c.activeRenderCameraRef.current.zoom = 2;
      c.activeRenderCameraRef.current.fov = 42;
      c.lastCameraTargetRef.current.set(3, 4, 5);
    },
    setShotActive(value) {
      assert.equal(c.hudRef.current.inHand, false);
      assert.equal(c.inHandPlacementModeRef.current, false);
      assert.equal(c.shootingRef.current, value, 'the shot is visible before React updates');
    }
  };
  installClearTable(c);
  c.isHumanReadyForShot = evaluate(variable('isHumanReadyForShot').init, c);
  c.setShootingState = evaluate(variable('setShootingState').init, c);
  c.fire = vm.runInNewContext(`(${release})`, c);
  c.resolve = evaluate(variable('resolveActiveHumanEyePose').init, c);
  c.aiming = () => evaluate(canShowCue, { ...c, currentHud: c.hudRef.current });
  return c;
}

test('actual game addresses a placed cue ball before power changes, while preserving ball-in-hand rights', () => {
  const c = shotRig();
  assert.equal(c.aiming(), false);
  c.cueBallPlacedFromHandRef.current = true;
  c.inHandPlacementModeRef.current = false;
  assert.equal(c.aiming(), true);
  assert.equal(c.powerRef.current, 0);
  assert.equal(c.hudRef.current.inHand, true, 'rules still allow repositioning');
  c.inHandDrag.active = true;
  assert.equal(c.aiming(), false, 'a new drag releases the stance');
});

test('power release accepts a full-table spot before starting a stroke and never fires during a drag', () => {
  const c = shotRig();
  c.inHandDrag.active = true;
  c.fire(.8);
  assert.equal(c.shootingRef.current, false);
  assert.equal(c.hudRef.current.inHand, true);
  c.inHandDrag.active = false;
  c.fire(.8);
  assert.equal(c.shootingRef.current, true);
  assert.equal(c.cueBallPlacedFromHandRef.current, true);
  assert.equal(c.aiming(), true);
  assert.equal(c.shotContextRef.current.placedFromHand, true);
  assert.deepEqual({ ...c.shotContextRef.current.spin }, { x: .2, y: -.3 });
});

test('releasing from standing or intermediate height freezes the pre-alignment camera through impact', () => {
  for (const height of [12, 40]) {
    const c = shotRig();
    const position = new THREE.Vector3(3, height, 25);
    const target = new THREE.Vector3(-1, 2, 3);
    c.activeRenderCameraRef.current.position.copy(position);
    c.activeRenderCameraRef.current.zoom = 1.25;
    c.lastCameraTargetRef.current.copy(target);
    c.cameraBlendRef.current = height === 40 ? 1 : .5;
    c.fire(.7);
    c.cueStrokeStateRef.current = { phase: 'pullback' };
    for (const elapsed of [0, 250, 500, 1149]) {
      c.now = 1000 + elapsed;
      if (elapsed === 250) c.humanShotCamera.markImpact(c.now);
      if (elapsed === 500) c.cueStrokeStateRef.current = null;
      const pose = c.resolve();
      assert.ok(pose.position.distanceTo(position) < 1e-8);
      assert.ok(pose.target.distanceTo(target) < 1e-8);
      assert.equal(pose.fov, 66);
      assert.equal(pose.zoom, 1.25);
    }
    c.now = 2150;
    assert.equal(c.resolve(), null, 'broadcast takes over after follow-through');
  }
});

test('the real 3D button exits Look and overhead modes on phone and desktop', () => {
  const button = nodes.find(node => node.type === 'JSXOpeningElement' && node.attributes.some(attr =>
    attr.name?.name === 'aria-label' && attr.value?.value === 'Switch to 3D view'));
  const click = button.attributes.find(attr => attr.name?.name === 'onClick').value.expression;
  for (const isPortrait of [false, true]) {
    const state = { look: true, rail: true, top: true, updates: 0 };
    const lookModeRef = ref(true);
    evaluate(click, { isPortrait, lookModeRef, setIsLookMode: v => state.look = v,
      setIsRailOverheadView: v => state.rail = v, setIsTopDownView: v => state.top = v,
      topViewControlsRef: ref({ exit: () => state.top = false }),
      cameraUpdateRef: ref(() => state.updates++) })();
    assert.equal(lookModeRef.current, false);
    assert.deepEqual(state, { look: false, rail: false, top: false, updates: 1 });
  }
});

test('shots from a selected eye view keep the anatomical midpoint throughout address and walking, for both seats', async () => {
  const m = await readPoolRoyalMetrics();
  const world = new THREE.Group(); world.position.set(11, -4, 5); world.scale.setScalar(.23); world.rotation.y = .7;
  const players = new PoolRoyalHumanPlayers(world, { ...m, model: await loadPoseModel(), realisticMovement: true });
  assert.ok(await players.ready);
  const c = shotRig(world);
  const { frameRef, localSeatRef, topViewRef } = c;
  const resolveEye = c.resolve;
  const start = source.indexOf('const humanEyePose = resolveActiveHumanEyePose();');
  const end = source.indexOf('if (lookTarget) {', start);
  assert.ok(start > 0 && end > start);
  const applyFinalCamera = vm.runInNewContext(`(renderCamera, lookTarget) => {
    ${source.slice(start, end)}
    return { renderCamera, lookTarget };
  }`, { THREE, humanEyeCamera: new THREE.PerspectiveCamera(), resolveActiveHumanEyePose: resolveEye, STANDING_VIEW_FOV: 66 });
  let movingFrames = 0;
  for (const activeSeat of ['A', 'B']) for (let frame = 0; frame < 180; frame++) {
    frameRef.current.activePlayer = activeSeat; localSeatRef.current = activeSeat;
    const forward = new THREE.Vector3(0, 0, -1).applyAxisAngle(THREE.Object3D.DEFAULT_UP, frame > 90 ? .3 : 0);
    players.update(1 / 60, { activeSeat, state: 'dragging', power: 0, nowMs: frame * 16,
      cueBall: new THREE.Vector3(0, m.ballY, m.tableL * .31), aimForward: forward });
    // Supply the actual walking character's eye view as the selected source.
    // Each iteration releases a new shot from a different point in the walk.
    const eye = players.eyeView;
    assert.ok(eye, 'aiming never falls back to a camera outside the face');
    c.shooting = c.shootingRef.current = false;
    c.activeRenderCameraRef.current.position.copy(world.localToWorld(eye.position.clone()));
    c.activeRenderCameraRef.current.zoom = 1;
    c.activeRenderCameraRef.current.fov = 66;
    c.lastCameraTargetRef.current.copy(world.localToWorld(eye.target.clone()));
    c.fire(.6);
    assert.equal(c.shootingRef.current, true);
    const human = players.players.find(p => p.seat === activeSeat).human;
    const middle = human.model.getObjectByName('LeftEye').getWorldPosition(new THREE.Vector3())
      .lerp(human.model.getObjectByName('RightEye').getWorldPosition(new THREE.Vector3()), .5);
    const sourceCamera = new THREE.PerspectiveCamera(72, 390 / 844, .04, 4000);
    sourceCamera.position.set(50, 90, -60); sourceCamera.up.set(0, 0, 1); sourceCamera.zoom = 1.4;
    const final = applyFinalCamera(sourceCamera, new THREE.Vector3());
    assert.ok(final.renderCamera.position.distanceTo(middle) < 1e-8);
    assert.deepEqual(final.renderCamera.up.toArray(), [0, 1, 0]);
    assert.equal(final.renderCamera.zoom, 1);
    assert.equal(final.renderCamera.fov, 66);
    assert.equal(final.renderCamera.aspect, 390 / 844);
    assert.deepEqual(sourceCamera.position.toArray(), [50, 90, -60], 'broadcast source is untouched');
    final.renderCamera.updateMatrixWorld(true);
    const target = final.lookTarget.clone().project(final.renderCamera);
    assert.ok(Math.abs(target.x) < 1e-7 && Math.abs(target.y) < 1e-7);
    if (players.walking || human.poseT < .95) movingFrames++;
  }
  assert.ok(movingFrames > 30, 'exercise the transition that used to lose the eyes');
  c.shooting = c.shootingRef.current = false;
  localSeatRef.current = 'A'; frameRef.current.activePlayer = 'B';
  c.fire(.6);
  assert.equal(resolveEye(), null, 'opponent aiming cannot take over the local player view');
  c.shooting = c.shootingRef.current = false;
  frameRef.current.activePlayer = 'A';
  topViewRef.current = true;
  c.fire(.6);
  assert.equal(resolveEye(), null, 'explicit overhead selection still works');
  players.dispose();
});

test('avatar bounds reserve a clear spin lane at phone sizes and UI scales', () => {
  const outer = nodes.find(node => node.type === 'JSXOpeningElement' && node.attributes.some(attr =>
    attr.name?.name === 'className' && attr.value?.expression && text(attr.value.expression).includes('bottomHudLayoutClass')));
  assert.ok(outer);
  const className = evaluate(outer.attributes.find(a => a.name?.name === 'className').value.expression, {
    bottomHudLayoutClass: evaluate(variable('bottomHudLayoutClass').init, { usePortraitHudLayout: true }),
    hideAvatarHudForShot: evaluate(variable('hideAvatarHudForShot').init, {
      isOnlineMatch: false, pocketCameraActive: false, replayActive: false
    })
  });
  assert.match(className, /opacity-100/, 'avatar and spin controls are both visible for the spacing check');
  assert.doesNotMatch(className, /\bw-full\b/, 'explicit full width would override the reserved right inset');
  assert.equal(text(outer.attributes.find(a => a.name?.name === 'style').value.expression), 'controlLayout.avatars');
  assert.equal(POOL_AVATAR_SIZE_PX, 40);
  for (const width of [320, 360, 390, 412, 844]) for (const uiScale of [.8, 1, 1.04, 1.2]) {
    const { avatars, spin } = poolRoyalHudLayout({ uiScale, portrait: width < 500, bottom: 56 });
    const spinLeft = width - spin.right - POOL_SPIN_DIAMETER_PX * uiScale * .88;
    const avatarRight = width - avatars.right;
    assert.ok(spinLeft - avatarRight >= 12 - 1e-8);
    assert.ok(avatarRight - avatars.left >= POOL_AVATAR_SIZE_PX * 2 + 16 + 8);
    assert.equal(spin.left, undefined, 'overhead does not move spin under the avatars');
  }
});

test('actual spin pointer handlers keep fixed bounds and preserve screen directions through release', () => {
  const effect = nodes.find(node => node.type === 'CallExpression' && node.callee.name === 'useEffect' &&
    node.arguments[0]?.type === 'ArrowFunctionExpression' && text(node.arguments[0]).includes("document.getElementById('spinBox')"));
  const handlers = new Map(), frames = new Map(); let id = 0;
  const style = { touchAction: '' };
  const rect = { left: 240, top: 600, width: 100, height: 100 };
  let captured = null;
  const box = { style, getBoundingClientRect: () => rect,
    addEventListener: (name, fn) => handlers.set(name, fn), removeEventListener: name => handlers.delete(name),
    setPointerCapture: value => captured = value, releasePointerCapture: () => captured = null };
  const { spinRef, spinRequestRef, spinLegalityRef, resolveSpinDialRef } = shotRig();
  const cleanup = evaluate(effect.arguments[0], { bindRoyalSpinDial, showSpinController: true, showPlayerControls: true,
    document: { getElementById: name => name === 'spinBox' ? box : {} },
    spinDotElRef: ref(null), resetSpinRef: ref(null), spinRef, spinRequestRef,
    spinLegalityRef, resolveSpinDialRef, shootingRef: ref(false), cueStrokeStateRef: ref(null),
    normalizeSpinInput, spinFromScreenPoint, smoothDamp, updateSpinDotPosition() {},
    window: { setTimeout: () => 1 }, clearTimeout() {},
    requestAnimationFrame: cb => { frames.set(++id, cb); return id; }, cancelAnimationFrame: key => frames.delete(key)
  })();
  const event = (x, y) => ({ pointerId: 7, pointerType: 'touch', clientX: x, clientY: y,
    preventDefault() {}, stopPropagation() {} });
  for (const [x, y, expected] of [[290, 612.5, [0, .75]], [327.5, 650, [.75, 0]], [290, 687.5, [0, -.75]], [252.5, 650, [-.75, 0]]]) {
    handlers.get('pointerdown')(event(290, 650));
    assert.equal(captured, 7);
    handlers.get('pointermove')(event(x, y));
    handlers.get('pointerup')(event(x, y));
    assert.equal(captured, null);
    assert.deepEqual([spinRequestRef.current.x, spinRequestRef.current.y], expected);
    for (let frame = 0; frame < 90 && frames.size; frame++) {
      const callbacks = [...frames.values()]; frames.clear(); callbacks.forEach(cb => cb((frame + 1) * 16));
    }
    assert.ok(Math.abs(spinRef.current.x - expected[0]) < .002 && Math.abs(spinRef.current.y - expected[1]) < .002);
    assert.equal(style.transform, undefined, 'drag cannot enlarge the dial into avatars or change hit coordinates');
  }
  cleanup(); assert.equal(handlers.size, 0);
});

test('a bank broadcast prepared at impact waits for visible human contact before taking over', () => {
  const c = shotRig();
  const origin = c.activeRenderCameraRef.current.position.set(2, 6, 8).clone();
  c.fire(.4);
  c.cueStrokeStateRef.current = { phase: 'hold', keepPlayerView: true };
  c.humanShotCamera.markImpact(c.now);
  c.topViewRef.current = true;
  assert.ok(c.resolve().position.distanceTo(origin) < 1e-8);
  c.lookModeRef.current = true;
  assert.equal(c.resolve(), null);
  c.lookModeRef.current = false;
  c.cueStrokeStateRef.current = null;
  assert.equal(c.resolve(), null);
});
