import test from 'node:test';
import assert from 'node:assert/strict';
import {
  careerDrill,
  drillTarget,
  freshCareer
} from '../shared/tennis/career.js';
import {
  HALF_LENGTH,
  HALF_WIDTH,
  createMatch,
  neutralInput,
  setInput,
  stepMatch
} from '../shared/tennis/engine.js';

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
