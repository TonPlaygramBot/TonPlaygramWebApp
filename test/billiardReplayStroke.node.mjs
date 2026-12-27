import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import test from 'node:test';
import * as THREE from '../webapp/node_modules/three/build/three.module.js';
import {
  createReplayHighlights, poseReplayCue, prepareShotReplay
} from '../webapp/src/pages/Games/shared/billiardReplay.js';

const point = x => ({ x, y: 2 - x * 0.1, z: 1 + x * 0.2 });
const rotation = new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.32, 1.4, 0, 'YXZ'));
const frame = (t, x, active = true) => ({
  t, balls: [
    { id: 'cue', active: true, pos: { x, y: 0 } },
    { id: 'target', active, pos: { x: active ? 1 : 5, y: 0 } }
  ]
});

function recording(stills, launch, pullbackDuration) {
  return {
    frames: [
      ...stills.map(t => frame(t, 0)),
      frame(launch, 1), frame(launch + 100, 2), frame(launch + 500, 3, false)
    ],
    cuePath: [
      { t: 0, pos: point(0) }, { t: launch, pos: point(1) },
      { t: launch + 100, pos: point(2) }, { t: launch + 500, pos: point(3) }
    ],
    cueStroke: {
      firstMotionFrame: stills.length,
      idle: point(-1), pull: point(-5), impact: point(0), follow: point(0.5),
      rotation: { x: rotation.x, y: rotation.y, z: rotation.z, w: rotation.w },
      pullbackDuration, strikeDuration: 120, followDuration: 40, recoverDuration: 110
    }
  };
}

for (const [sport, source, slowdown] of [
  ['Pool', recording([0, 12, 50, 76, 100], 116, 0), 1.35],
  ['Snooker', recording([0], 304, 168), 1.6]
]) {
  test(sport + ' keeps ball and trail still until contact, then preserves motion and pocket timing', () => {
    const snapshot = structuredClone(source);
    const { frames, cuePath, duration, cueStroke } = prepareShotReplay(source, slowdown);
    const { contact } = cueStroke;
    assert.equal(frames[0].t, 0);
    assert.equal(frames[1].t, contact);
    assert.equal(frames[0].balls[0].pos.x, 0);
    assert.equal(frames[1].balls[0].pos.x, 0);
    assert.ok(frames[2].t > contact && frames[2].t - contact <= 34);
    assert.equal(frames[2].balls[0].pos.x, 1);
    assert.deepEqual(cuePath.map(p => p.t), frames.slice(1).map(f => f.t));
    assert.equal(duration - frames[2].t, 500);
    const pulses = [];
    const lighting = { pulse: index => pulses.push(index), update() {} };
    const play = createReplayHighlights(frames, [{ x: 5, y: 0 }], 1, false);
    play(duration - 1, duration, 900, lighting);
    assert.deepEqual(pulses, []);
    play(duration, duration, 901, lighting);
    assert.deepEqual(pulses, [0]);
    assert.deepEqual(source, snapshot);
  });

  test(sport + ' keeps the recorded tilt, drives through contact and recovers from follow-through', () => {
    const { cueStroke } = prepareShotReplay(source, slowdown);
    const { pullEnd, contact, followEnd, recoverEnd } = cueStroke;
    const cue = new THREE.Object3D();
    const sample = t => {
      poseReplayCue(cue, cueStroke, t);
      assert.ok(cue.quaternion.equals(rotation));
      return cue.position.x;
    };
    assert.equal(sample(0), -1);
    assert.equal(sample(pullEnd), -5);
    let last = -5;
    for (let t = pullEnd + 1; t < contact; t++) {
      const x = sample(t);
      assert.ok(x > last && x < 0);
      last = x;
    }
    assert.equal(sample(contact), 0);
    assert.equal(sample(followEnd), 0.5);
    assert.equal(sample(recoverEnd), -1);
    sample(recoverEnd + 1);
    assert.equal(cue.visible, false);
    assert.equal(sample(contact), 0);
    assert.ok(cue.visible);
  });
}

test('remote snapshots keep their original timestamps and do not acquire a local strike', () => {
  const source = { frames: [frame(450, 3), frame(50, 0)], cuePath: [] };
  const replay = prepareShotReplay(source, 1.35);
  assert.deepEqual(replay.frames.map(f => f.t), [50, 450]);
  assert.equal(replay.duration, 450);
  assert.equal(replay.cueStroke, null);
  assert.equal(source.frames[0].t, 450);
});

