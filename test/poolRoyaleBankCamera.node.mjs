import assert from 'node:assert/strict';
import test from 'node:test';
import { readFile } from 'node:fs/promises';
import * as THREE from '../webapp/node_modules/three/build/three.module.js';
import { predictPoolRoyaleRebound, selectPoolRoyaleImpactView } from '../webapp/src/pages/Games/poolRoyaleBankCamera.js';

const vec = (x, y) => new THREE.Vector2(x, y);
const cue = { id: 'cue', pos: vec(-2, -3) };
const target = { id: 'yellow', pos: vec(2, -2) };

test('bank predicts the object after the cushion without changing the physical shot', () => {
  const hit = { impact: vec(0, 5), railNormal: vec(0, -1), cueDir: vec(.2, -.8) };
  const radius = .05;
  const bank = predictPoolRoyaleRebound(hit, cue, [cue, target], (origin, dir, active) => {
    assert.equal(origin.pos.y, 5 - radius * .01);
    assert.equal(dir, hit.cueDir);
    assert.deepEqual(active, [target]);
    return { targetBall: target };
  }, radius);
  assert.equal(bank.targetId, target.id);
  assert.deepEqual(bank.points.map(({x, y}) => [x,y]), [[-2,-3],[0,5],[2,-2]]);
  assert.notEqual(bank.points[2], target.pos);
  assert.equal(hit.impact.y, 5);
});

test('direct shots do not calculate or switch to the rebound camera', () => {
  assert.equal(predictPoolRoyaleRebound({ targetBall: target }, cue, [cue, target],
    () => { throw new Error('direct shot'); }, .05), null);
});

test('automatic bank cut selects the break rail, preserves explicit 2D and defers to replay', () => {
  assert.equal(selectPoolRoyaleImpactView({ targetId: target.id }, null), 'rail');
  assert.equal(selectPoolRoyaleImpactView({ keepFullTable: true }, null), 'top');
  assert.equal(selectPoolRoyaleImpactView(null, null), null);
  assert.equal(selectPoolRoyaleImpactView({ targetId: target.id }, { playing: true }), null);
});

test('the existing short-rail renderer keeps its non-vertical camera in portrait and landscape', async () => {
  const source = await readFile(new URL('../webapp/src/pages/Games/PoolRoyale.jsx', import.meta.url), 'utf8');
  const railBranch = source.slice(source.indexOf("          if (overheadVariant === 'rail')"),
    source.indexOf('          if (!overheadApplied)'));
  assert.match(railBranch, /resolveRailOverheadReplayCamera/);
  assert.match(railBranch, /camera.up.set\(0, 1, 0\)/);
  assert.doesNotMatch(source, /overheadVariant === 'bank'|framePoolRoyaleRebound/);
  const rawResolver = source.slice(source.indexOf('        const resolveRailOverheadReplayCamera ='),
    source.indexOf('        const resolveReplayCameraView ='));
  const createBroadcastCameras = source.slice(source.indexOf('function createBroadcastCameras('),
    source.indexOf('const createTripodBroadcastCamera'));
  // Execute the production rail rig and solver with a proportionally scaled
  // table. This directly exercises Three transforms, not the game renderer.
  const authoredRailFixture = new Function('THREE', 'TABLE_Y', 'BALL_R', 'PLAY_H',
    'RAIL_OVERHEAD_REPLAY_FOV', 'baseSurfaceWorldY', `
      ${createBroadcastCameras}
      const broadcastCamerasRef = { current: createBroadcastCameras({
        floorY: .2, cameraHeight: 12, shortRailZ: 9, slideLimit: 0, arenaHalfDepth: 12
      }) };
      ${rawResolver}
      return resolveRailOverheadReplayCamera;
    `)(THREE, 1, .05, 10, 72, 1);
  for (const [w,h] of [[360,800],[390,844],[430,932],[844,390],[932,430]]) {
    for (const side of ['back','front']) {
      const focus = new THREE.Vector3(0, 1, .2);
      const rail = authoredRailFixture({ focusOverride: focus, minTargetY: 1, preferredRail: side });
      const camera = new THREE.PerspectiveCamera(rail.fov,w/h,.1,100);
      camera.position.copy(rail.position);
      camera.up.set(0,1,0);
      camera.lookAt(rail.target);
      camera.updateMatrixWorld(true);
      const direction = camera.getWorldDirection(new THREE.Vector3());
      assert.ok(Math.abs(direction.z) > .25);
      assert.equal(Math.sign(direction.z), side === 'back' ? -1 : 1);
      for (const point of [cue.pos, vec(0,5), target.pos]) {
        const screen = new THREE.Vector3(point.x,1,point.y).project(camera);
        assert.ok(Math.abs(screen.x) < 1 && Math.abs(screen.y) < 1);
      }
    }
  }
});

test('bank cut happens at leather impact, not in the release setup that resets the 3D camera', async () => {
  const source = await readFile(new URL('../webapp/src/pages/Games/PoolRoyale.jsx', import.meta.url), 'utf8');
  const impact = source.slice(source.indexOf('const applyShotAtImpact'), source.indexOf('const cueClearanceCache'));
  const release = source.slice(source.indexOf('const fire = (committedPowerOverride'), source.indexOf('let aiThinkingHandle'));
  const cut = impact.indexOf('enterTopView(true, { variant: impactView })');
  assert.ok(cut > impact.indexOf('selectPoolRoyaleImpactView(shotPrediction?.rebound'));
  assert.ok(cut < impact.indexOf('cue.vel.set'), 'cushion/target can be in the first simulated frame');
  assert.match(release, /const rebound = predictPoolRoyaleRebound\(prediction/);
  assert.doesNotMatch(release, /enterTopView\(true/);
  assert.match(release, /actionView = allowLongShotCameraSwitch && !rebound/);
  const genericHold = source.slice(source.indexOf('const setShootingState'), source.indexOf('const serializeVector3Snapshot'));
  assert.match(genericHold, /if \(!shooting \|\| shotPrediction\?\.rebound\) return;/);
  assert.match(genericHold, /enterTopView\(true, \{ variant: 'rail' \}\)/);
  assert.match(genericHold, /else if \(!preShotTopViewRef.current\) \{\s+exitTopView\(true\)/);
  assert.match(genericHold, /topViewLockedRef.current = preShotTopViewLockRef.current/);
  assert.match(source, /if \(!shotPrediction\?\.rebound\) enterTopView\(true, \{ variant: 'rail' \}\)/);
  assert.match(source, /setShootingState\(false\);[\s\S]{0,600}shotPrediction = null;/);

});
