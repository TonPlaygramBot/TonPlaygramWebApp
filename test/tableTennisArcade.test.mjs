import assert from 'node:assert/strict';
import test from 'node:test';
import { careerDrill, drillTarget } from '../shared/racketDrills.js';
import {
  advance,
  createMatch,
  HALF_LENGTH,
  HALF_WIDTH,
  setInput
} from '../shared/tabletennis/engine.js';

function playTrial(state, act = () => {}) {
  const previous = state.practice.attemptsUsed;
  for (let frame = 0; frame < 1200; frame++) {
    act(state);
    advance(state, 1 / 60);
    if (state.practice.attemptsUsed > previous) return;
  }
  assert.fail('Trial did not finish');
}

const task = (index) =>
  careerDrill({ round: 0, tour: 0, completed: false }, index);

test('serving to each marked zone clears every placement drill on actual table bounces', () => {
  for (const index of [0, 3, 6, 9, 12]) {
    const drill = task(index);
    const state = createMatch({}, drill);
    for (let count = 0; count < drill.goal; count++) {
      const zone = drillTarget(drill, count);
      playTrial(state, () => {
        if (state.phase === 'serve')
          setInput(state, 0, {
            swing: state.inputs[0].swing + 1,
            target: { x: zone.x * HALF_WIDTH, z: -zone.depth * HALF_LENGTH }
          });
      });
      assert.equal(state.practice.score, count + 1);
      assert.equal(state.practice.attemptsUsed, count + 1);
    }
    assert.equal(state.phase, 'over');
    assert.equal(state.winner, 0);
  }
});

test('missing the marked zone consumes one chance and leaves the same target', () => {
  const drill = task(3);
  const state = createMatch({}, drill);
  for (let count = 0; count < drill.attempts; count++) {
    playTrial(state, () => {
      if (state.phase === 'serve')
        setInput(state, 0, {
          swing: state.inputs[0].swing + 1,
          target: { x: 0.6, z: -1.2 }
        });
    });
    assert.equal(state.practice.score, 0);
    assert.equal(state.practice.attemptsUsed, count + 1);
  }
  assert.equal(state.phase, 'over');
  assert.equal(state.winner, 1);
});

test('defense feeds require a manual return that lands on the other side', () => {
  const state = createMatch({}, task(1));
  playTrial(state);
  assert.equal(state.practice.score, 0);
  for (let i = 0; i < 2; i++) {
    playTrial(state, () => {
      if (
        state.phase === 'rally' &&
        state.ball.last === 1 &&
        state.ball.bounces === 1
      )
        setInput(state, 0, {
          swing: state.inputs[0].swing + 1,
          target: { x: 0, z: -0.9 }
        });
    });
  }
  assert.equal(state.practice.score, 2);
  assert.equal(state.practice.attemptsUsed, 3);
  assert.equal(state.phase, 'over');
  assert.equal(state.winner, 0);
});

test('point challenge plays a rally to its point decision and then changes server', () => {
  const state = createMatch({}, task(2));
  setInput(state, 0, { swing: 1, target: { x: 0.74, z: -0.1 } });
  while (state.ball.serveStage < 2 && state.time < 10) advance(state, 1 / 60);
  assert.equal(state.phase, 'rally');
  assert.equal(state.practice.attemptsUsed, 0);
  playTrial(state);
  assert.equal(state.message, 'Unreturned');
  assert.equal(state.practice.score, 1);
  while (state.phase === 'point') advance(state, 1 / 60);
  assert.equal(state.score.server, 1);
});
