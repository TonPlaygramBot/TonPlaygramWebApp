import test from 'node:test';
import assert from 'node:assert/strict';
import {
  careerDrill,
  careerSession,
  drillTarget,
  freshCareer,
  matchConfig
} from '../shared/tennis/career.js';
import {
  HALF_LENGTH,
  HALF_WIDTH,
  createMatch,
  neutralInput,
  setInput,
  stepMatch
} from '../shared/tennis/engine.js';
import { advanceBall } from '../shared/tennis/physics.js';
import { TAP_POWER } from '../shared/tennis/swipe.js';

function launch(
  career,
  stroke,
  { power = 1, mode = 'career', surface = 'hard' } = {}
) {
  const config = matchConfig(mode, career, surface);
  const s = createMatch(
    { ...config, surface, seed: 10, ai: mode !== 'online' },
    mode === 'career' ? careerDrill(career, 2) : undefined
  );
  const serve = stroke === 'serve';
  if (!serve) {
    s.phase = 'rally';
    s.time = 1;
    s.rally = 1;
    Object.assign(s.players[0], { x: -2.7, z: 10.5 });
    Object.assign(s.ball, {
      x: -2.7,
      y: 1.3,
      z: 10.5,
      last: 1,
      serve: false,
      bounces: 1
    });
  }
  const placement = serve ? { x: -2.4, z: -5.7 } : { x: 2.8, z: -10.6 };
  setInput(s, 0, {
    ...neutralInput(),
    swing: 1,
    power,
    shot: serve ? 'flat' : stroke,
    placement
  });
  for (let i = 0; i < 120 && !s.events.length; i++) stepMatch(s);
  assert.equal(s.events.at(-1)?.type, serve ? 'serve' : 'hit');
  const flight = { ...s.ball };
  let landing;
  for (let i = 0; i < 480 && !landing; i++)
    advanceBall(flight, 1 / 120, surface, {
      net: () => assert.fail('shot clipped the net'),
      bounce: (impact) => {
        landing = impact;
        return false;
      }
    });
  assert.ok(landing);
  assert.ok(
    Math.hypot(landing.x - placement.x, landing.z - placement.z) < 1e-8
  );
  return s.ball;
}

test('each purchased Power level adds pace while preserving serves and rally placements', () => {
  // Keep enough credit for a fourth purchase to exercise the rank limit.
  let career = { ...freshCareer(), credits: 8 };
  for (let level = 0; level <= 3; level++) {
    if (level) career = careerSession.upgrade(career, 1);
    assert.equal(career.credits, 8 - level * 2);
    for (const surface of ['hard', 'clay', 'grass'])
      for (const [stroke, base] of Object.entries({
        serve: 20,
        flat: 25,
        topspin: 25,
        slice: 24.5
      })) {
        const ball = launch(career, stroke, { surface });
        const pace = Math.hypot(ball.vx, ball.vz);
        assert.ok(Math.abs(pace - base * (1 + 0.05 * level)) < 1e-8);
      }
  }
  assert.throws(() => careerSession.upgrade(career, 1), /training_unavailable/);
});

test('training scales with effort and leaves taps, lobs, opponents and non-career play alone', () => {
  const rookie = freshCareer();
  const trained = { ...rookie, upgrades: [0, 3, 0] };
  const medium = launch(trained, 'flat', { power: 0.55 });
  assert.ok(Math.abs(Math.hypot(medium.vx, medium.vz) - 17.8 * 1.075) < 1e-8);
  for (const stroke of ['flat', 'serve']) {
    for (const options of [
      { power: TAP_POWER },
      { mode: 'quick' },
      { mode: 'online' }
    ])
      assert.deepEqual(
        launch(trained, stroke, options),
        launch(rookie, stroke, options)
      );
  }
  assert.deepEqual(launch(trained, 'lob'), launch(rookie, 'lob'));
  const feed = (career) => {
    const s = createMatch(
      { ...matchConfig('career', career, 'hard'), seed: 23 },
      careerDrill(career, 0)
    );
    for (let i = 0; i < 300 && !s.rally; i++) stepMatch(s);
    assert.equal(s.ball.last, 1);
    assert.equal(s.rally, 1);
    return s.ball;
  };
  assert.deepEqual(feed(trained), feed(rookie));
});

function playFeeds(index, choosePlacement) {
  const task = careerDrill(freshCareer(), index);
  const state = createMatch({ seed: 12 }, task);
  let lastAttempt = -1;
  while (state.phase !== 'over' && state.time < 45) {
    if (state.phase === 'toss' && lastAttempt !== state.drill.attemptsUsed) {
      assert.equal(state.score.server, 1);
      lastAttempt = state.drill.attemptsUsed;
      const placement = choosePlacement(drillTarget(task, state.drill.score));
      if (placement)
        setInput(state, 0, {
          ...neutralInput(),
          swing: lastAttempt + 1,
          placement
        });
    }
    stepMatch(state);
  }
  assert.equal(state.phase, 'over');
  return state;
}

test('every target course can be completed with a placed return on each feed', () => {
  for (const index of [0, 3, 6, 9, 12]) {
    const { drill, winner } = playFeeds(index, ({ x, depth }) => ({
      x: x * HALF_WIDTH,
      z: -depth * HALF_LENGTH
    }));
    assert.equal(winner, 0);
    assert.equal(drill.score, drill.task.goal);
    assert.equal(drill.attemptsUsed, drill.score);
  }
});

test('an in-bounds return wide of the ring counts for defense only', () => {
  const wide = () => ({ x: 3.8, z: -10 });
  const target = playFeeds(0, wide);
  assert.equal(target.drill.score, 0);
  assert.equal(target.drill.attemptsUsed, target.drill.task.attempts);
  assert.equal(target.winner, 1);
  const defend = playFeeds(1, wide);
  assert.equal(defend.drill.score, defend.drill.task.goal);
  const missed = playFeeds(1, () => null);
  assert.equal(missed.drill.score, 0);
  assert.equal(missed.winner, 1);
});

test('the point challenge counts a won rally only after the point is decided', () => {
  const state = createMatch({}, careerDrill(freshCareer(), 2));
  // A return is landing in empty court. It remains in play until the second bounce.
  state.phase = 'rally';
  Object.assign(state.ball, {
    x: 3,
    z: -5,
    y: 0.13,
    vx: 0,
    vy: -3,
    vz: 0,
    last: 0,
    bounces: 0,
    serve: false
  });
  state.players[1].x = -5;
  state.players[1].z = -13;
  stepMatch(state);
  assert.equal(state.ball.bounces, 1);
  assert.equal(state.drill.attemptsUsed, 0);
  while (state.phase === 'rally' && state.time < 1) stepMatch(state);
  assert.equal(state.lastPoint, 0);
  assert.equal(state.drill.score, 1);
  assert.equal(state.drill.attemptsUsed, 1);
  while (state.phase === 'point' && state.time < 3) stepMatch(state);
  assert.equal(state.score.server, 1);
  assert.equal(state.drill.attemptsUsed, 1);
});
