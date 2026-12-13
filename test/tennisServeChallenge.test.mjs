import test from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import {
  createMatch,
  neutralInput,
  setInput,
  stepMatch
} from '../shared/tennis/engine.js';

const bundled = await build({
  stdin: {
    contents:
      "export * from './serveChallenge'; export { TennisRenderer } from './render'; export {Mesh} from 'three';",
    resolveDir: fileURLToPath(
      new URL('../webapp/src/games/tennis', import.meta.url)
    )
  },
  bundle: true,
  platform: 'node',
  format: 'esm',
  write: false
});
const {
  ServeChallenge,
  goalFor,
  scoreLanding,
  OUTER,
  BULL,
  TennisRenderer,
  Mesh
} = await import(
  'data:text/javascript;base64,' +
    Buffer.from(bundled.outputFiles[0].text).toString('base64')
);

function release(run, x = run.target.x, z = run.target.z, timing = 0.5) {
  assert.ok(run.aimAt(x, z));
  const duration = 1460 - 140 * Math.floor(run.results.length / 2);
  assert.ok(run.begin(400));
  assert.ok(run.release(400 + timing * duration));
}
function waitFor(run, condition, fps = 60) {
  for (let i = 0; i < fps * 6 && !condition(); i++) run.advance(1 / fps);
  assert.ok(condition(), 'practice did not reach the requested state');
}

test('eight legal bullseyes alternate diagonals through the real service motion and confirm score once on each surface', () => {
  for (const surface of ['hard', 'clay', 'grass']) {
    for (const fps of [30, 60, 144]) {
      const sounds = [];
      const run = new ServeChallenge(surface, (cue) => sounds.push(cue));
      for (let n = 0; n < 8; n++) {
        assert.ok(run.ready);
        assert.deepEqual(run.target, goalFor(n));
        assert.ok(run.state.players[0].x * run.target.x < 0);
        assert.equal(run.state.ball.x, run.state.players[0].x);
        release(run);
        assert.equal(run.state.phase, 'toss');
        assert.equal(run.score, n * 100);
        waitFor(run, () => run.state.phase === 'rally', fps);
        assert.ok(run.speed > 0);
        assert.equal(run.score, n * 100);
        waitFor(run, () => !!run.feedback, fps);
        assert.ok(Math.abs(run.feedback.mark.z - run.target.z) < 1e-6);
        assert.ok(Math.abs(run.feedback.mark.x - run.target.x) < 1e-6);
        assert.equal(run.score, 100 * (n + 1));
        waitFor(run, () => run.done || run.ready, fps);
      }
      assert.equal(run.score, 800);
      assert.equal(run.bestStreak, 8);
      assert.equal(run.results.length, 8);
      assert.equal(run.done, true);
      assert.equal(run.begin(0), false);
      run.advance(1);
      for (const cue of ['serve', 'bounce', 'bull'])
        assert.equal(sounds.filter((c) => c === cue).length, 8);
      assert.equal(sounds.filter((c) => c === 'done').length, 1);
    }
  }
});

test('release uses the same toss and free flight as a regular service with the identical placement and power', () => {
  const run = new ServeChallenge('hard'),
    match = createMatch({ surface: 'hard', ai: false });
  release(run, -2, -4);
  setInput(match, 0, {
    ...neutralInput(),
    swing: 1,
    power: 0.675,
    placement: { x: -2, z: -4 }
  });
  stepMatch(match);
  for (let i = 0; i < 115; i++) {
    stepMatch(match);
    run.advance(1 / 120);
    assert.deepEqual(run.state.ball, match.ball);
  }
  const live = structuredClone(match);
  waitFor(run, () => run.ready);
  assert.deepEqual(match, live);
});

test('the recorded bounce determines points, including the regular legal footprint and wrong diagonal', () => {
  const target = goalFor(0);
  const at = (dx, dz = 0) =>
    scoreLanding(
      target,
      1.8,
      { x: target.x + dx, z: target.z + dz },
      false,
      80
    );
  assert.equal(at(BULL).points, 100);
  assert.equal(at(OUTER).points, 50);
  assert.equal(at(OUTER + 0.001).points, 10);
  assert.equal(at(OUTER + 0.001).tip, 'Aim left');
  assert.equal(at(-OUTER - 0.2).tip, 'Aim right');
  assert.equal(at(0, -1.7).tip, 'Aim shorter');
  assert.equal(at(0, 1.7).tip, 'Aim deeper');
  assert.equal(at(0, -2.53).points, 10);
  assert.equal(at(0, -2.54).points, 0);
  assert.equal(at(3).kind, 'Fault');
  assert.equal(at(3).tip, 'Serve diagonally left');
  assert.equal(scoreLanding(target, 1.8, null, false, 80).points, 0);
});

