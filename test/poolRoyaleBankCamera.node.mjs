import assert from 'node:assert/strict';
import test from 'node:test';
import { readFile } from 'node:fs/promises';
import * as THREE from '../webapp/node_modules/three/build/three.module.js';
import { framePoolRoyaleRebound, predictPoolRoyaleRebound } from '../webapp/src/pages/Games/poolRoyaleBankCamera.js';

const vec = (x, y) => new THREE.Vector2(x, y);
const cue = { id: 'cue', pos: vec(-2, -3) };
const target = { id: 'yellow', pos: vec(2, -2) };
const hit = { impact: vec(0, 5), railNormal: vec(0, -1), cueDir: vec(.2, -.8), tHit: 4 };

test('bank predicts the object after the cushion without changing the physical shot', () => {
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

test('does not override the normal camera for direct, empty or indefinitely bouncing paths', () => {
  assert.equal(predictPoolRoyaleRebound({ targetBall: target }, cue, [cue, target],
    () => { throw new Error('direct shot'); }, .05), null);
  assert.equal(predictPoolRoyaleRebound(hit, cue, [cue], () => ({impact: vec(6,2)}), .05), null);
  let casts = 0;
  assert.equal(predictPoolRoyaleRebound(hit, cue, [cue, target], () => (++casts, hit), .05), null);
  assert.equal(casts, 3);
  assert.equal(predictPoolRoyaleRebound(hit, cue, [cue, target], () => ({...hit,tHit:0}), .05), null);
});

test('confirms an object after multiple cushions and preserves each route point', () => {
  const second = { impact: vec(3, 3), railNormal: vec(-1, 0), cueDir: vec(-.2, -.8), tHit: 3 };
  const castResults = [second, {targetBall: target}];
  assert.deepEqual(predictPoolRoyaleRebound(hit, cue, [cue, target], () => castResults.shift(), .05).points,
    [cue.pos, hit.impact, second.impact, target.pos]);
});

test('Three projects both mirrored rail poses at the exact break lens and tilt, even with moving balls in portrait', () => {
  const radius = 1.42;
  for (const side of [-1,1]) for (const scale of [.75,1,1.25]) for (const [w,h] of [[360,800],[390,844],[430,932],[844,390],[932,430]]) {
    const anchor = { position: new THREE.Vector3(0, 150 * scale, side * 45 * scale),
      target: new THREE.Vector3(0, 32 * scale, 0), fov: 51 };
    const points = [vec(-21,-38*side), vec(25,12*side), vec(-13,45*side)];
    const extra = vec(-25,51*side);
    const pose = framePoolRoyaleRebound(points, { anchor, aspect:w/h, radius, scale, extras:[extra] });
    assert.equal(pose.fov, anchor.fov);
    const authored = anchor.position.clone().sub(anchor.target).normalize();
    const offset = pose.position.clone().sub(pose.target).normalize();
    assert.ok(offset.distanceTo(authored) < 1e-8);
    const camera = new THREE.PerspectiveCamera(pose.fov,w/h,.1,1000);
    camera.position.copy(pose.position);
    camera.lookAt(pose.target);
    camera.updateMatrixWorld(true);
    for (const point of [...points,extra]) {
      // Test all corners of a box larger than a rendered ball.
      for (const px of [-radius,radius]) for (const py of [-radius,radius]) for (const pz of [-radius,radius]) {
        const screen = new THREE.Vector3((point.x+px)*scale,pose.target.y+py*scale,(point.y+pz)*scale).project(camera);
        assert.ok(Math.abs(screen.x) < .89 && Math.abs(screen.y) < .86);
      }
    }
  }
});

test('only a confirmed non-break cut enters at leather impact and keeps the authored view through generic timers and replay', async () => {
  const source = await readFile(new URL('../webapp/src/pages/Games/PoolRoyale.jsx', import.meta.url), 'utf8');
  const impact = source.slice(source.indexOf('const applyShotAtImpact'), source.indexOf('const cueClearanceCache'));
  const release = source.slice(source.indexOf('const fire = (committedPowerOverride'), source.indexOf('let aiThinkingHandle'));
  assert.match(impact, /if \(shotPrediction\?\.rebound.*\n *enterTopView\(true, \{ variant: shotPrediction.rebound.keepFullTable \? 'top' : 'bank'/);
  assert.ok(impact.indexOf('enterTopView(true') < impact.indexOf('cue.vel.set'));
  assert.match(release, /const rebound = isBreakShot \? null : predictPoolRoyaleRebound\(prediction/);
  assert.doesNotMatch(release, /enterTopView\(true/);
  assert.match(release, /actionView = allowLongShotCameraSwitch && !rebound/);
  assert.match(release, /&& !\(rebound && preShotTopViewRef.current\)/);
  const genericHold = source.slice(source.indexOf('const setShootingState'), source.indexOf('const serializeVector3Snapshot'));
  assert.match(genericHold, /if \(!shooting \|\| shotPrediction\?\.rebound\) return;/);
  assert.match(source, /const anchor = rebound.broadcastAnchor \?\?= resolveRailOverheadReplayCamera/);
  assert.match(source, /const railSnapshot = bankSnapshot \?\? resolveRailOverheadReplayCamera/);
  assert.match(source, /overheadBroadcastVariantRef.current = preShotBroadcastVariant/);
});
