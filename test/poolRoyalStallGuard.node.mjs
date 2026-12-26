import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { createMotionStallGuard } from '../webapp/src/games/shared/motionStallGuard.ts';

// Execute the actual route's time clamp and end-of-shot branch. Movement
// samples are controlled so that the fallback can be forced without WebGL.
const route = readFileSync(new URL('../webapp/src/pages/Games/PoolRoyale.jsx', import.meta.url), 'utf8');
const clamp = route.slice(route.indexOf('function resolvePoolRoyalPhysicsFrameStep('),
  route.indexOf('function stepPoolRoyalBallMotion('));
const settle = route.slice(route.indexOf('const waitingForCueContact ='),
  route.indexOf('if (!ENABLE_POCKET_UNDERBALLS && pocketDropRef.current.size', route.indexOf('const waitingForCueContact =')));
const constants = ['MAX_FRAME_SCALE', 'MIN_FRAME_SCALE', 'MAX_PHYSICS_SUBSTEPS', 'STUCK_SHOT_TIMEOUT_MS', 'PHYSICS_BASE_STEP']
  .map(name => route.match(new RegExp('const ' + name + ' = [^;]+;'))[0]).join('\n');
const makeTurn = new Function('createMotionStallGuard','freeLocalTable', constants + clamp + `
  const localStall = createMotionStallGuard(STUCK_SHOT_TIMEOUT_MS, PHYSICS_BASE_STEP * 1000);
  const BALL_R = 1, STOP_FINAL_EPS = 0.01, shooting = true;
  const isPoolRoyalBallMoving = b => b.moving;
  const console = { warn() {} };
  return (ball, now, dt, shotStartedAt = 1, shotApplied = true) => {
    const cueStrokeStateRef = { current: { shotApplied } }, balls = [ball];
    const { frameScale } = resolvePoolRoyalPhysicsFrameStep(dt, balls);
    let resolutions = 0;
    const resolve = () => resolutions++;
    ${settle}
    return resolutions;
  };
`);

test('late contact can resolve normally on free Pool, while other clocks retain the old timeout', () => {
  const free = makeTurn(createMotionStallGuard, true);
  const other = makeTurn(createMotionStallGuard, false);
  const ball = {active:true, moving:true, pos:{x:0,y:0}};
  for (let n = 1; n <= 120; n++) {
    ball.pos.y++;
    assert.equal(free(ball, 650*n, 650), 0);
    if (n <= 7) assert.equal(other(ball, 650*n, 650), Number(n === 7));
  }
  ball.moving = false;
  assert.equal(free(ball, 90000, 16, 1, false), 0);
  assert.equal(free(ball, 90001, 16), 1);
});

test('the free Pool fallback counts only frozen simulated time at different frame rates', () => {
  for (const dt of [1000/120, 1000/60, 1000/30, 650]) {
    const step = makeTurn(createMotionStallGuard, true);
    const ball = {active:true, moving:true, pos:{x:0,y:0}};
    const frames = Math.ceil(4500 / Math.min(dt,40));
    for (let i = 0; i < frames; i++) assert.equal(step(ball, 1 + i*dt, dt), 0);
    ball.lift = 0.1;
    for (let i = 0; i < frames; i++) assert.equal(step(ball, 1 + (frames+i)*dt, dt), 0);
    assert.equal(step(ball, 1 + frames*2*dt, dt), 1);
    assert.equal(step(ball, 123000, dt, 122990), 0);
  }
});