test('a mistimed attempt changes actual depth, misses reset the streak, the next pair is quicker', () => {
  const run = new ServeChallenge('hard');
  release(run);
  waitFor(run, () => run.ready);
  assert.equal(run.streak, 1);
  release(run, run.target.x, run.target.z, 0.1);
  waitFor(run, () => run.ready);
  assert.equal(run.results[1].points, 10);
  assert.match(run.results[1].tip, /Low meter/);
  assert.equal(run.streak, 0);
  assert.equal(run.bestStreak, 1);
  assert.ok(run.aimAt(run.target.x, run.target.z));
  run.begin(0);
  assert.equal(run.meter(660), 0.5);
  assert.equal(run.meter(1980), 0.5);
  run.release(1320);
  waitFor(run, () => run.ready);
  assert.equal(run.results[2].kind, 'Fault');
  assert.match(run.results[2].tip, /High meter/);
  assert.ok(run.results[2].mark.z < -6.4);
  assert.equal(run.score, 110);
});

test('lets repeat the same target and net faults cost one ball even after multiple bounces', () => {
  const run = new ServeChallenge('hard');
  const net = (y) => {
    release(run);
    waitFor(run, () => run.state.phase === 'rally');
    Object.assign(run.state.ball, { x: -2, z: 0.05, y, vx: 0, vy: 0, vz: -10 });
    run.advance(1 / 60);
  };
  net(0.96);
  waitFor(run, () => !!run.feedback);
  assert.equal(run.feedback.kind, 'Let');
  assert.equal(run.results.length, 0);
  waitFor(run, () => run.ready);
  assert.deepEqual(run.target, goalFor(0));
  net(0.65);
  assert.equal(run.feedback.kind, 'Fault');
  assert.equal(run.results.length, 1);
  waitFor(run, () => run.ready);
  assert.equal(run.results.length, 1);
  assert.deepEqual(run.target, goalFor(1));
});

test('cancel, second fingers, stale releases, suspension and invalid aim cannot consume a ball', () => {
  const run = new ServeChallenge('clay');
  assert.equal(run.aimAt(4.2, -1), false);
  assert.equal(run.aimAt(0, NaN), false);
  assert.equal(run.begin(NaN), false);
  run.begin(8);
  assert.equal(run.begin(9), false);
  assert.equal(run.aimAt(0, -3), false);
  run.cancel();
  assert.equal(run.release(738), false);
  run.begin(1);
  run.suspend();
  assert.equal(run.release(731), false);
  run.paused = false;
  assert.equal(run.release(900), false);
  release(run);
  assert.equal(run.release(2000), false);
  run.advance(0.82);
  run.suspend();
  const freeze = structuredClone(run.state);
  run.advance(0.9);
  assert.deepEqual(run.state, freeze);
  run.paused = false;
  waitFor(run, () => run.ready);
  assert.equal(run.results.length, 1);
});

test('the target reuses one bullseye, and the 3D mark follows the actual landing', () => {
  const run = new ServeChallenge('grass');
  const view = { target: new Mesh(), aim: new Mesh() };
  const update = () =>
    TennisRenderer.prototype.placeServeTarget.call(view, run);
  update();
  assert.equal(view.target.position.x, run.target.x);
  assert.equal(view.target.position.z, run.target.z);
  assert.equal(view.target.scale.x, OUTER);
  release(run, -2.5, -3);
  waitFor(run, () => !!run.feedback);
  for (let i = 0; i < 100; i++) update();
  assert.equal(view.target.children.length, 1);
  assert.equal(view.aim.position.x, run.feedback.mark.x);
  assert.equal(view.aim.position.z, run.feedback.mark.z);
  for (const mesh of [view.target, view.aim, view.practiceBull]) {
    mesh.geometry.dispose();
    mesh.material.dispose();
  }
});
