import test from 'node:test';
import assert from 'node:assert/strict';
import * as court from '../shared/tennis/engine.js';
import * as table from '../shared/tabletennis/engine.js';
import { downTime, gravity } from '../shared/tabletennis/physics.js';

function volley(patch) {
  const s = court.createMatch({ ai: true, difficulty: 2, seed: 4 });
  Object.assign(s, { phase: 'rally', rally: 2, aiThink: 0 });
  Object.assign(s.ball, {
    last: 0,
    serve: false,
    bounces: 0,
    x: 0,
    z: -7,
    y: 1.5,
    vx: 0,
    vz: -8,
    vy: 0,
    ...patch
  });
  Object.assign(s.players[1], { x: s.ball.x, z: s.ball.z });
  Object.assign(s.players[0], { x: 2, targetX: 2, z: 8 });
  return s;
}

test('a clear miss is left to the line judge while marginal balls and rebounds are contested', () => {
  for (const motion of [
    { z: -9, vz: -10 },
    { x: 3.7, vx: 4 }
  ]) {
    const s = volley(motion);
    court.stepMatch(s);
    assert.equal(s.ball.last, 0);
    assert.equal(s.phase, 'rally');
    assert.deepEqual(s.score.points, [0, 0]);
    for (let i = 0; i < 100 && s.phase === 'rally'; i++) court.stepMatch(s);
    assert.equal(s.lastPoint, 1);
    assert.ok(s.events.some((e) => e.type === 'bounce'));
    assert.equal(
      s.events.some((e) => e.type === 'hit'),
      false
    );
  }
  for (const motion of [
    { x: 3.8, vx: 1 },
    { z: -9, vz: -10, bounces: 1 }
  ]) {
    const s = volley(motion);
    court.stepMatch(s);
    assert.equal(s.ball.last, 1);
    assert.equal(s.rally, 3);
  }
});

test('a high volley becomes a flat drive with a stable recovery target on the open wing', () => {
  const s = volley({ x: 2.5 });
  court.stepMatch(s);
  assert.equal(s.events.at(-1).label, 'flat');
  const p = s.players[1];
  assert.ok(p.targetX < 0 && p.targetZ < -9);
  const anchor = [p.targetX, p.targetZ],
    x = p.x;
  court.advance(s, 0.18);
  assert.deepEqual([p.targetX, p.targetZ], anchor);
  assert.ok(p.x < x && x - p.x <= 7.7 * 0.18);
});

test('table tennis AI varies legal services, mirrors them across ends and discards stale targets', () => {
  const depths = new Set();
  for (const seed of [1, 2, 4, 40, 700, 910]) {
    let target;
    for (const sign of [1, -1]) {
      const s = table.createMatch({ firstServer: 1, seed });
      s.endsSwapped = s.score.endsSwapped = sign < 0;
      for (const p of s.players) p.z *= sign;
      s.ball.z *= sign;
      s.inputs[0].autoHit = false;
      s.inputs[1].target = { x: 0.74, z: 0.07 };
      for (let n = 0; n < 720 && s.ball.serveStage < 2; n++)
        table.advance(s, 1 / 240);
      assert.equal(s.ball.serveStage, 2);
      assert.equal(s.phase, 'rally');
      const { x, z } = s.serveInput.target;
      assert.ok(Math.abs(s.ball.x - x) < 0.02 && Math.abs(s.ball.z - z) < 0.04);
      assert.ok(z * sign > 0.45);
      if (target) assert.deepEqual([x, z * sign], target);
      target = [x, z * sign];
      depths.add(z * sign);
      assert.deepEqual(
        s.events.filter((e) => e.type === 'bounce').map((e) => e.seat),
        [1, 0]
      );
    }
  }
  assert.equal(depths.size, 2);
});

function tableReturn(patch = {}, sign = 1) {
  const s = table.createMatch({ ai: true, difficulty: 2 });
  Object.assign(s, {
    phase: 'rally',
    rally: 5,
    aiThink: 0,
    endsSwapped: sign < 0
  });
  s.score.endsSwapped = s.endsSwapped;
  Object.assign(s.ball, {
    last: 0,
    serve: false,
    bounces: 1,
    x: 0,
    z: -sign,
    y: 0.9,
    vz: -sign * 2,
    vy: 0,
    vx: 0,
    ...patch
  });
  for (const p of s.players) p.z *= sign;
  s.players[1].x = s.ball.x;
  s.inputs[0].autoHit = false;
  return s;
}

test('the table opponent cannot react or hit before its reaction deadline, even with the paddle in range', () => {
  const s = tableReturn({ x: 0.15, y: 1.02 });
  s.players[1].x = 0;
  s.aiThink = 0.08;
  const idle = structuredClone(s.players[1]);
  table.advance(s, 0.05);
  assert.deepEqual(s.players[1], idle);
  assert.equal(s.ball.last, 0);
  table.advance(s, 0.05);
  assert.equal(s.ball.last, 1);
  assert.equal(s.events.at(-1).label, 'drive');
  assert.ok(s.players[1].swingAt >= 0.08);
});

test('the table opponent takes a reachable rising smash, but cushions a stretched return immediately', () => {
  const high = tableReturn({ y: 0.88, vy: 2.9 });
  const wide = structuredClone(high);
  wide.players[1].x = -0.36;
  wide.ball.vx = 2;
  table.advance(high, 1 / 240);
  table.advance(wide, 1 / 240);
  assert.equal(high.ball.last, 0);
  assert.equal(wide.events.at(-1).label, 'backspin');
  table.advance(high, 0.1);
  assert.equal(high.events.at(-1).label, 'smash');
  assert.ok(high.players[1].hitY >= 1.12);
});

test('an early diagonal uses a real legal bounce and one execution error on either end', () => {
  for (const sign of [1, -1]) {
    const s = tableReturn({ x: 0.5 * sign, z: -0.86 * sign, vy: 0.6 }, sign);
    s.aiAim = 0.77;
    s.aiError = 0.015;
    table.advance(s, 1 / 240);
    assert.equal(s.events.at(-1).label, 'backspin');
    const { target } = s.inputs[1],
      b = s.ball;
    const t = downTime(
      b.y,
      b.vy,
      table.TABLE_HEIGHT + table.BALL_RADIUS,
      gravity(b)
    );
    assert.ok(
      target.x * sign < 0 && target.z * sign > 0 && target.z * sign < 0.25
    );
    assert.ok(Math.abs(b.x + b.vx * t - target.x - 0.015) < 1e-6);
    for (let i = 0; i < 240 && b.bounces === 0; i++) table.advance(s, 1 / 240);
    assert.equal(b.bounces, 1);
    assert.equal(s.phase, 'rally');
    assert.deepEqual(
      s.events.map((e) => e.type),
      ['hit', 'bounce']
    );
  }
});
