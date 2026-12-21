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


function showoodCueConfig() {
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
  return { ...common, boxes, radius, tipRadius: radius * (.009 / .0525),
    buttRadius: radius * (.036 / .0525), length: radius * (2.0625 / .0525),
    ball: { x: 0, y: radius, z: -playLength / 2 + 1.6 * radius },
    baseElevation: .06, pull: 2.5 * radius, spin: { x: 0, y: 0 } };
}

test('the rendered Showood end rail admits an elevated stroke near the cushion, but not through it', () => {
  const config = showoodCueConfig();
  const { radius } = config;
  const result = solvePoolRoyaleCue(config);
  assert.equal(result.blocked, false);
  assert.equal(result.raisedContact, true);
  assert.ok(result.spin.y > 0, 'actual applied and rendered contact sits above the cushion');
  assert.ok(clearPoolModel(result.pose, config));
  assert.equal(cueStrokeIsClear(result.pose, config), false, 'the old broad nose envelope falsely vetoed it');
  const touching = solvePoolRoyaleCue({ ...config, ball: { ...config.ball, z: -1.9812 / 2 + radius } });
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

test('centered Showood rail bridges preserve aim and neutral spin, at both power extremes on all four rails', () => {
  const exact = showoodCueConfig();
  const { radius } = exact;
  const playLength = 1.9812;
  for (const sign of [-1, 1]) for (const side of ['long', 'end']) {
    for (const inset of [1, 1.08, 1.34]) for (const pull of [.9, 12.5]) {
      const ball = side === 'long'
        ? { x: (playLength / 4 - radius * inset) * sign, y: radius, z: -.33 }
        : { x: -.24, y: radius, z: (playLength / 2 - radius * inset) * sign };
      const aim = side === 'long' ? { x: -sign, z: 0 } : { x: 0, z: -sign };
      const opts = { ...exact, ball, aim, pull: pull * radius };
      assert.equal(solvePoolRoyaleCue(opts).blocked, true, 'reproduces the false veto on the old stance');
      const fix = solvePoolRoyaleCue({ ...opts, railBridgeElevation: Math.PI / 3 });
      assert.equal(fix.blocked, false);
      assert.equal(fix.axialContact, true);
      assert.deepEqual(fix.spin, { x: 0, y: 0 });
      assert.equal(fix.contactIndicator.y, Math.sin(fix.elevation));
      assert.ok(clearPoolModel(fix.pose, opts));
      const axis = { x: -aim.x * Math.cos(fix.elevation), y: Math.sin(fix.elevation),
        z: -aim.z * Math.cos(fix.elevation) };
      for (const key of ['x','y','z']) {
        assert.ok(Math.abs(fix.pose.tip[key] - (ball[key] + radius * axis[key])) < 1e-10,
          'leather apex lies on the actual ball surface, and the axis passes through its centre');
      }
      const strike = resolvePoolRoyalCueStrike({
        spin: mapSpinForPhysics(fix.spin), direction: { x: aim.x, y: aim.z },
        speed: Math.cos(fix.elevation), radius
      });
      assert.ok(strike.velocity.x * aim.x + strike.velocity.y * aim.z > 0);
      assert.ok(Math.hypot(strike.omega.x, strike.omega.y, strike.omega.z) < 1e-10);
    }
  }
});

test('raised rail contact never bypasses a behind-ball obstruction or changes ordinary spin', () => {
  const exact = showoodCueConfig();
  const railBridgeElevation = Math.PI / 3;
  const obstructed = {
    ...exact, railBridgeElevation, ball: { x: 0, y: exact.radius, z: 0 }, boxes: [rail],
    balls: [{ x: 0, y: exact.radius, z: -2 * exact.radius, radius: exact.radius }]
  };
  assert.equal(solvePoolRoyaleCue(obstructed).blocked, true);
  const requested = { x: 0.25, y: -0.3 };
  const open = { ...exact, ball: { x: 0, y: exact.radius, z: 0 }, spin: requested };
  assert.deepEqual(solvePoolRoyaleCue({ ...open, railBridgeElevation }), solvePoolRoyaleCue(open));
  assert.deepEqual(solvePoolRoyaleCue({ ...obstructed, spin: requested }),
    solvePoolRoyaleCue({ ...obstructed, spin: requested, railBridgeElevation: undefined }));
});

test('the mounted Showood mesh, including its pocket hardware, audits every restored stroke', async () => {
  const { createShowoodTemplate } = await import('../webapp/src/pages/Games/poolRoyaleShowoodTable.js');
  const { createPoolRoyaleRailStrokeCheck } = await import('../webapp/src/pages/Games/poolRoyaleRailStrokeMesh.js');
  const exact = showoodCueConfig();
  const { radius, tipRadius, buttRadius } = exact;
  const model = createShowoodTemplate();
  const table = new model.constructor().add(model);
  const length = 1.9812;
  const fit = createShowoodTableGeometry({ playWidth: length / 2, playLength: length, ballRadius: radius }).fit;
  model.scale.set(fit.scale.x, fit.scale.y, fit.scale.z);
  model.position.set(fit.position.x,fit.position.y,fit.position.z);
  const railMeshIsClear = createPoolRoyaleRailStrokeCheck(table, model, 0);
  const profile = poolRoyaleCueEnvelope(radius, tipRadius, buttRadius);
  const railBridgeElevation = Math.PI / 3;
  for (const sign of [-1, 1]) for (const side of ['long','end','end-jaw','side-jaw']) {
    const ball = side === 'long' || side === 'side-jaw'
      ? { x: (length / 4 - radius * 1.08) * sign, y: radius, z: side === 'long' ? -.31 : -.06 }
      : { x: side === 'end' ? -.23 : length / 4 - .09, y: radius, z: (length / 2 - radius * 1.08) * sign };
    const aim = side === 'long' || side === 'side-jaw' ? { x: -sign,z: 0 } : { x: 0,z: -sign };
    const opts = { ...exact, ball, aim, railBridgeElevation, railMeshIsClear };
    for (const pull of [.9,12.5]) {
      const fixed = solvePoolRoyaleCue({ ...opts, pull: radius * pull });
      assert.equal(fixed.blocked,false, `${side} ${sign} ${pull}`);
      assert.ok(railMeshIsClear(fixed.pose, profile));
    }
  }
  const contactTooLow = poolRoyaleCuePose({ ...exact, elevation: 0,
    ball: { x: 0, y: radius, z: -length / 2 + radius }, spin: {x:0,y:0} });
  assert.equal(railMeshIsClear(contactTooLow, profile),false,'actual horizontal stroke penetrates the real cushion');
  assert.equal(createPoolRoyaleRailStrokeCheck(table, null, 0)(contactTooLow, profile),false,'missing mesh fails closed');
});

test('controlled diagonal across Showood jaw air clears a false bounding-box collision without touching real table solids', async () => {
  const { createShowoodTemplate } = await import('../webapp/src/pages/Games/poolRoyaleShowoodTable.js');
  const { createPoolRoyaleRailStrokeCheck } = await import('../webapp/src/pages/Games/poolRoyaleRailStrokeMesh.js');
  const exact = showoodCueConfig();
  const model = createShowoodTemplate();
  const table = new model.constructor().add(model);
  const g = createShowoodTableGeometry({ playWidth: .9906, playLength: 1.9812, ballRadius: exact.radius });
  model.scale.set(g.fit.scale.x,g.fit.scale.y,g.fit.scale.z);
  model.position.set(g.fit.position.x,g.fit.position.y,g.fit.position.z);
  const railMeshIsClear = createPoolRoyaleRailStrokeCheck(table, model, 0);
  // A diagonal mouth approach adjacent to the rear-left corner jaw keeps
  // the manufactured cushion, apron and raised pocket holder as obstacles.
  const yaw = 57 * Math.PI / 180;
  const opts = { ...exact, ball: { x: -.463, y: exact.radius, z: -.910 },
    aim: { x: Math.sin(yaw), z: Math.cos(yaw) } };
  assert.equal(solvePoolRoyaleCue(opts).blocked, true);
  const witness = solvePoolRoyaleCue({ ...opts, railBridgeElevation: Math.PI / 3, railMeshIsClear });
  assert.equal(witness.blocked, false);
  assert.equal(witness.railPrecision, true);
  assert.notEqual(witness.axialContact, true);
  assert.ok(railMeshIsClear(witness.pose, poolRoyaleCueEnvelope(exact.radius, exact.tipRadius, exact.buttRadius)));
});

test('the Pool slider resets on a genuine obstruction without accepting a strike animation', async () => {
  const { readFile } = await import('node:fs/promises');
  const game = await readFile(new URL('../webapp/src/pages/Games/PoolRoyale.jsx', import.meta.url), 'utf8');
  const fire = game.slice(game.indexOf('const fire = (committedPowerOverride'), game.indexOf('let aiThinkingHandle'));
  const preflight = fire.slice(0, fire.indexOf('const appliedSpin = shotClearance.spin;'));
  assert.match(preflight, /showRuleToast\('Cue blocked[^\n]+\);\s*return false;/);
  assert.match(preflight, /if \(clampedPower === null\) return false;/);
  assert.match(fire, /return true;\s*};\s*$/);
  const handler = game.match(/onCommit: \(value\) => \{[\s\S]*?return accepted;\s*\}/)?.[0];
  assert.ok(handler);
  assert.equal(handler.match(/fireRef\.current\?\.\(committedPower\)/g)?.length,1);
  assert.match(handler,/const accepted = fireRef\.current\?\.\(committedPower\) === true;/);
  assert.match(handler,/requestAnimationFrame\(\(\) => \{\s*slider\.set\(slider\.min,[^\n]+\n\s*applyPower\(0\);/);
  assert.doesNotMatch(handler,/shotPowerRef\.current\s*=/);
});
