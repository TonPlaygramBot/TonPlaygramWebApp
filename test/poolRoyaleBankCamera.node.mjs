import assert from 'node:assert/strict';
import test from 'node:test';
import { readFile } from 'node:fs/promises';
import * as THREE from '../webapp/node_modules/three/build/three.module.js';
import { framePoolRoyaleRebound, predictPoolRoyaleRebound } from '../webapp/src/pages/Games/poolRoyaleBankCamera.js';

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

test('the real Three camera projects the cue, rail and object inside portrait and landscape test viewports', () => {
  for (const [w,h] of [[360,800],[390,844],[430,932],[844,390],[932,430]]) {
    const points = [cue.pos, vec(0,5), target.pos, vec(2.1, -3.8)];
    const fov = 45;
    const frame = framePoolRoyaleRebound(points, { aspect:w/h, fov, radius:.05, tableWidth:6 });
    const camera = new THREE.PerspectiveCamera(fov,w/h,.1,100);
    camera.position.set(frame.x, frame.height, frame.z);
    camera.up.set(0,0,1);
    camera.lookAt(frame.x,0,frame.z);
    camera.updateMatrixWorld(true);
    for (const point of points) {
      const screen = new THREE.Vector3(point.x,0,point.y).project(camera);
      assert.ok(Math.abs(screen.x) < 1 && Math.abs(screen.y) < 1);
    }
  }
});

test('bank cut happens at leather impact, not in the release setup that resets the 3D camera', async () => {
  const source = await readFile(new URL('../webapp/src/pages/Games/PoolRoyale.jsx', import.meta.url), 'utf8');
  const impact = source.slice(source.indexOf('const applyShotAtImpact'), source.indexOf('const cueClearanceCache'));
  const release = source.slice(source.indexOf('const fire = (committedPowerOverride'), source.indexOf('let aiThinkingHandle'));
  assert.match(impact, /if \(shotPrediction\?\.rebound.*\n *enterTopView\(true,/);
  assert.match(release, /const rebound = predictPoolRoyaleRebound\(prediction/);
  assert.doesNotMatch(release, /enterTopView\(true/);
  assert.match(release, /actionView = allowLongShotCameraSwitch && !rebound/);
  const genericHold = source.slice(source.indexOf('const setShootingState'), source.indexOf('const serializeVector3Snapshot'));
  assert.match(genericHold, /if \(!shooting \|\| shotPrediction\?\.rebound\) return;/);

});