// Exercise the actual practice UI handlers with a small table and no WebGL.
for (const game of ['PoolRoyale', 'SnookerRoyal']) {
  test(game + ' reviews only on a settled solo table and restores the current placement on Skip', () => {
    const source = readFileSync(new URL('../webapp/src/pages/Games/' + game + '.jsx', import.meta.url), 'utf8');
    const start = source.indexOf('const startShotReplay = ');
    const end = source.indexOf('const enterTopView = ', start);
    assert.ok(start > 0 && end > start);
    const ref = current => ({ current });
    const noop = () => {};
    const clip = recording([0], 250, 160);
    clip.startState = clip.frames[0].balls;
    let table = frame(0, 9).balls;
    const placed = table;
    const pocket = { start: 30 };
    let now = 120;
    const scene = {
      prepareShotReplay, createReplayHighlights, REPLAY_CUE_STROKE_SLOWDOWN: 1.35,
      BALL_R: 1, centers: [], pocketCaptureCenters: () => [], LOCK_REPLAY_CAMERA: true,
      hudRef: ref({ turn: 0 }), trainingModeRef: ref('solo'), reviewShotRef: ref(null),
      skipReplayRef: ref(null), sliderInstanceRef: ref({ dragging: false }), inHandDrag: {},
      isFreePractice: false, disposed: false, shooting: false, shotPreparationRef: ref(null), cueStrokeStateRef: ref(null),
      pendingAddress: null, shotImpactPending: false, balls: [], allStopped: () => true,
      replayBannerTimeoutRef: ref(null), replaySlateTimeoutRef: ref(null),
      replayPlaybackRef: ref(null), overheadBroadcastVariantRef: ref('top'),
      replayCameraRef: ref(null), replayFrameCameraRef: ref(null), shotReplayRef: ref(null),
      pocketDropRef: ref(new Map([[0, pocket]])), pausedPocketDrops: null,
      pocketLighting: { clear: noop }, camera: { fov: 45 }, CAMERA: { fov: 45 },
      replayFrames: { reset: noop }, replayTrail: {}, cueStick: new THREE.Object3D(),
      performance: { now: () => now }, captureBallSnapshot: () => table,
      applyBallSnapshot: snapshot => { table = snapshot; },
      updateReplayTrail: noop, primeReplayCueStick: noop, setReplayActive: noop,
      setReplayBanner: noop, setReplaySlate: noop, setReplayFoul: noop,
      storeReplayCameraFrame: noop, resetCameraForReplay: () => assert.fail('Review reset the saved camera')
    };
    runInNewContext(source.slice(start, end), scene);
    for (const [state, key, value] of [
      [scene, 'shooting', true], [scene.hudRef.current, 'inHand', true],
      [scene.trainingModeRef, 'current', 'ai'], [scene.sliderInstanceRef.current, 'dragging', true],
      [scene.replayBannerTimeoutRef, 'current', 30], [scene, 'disposed', true]
    ]) {
      const original = state[key];
      state[key] = value;
      scene.reviewShotRef.current(clip);
      assert.equal(scene.replayPlaybackRef.current, null);
      state[key] = original;
    }
    // On the second review, the practice foul has granted placement.
    // Block actual movement, including a second finger on the shot button.
    for (let i = 1; i <= 2; ++i) {
      scene.isFreePractice = true;
      const placement = game === 'PoolRoyale' && i === 2;
      scene.hudRef.current.inHand = placement;
      scene.inHandDrag.active = true;
      scene.reviewShotRef.current(clip);
      assert.equal(scene.replayPlaybackRef.current, null);
      scene.inHandDrag.active = false;
      scene.reviewShotRef.current(clip);
      assert.equal(table, clip.startState);
      const active = scene.replayPlaybackRef.current;
      assert.equal(active.postState, placed);
      scene.reviewShotRef.current(clip);
      assert.equal(scene.replayPlaybackRef.current, active);
      now += 52;
      scene.skipReplayRef.current();
      assert.equal(table, placed);
      assert.equal(scene.hudRef.current.inHand, placement);
      assert.equal(scene.overheadBroadcastVariantRef.current, 'top');
      assert.equal(scene.replayPlaybackRef.current, null);
      assert.equal(pocket.start, 30 + 52 * i);
    }
  });
}
