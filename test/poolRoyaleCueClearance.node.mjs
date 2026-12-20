import assert from 'node:assert/strict';
import test from 'node:test';
import { poolRoyaleCueEnvelope, poolRoyaleCuePose, solvePoolRoyaleCue } from '../webapp/src/pages/Games/poolRoyaleCueClearance.js';
import { poolRoyaleStrokeIsClear } from '../webapp/src/pages/Games/poolRoyaleCueStrokeClearance.js';
import { cueStrokeIsClear } from '../webapp/src/pages/Games/shared/cueShotClearance.js';
import { createShowoodTableGeometry } from '../webapp/src/pages/Games/shared/poolRoyaleShowoodGeometry.js';
import { mapSpinForPhysics, resolvePoolRoyalCueStrike } from '../webapp/src/pages/Games/poolRoyaleSpinUtils.js';

const R = .0525, ratio = { x: 0, z: 1 };
const common = {
  ball: { x: 0, y: R, z: 0 }, aim: ratio, radius: R, tipRadius: .009,
  buttRadius: .036, length: 1.51, clothY: 0, pull: .35,
  baseElevation: .015, maxElevation: Math.PI / 6, balls: [], boxes: []
};
const clearPoolModel = (pose, config) => poolRoyaleStrokeIsClear(pose, {
  ...config, profile: poolRoyaleCueEnvelope(config.radius, config.tipRadius, config.buttRadius)
});
const rail = { min: { x: -.8, y: 0, z: -.25 }, max: { x: .8, y: .041, z: -.091 } };

test('Pool shot keeps full legal spin and lowers contact consistently at every heading', () => {
  for (const [x, z] of [[0,1],[1,0],[0,-1],[-1,0]]) {
    const solve = spin => solvePoolRoyaleCue({ ...common, aim: { x, z }, spin });
    const center = solve({ x: 0, y: 0 });
    const wanted = { x: .17, y: -.61 };
    const result = solve(wanted);
    assert.deepEqual(result.spin, wanted);
    assert.equal(result.elevation, common.baseElevation);
    assert.ok(result.pose.tip.y < center.pose.tip.y);
    assert.ok(result.pose.back.y > result.pose.tip.y);
    assert.ok(clearPoolModel(result.pose, common));
  }
});

test('a nose-locked draw is reduced, high remains usable and the applied spin is the one physics receives', () => {
  const requested = { x: 0, y: -.75 };
  const config = { ...common, boxes: [rail] };
  const low = solvePoolRoyaleCue({ ...config, spin: requested });
  assert.equal(low.blocked, false);
  assert.equal(low.limited, true);
  assert.ok(low.spin.y > requested.y && low.spin.y <= 0);
  assert.ok(clearPoolModel(low.pose, config));
  const high = solvePoolRoyaleCue({ ...config, spin: { x: 0, y: .70 } });
  assert.equal(high.blocked, false);
  assert.equal(high.spin.y, .70);
  const angularFor = spin => resolvePoolRoyalCueStrike({ spin: mapSpinForPhysics(spin), direction: { x: 0, y: 1 }, speed: 1, radius: R }).omega.x;
  assert.ok(Math.abs(angularFor(low.spin)) < Math.abs(angularFor(requested)));
});

test('a tight blocking ball is not hit by or rendered through the shaft', () => {
  const blocker = { x: 0, y: R, z: -2 * R, radius: R };
  const config = { ...common, balls: [blocker] };
  const blocked = solvePoolRoyaleCue({ ...config, spin: { x: 0, y: -.7 } });
  assert.equal(blocked.blocked, true);
  const sideExit = solvePoolRoyaleCue({ ...config, aim: { x: 1, z: 0 }, spin: { x: 0, y: -.5 } });
  assert.equal(sideExit.blocked, false);
  assert.ok(clearPoolModel(sideExit.pose, config));
});

test('changing elevation preserves the point contacted by the leather cap', () => {
  const spin = { x: .18, y: -.45 };
  const cap = elevation => {
    const {tip,back} = poolRoyaleCuePose({ ...common, spin, elevation });
    return ['x','y','z'].map(axis => tip[axis] + (back[axis] - tip[axis]) * common.tipRadius / common.length);
  };
  const a = cap(.015), b = cap(.4);
  a.forEach((value, i) => assert.ok(Math.abs(value - b[i]) < 1e-9));
  assert.ok(Math.abs(Math.hypot(a[0], a[1] - R, a[2]) - (R + common.tipRadius)) < 1e-9);
});

test('finished release uses constrained spin and leaves the turn pending until the cue contact', async () => {
  const { readFile } = await import('node:fs/promises');
  const game = await readFile(new URL('../webapp/src/pages/Games/PoolRoyale.jsx', import.meta.url), 'utf8');
  const release = game.slice(game.indexOf('const fire = (committedPowerOverride'), game.indexOf('let aiThinkingHandle'));
  assert.ok(release.indexOf('applySpinConstraints(aimDir') < release.indexOf('setShootingState(true)'));
  assert.ok(release.indexOf('const appliedSpin = shotClearance.spin;') < release.indexOf('mapSpinForPhysics(appliedSpin)'));
  assert.equal(release.match(/applyShotAtImpact\(shotImpactPayload\)/g)?.length, 1);
  assert.match(release, /onImpact: \(\) => applyShotImpactOnce\(\)/);
  assert.match(game, /if \(shooting && !waitingForCueContact\)/);
});

test('legal left/right at a rail preserve handedness for the maximum pull', () => {
  const config = { ...common, pull: R * (0.42 / .045) + .66 * R,
    boxes: [{ ...rail, min: { ...rail.min, z: -.29 }, max: { ...rail.max, z: -.095 } }] };
  const results = [-1, 1].map(side => solvePoolRoyaleCue({ ...config, spin: { x: side * .73, y: 0 } }));
  for (let i = 0; i < results.length; i++) {
    const result = results[i];
    assert.equal(result.blocked, false);
    assert.equal(result.spin.x, i === 0 ? -.73 : .73);
    assert.ok(clearPoolModel(result.pose, config));
  }
  assert.equal(results[0].elevation, results[1].elevation);
  assert.equal(results[0].pose.tip.x, -results[1].pose.tip.x);
});


test('the rendered Showood end rail admits an elevated stroke near the cushion, but not through it', () => {
  const playLength = 1.9812;
  const radius = .05715 * 1.07 / (1.32 / 1.12) / 2;
  const showood = createShowoodTableGeometry({ playWidth: playLength / 2, playLength, ballRadius: radius });
  const boxes = showood.cushionPolygons.map(({ points }) => ({
    min: { x: Math.min(...points.map(p => p.x)), y: 0, z: Math.min(...points.map(p => p.y)) },
    max: { x: Math.max(...points.map(p => p.x)), y: .04161 * showood.fit.scale.y,
      z: Math.max(...points.map(p => p.y)) }
  }));
  for (const box of boxes) {
    if (box.max.z - box.min.z > box.max.x - box.min.x) {
      if (box.min.x + box.max.x < 0) box.min.x = -showood.footprint.width / 2;
      else box.max.x = showood.footprint.width / 2;
    } else if (box.min.z + box.max.z < 0) box.min.z = -showood.footprint.length / 2;
    else box.max.z = showood.footprint.length / 2;
  }
  const config = { ...common, boxes, radius, tipRadius: radius * (.009 / .0525),
    buttRadius: radius * (.036 / .0525), length: radius * (2.0625 / .0525),
    ball: { x: 0, y: radius, z: -playLength / 2 + 1.6 * radius },
    baseElevation: .06, pull: 2.5 * radius, spin: { x: 0, y: 0 } };
  const result = solvePoolRoyaleCue(config);
  assert.equal(result.blocked, false);
  assert.equal(result.raisedContact, true);
  assert.ok(result.spin.y > 0, 'actual applied and rendered contact sits above the cushion');
  assert.ok(clearPoolModel(result.pose, config));
  assert.equal(cueStrokeIsClear(result.pose, config), false, 'the old broad nose envelope falsely vetoed it');
  const touching = solvePoolRoyaleCue({ ...config, ball: { ...config.ball, z: -playLength / 2 + radius } });
  assert.equal(touching.blocked, true, 'solid cushion still blocks the real leather/ferrule stroke');
});

test('swept cap catches a ball in the backswing without inventing an invalid release', () => {
  const blocker = { x: 0, y: R, z: -2 * R, radius: R };
  const close = solvePoolRoyaleCue({ ...common, balls: [blocker], spin: { x: 0, y: 0 } });
  assert.equal(close.blocked, true);
  const clear = solvePoolRoyaleCue({ ...common, balls: [{ ...blocker, x: 3 * R }], spin: { x: 0, y: 0 } });
  assert.equal(clear.blocked, false);
  assert.deepEqual(clear.spin, { x: 0, y: 0 });
});
