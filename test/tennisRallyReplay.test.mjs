import test from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import {
  createMatch,
  setInput,
  neutralInput,
  advance
} from '../shared/tennis/engine.js';
import { aiSpeed, planAiShot } from '../shared/tennis/ai.js';

const bundle = await build({
  stdin: {
    contents:
      "export * from './replay'; export {freshStats,collectStats} from './feedback';export {TennisRenderer} from './render'; export {Group} from 'three';",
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
  RallyRecorder,
  RallyPlayback,
  overhead,
  setExhibitionLevel,
  TennisRenderer,
  Group,
  freshStats,
  collectStats
} = await import(
  'data:text/javascript;base64,' +
    Buffer.from(bundle.outputFiles[0].text).toString('base64')
);

function playGame(interval = 1) {
  const s = createMatch({ ai: true, difficulty: 1, seed: 2, surface: 'clay' });
  const recorder = new RallyRecorder();
  let swing = 0;
  for (let tick = 0; tick < 120 * 90 && s.phase !== 'over'; tick++) {
    if (
      s.phase === 'serve' ||
      (s.phase === 'rally' &&
        s.ball.last === 1 &&
        s.rally < 7 &&
        s.players[0].queued <= s.time)
    ) {
      setInput(s, 0, {
        ...neutralInput(),
        swing: ++swing,
        aim: swing % 2 === 0 ? 0.55 : -0.44,
        power: 0.46,
        shot: swing % 3 === 0 ? 'flat' : 'topspin'
      });
    }
    advance(s, 1 / 120);
    if (tick % interval === 0 || s.phase === 'over') recorder.record(s);
  }
  return { s, recorder };
}

test('best real exchange is replayable on all seats without replaying scores or events', () => {
  const { s, recorder } = playGame();
  assert.equal(s.phase, 'over');
  const frozen = structuredClone(s);
  const clip = recorder.best;
  assert.equal(clip.shots, s.bestRally);
  assert.equal(clip.surface, 'clay');
  assert.equal(clip.frames[0].phase, 'toss');
  assert.equal(clip.winner, s.lastPoint);
  const reel = new RallyPlayback(clip);
  assert.equal(reel.state.score.server, clip.server);
  assert.equal(reel.state.review, null);
  assert.deepEqual(reel.state.events, []);
  while (reel.playing) reel.tick(1 / 60);
  assert.equal(reel.done, true);
  assert.deepEqual(reel.state.ball, clip.frames.at(-1).ball);
  assert.equal(reel.state.pointCount, 0);
  assert.deepEqual(s, frozen);
  s.players[0].x = 999;
  s.ball.x = 888;
  assert.notEqual(clip.frames.at(-1).ball.x, s.ball.x);
  assert.notEqual(clip.frames.at(-1).players[0].x, s.players[0].x);
});

test('motion recorded through socket-rate snapshots is bounded, suppresses duplicate snapshots and sees the same winner', () => {
  const dense = playGame(),
    sparse = playGame(17);
  assert.deepEqual(sparse.s, dense.s);
  const clip = sparse.recorder.best;
  assert.equal(clip.shots, dense.recorder.best.shots);
  assert.equal(clip.point, dense.recorder.best.point);
  assert.equal(clip.winner, dense.recorder.best.winner);
  const frame = clip.frames[4];
  assert.equal('inputs' in frame, false);
  assert.equal('queuedInput' in frame.players[0], false);
  for (let i = 0; i < 120; i++) sparse.recorder.record(sparse.s);
  assert.equal(sparse.recorder.best, clip);
  assert.ok(clip.frames.length < dense.recorder.best.frames.length);
});

test('pause, speed, restart and seeking clamp the cursor without mutating samples', () => {
  const clip = playGame(6).recorder.best,
    saved = structuredClone(clip);
  const reel = new RallyPlayback(clip);
  reel.tick(1);
  assert.equal(reel.elapsed, 0.5);
  reel.toggle();
  reel.tick(10);
  assert.equal(reel.elapsed, 0.5);
  reel.seek(-1);
  assert.equal(reel.elapsed, 0);
  reel.toggle();
  reel.rate = 0.25;
  reel.tick(1);
  assert.equal(reel.elapsed, 0.25);
  reel.seek(NaN);
  assert.equal(reel.elapsed, 0.25);
  reel.seek(400);
  assert.equal(reel.done, true);
  reel.toggle();
  assert.equal(reel.elapsed, 0);
  assert.equal(reel.playing, true);
  const i = clip.frames.findIndex(
    (f, i) => f.phase === 'rally' && clip.frames[i + 1].rally === f.rally
  );
  const a = clip.frames[i],
    b = clip.frames[i + 1];
  reel.seek((a.t + b.t) * 0.5 - clip.frames[0].t);
  assert.ok(Math.abs(reel.state.ball.x - (a.ball.x + b.ball.x) * 0.5) < 1e-8);
  assert.ok(Math.abs(reel.state.ball.y - (a.ball.y + b.ball.y) * 0.5) < 0.01);
  assert.deepEqual(clip, saved);
});

test('an extended exchange keeps a fixed tail and interrupted points cannot splice into the next recording', () => {
  const recorder = new RallyRecorder(),
    s = createMatch({ ai: false });
  s.phase = 'rally';
  s.rally = 14;
  for (let i = 0; i < 120 * 70; i++) {
    s.time = i / 120;
    s.ball.x = Math.sin(s.time);
    recorder.record(s);
  }
  s.time += 0.05;
  s.pointCount++;
  s.phase = 'point';
  s.lastPoint = 0;
  recorder.record(s);
  const first = recorder.best;
  assert.ok(first.duration > 11.8 && first.duration <= 12);
  assert.ok(first.frames.length <= 336);
  s.phase = 'rally';
  s.rally = 22;
  s.time += 0.1;
  recorder.record(s);
  s.time += 2;
  s.phase = 'over';
  s.lastPoint = 1;
  s.pointCount++;
  recorder.record(s);
  assert.equal(recorder.best, first);
  assert.equal(new RallyRecorder().best, null);
});

test('no playable replay is created from faults, disconnects or rejoining results', () => {
  const rec = new RallyRecorder(),
    s = createMatch({ ai: false });
  s.phase = 'toss';
  rec.record(s);
  s.phase = 'rally';
  s.time += 0.4;
  rec.record(s);
  s.phase = 'fault';
  s.time += 0.4;
  rec.record(s);
  s.phase = 'over';
  s.time += 0.4;
  s.pointCount++;
  s.lastPoint = 0;
  s.rally = 1;
  rec.record(s);
  assert.equal(rec.best, null);
  const after = new RallyRecorder();
  after.record(s);
  assert.equal(after.best, null);
});

test('one dynamic trajectory buffer, no line through shot changes and the local baseline on the right', () => {
  const clip = playGame(5).recorder.best,
    reel = new RallyPlayback(clip);
  const view = { root: new Group(), seat: 0 };
  const trace = (p) => TennisRenderer.prototype.traceReplay.call(view, p);
  trace();
  assert.equal(view.root.children.length, 0);
  reel.seek(1.1);
  trace(reel);
  const line = view.root.children[0];
  assert.ok(line.visible);
  assert.ok(line.geometry.drawRange.count > 2);
  const transition = clip.frames.findIndex((f) => f.rally === 2);
  reel.seek(clip.frames[transition].t - clip.frames[0].t + 0.001);
  trace(reel);
  assert.equal(view.root.children.length, 1);
  assert.equal(line.geometry.drawRange.count, 2);
  trace();
  assert.equal(line.visible, false);
  assert.deepEqual(overhead(1, 10, 0), overhead(-1, -10, 1));
  assert.ok(overhead(0, 10, 0).x > 32);
  line.geometry.dispose();
  line.material.dispose();
});

test('exhibition difficulty switches existing policies while locked career and online configs remain intact', () => {
  const s = createMatch({ ai: true }),
    before = structuredClone(s);
  const speed = [],
    pace = [];
  for (const level of [0, 1, 2]) {
    assert.equal(setExhibitionLevel(s, level), true);
    pace.push(planAiShot(s, 0.5, true).power);
    speed.push(aiSpeed(s.config.difficulty));
  }
  assert.deepEqual(speed, [5.7, 6.8, 7.7]);
  assert.ok(pace[0] < pace[1] && pace[1] < pace[2]);
  assert.deepEqual(s, before);
  for (const level of [3, -1, 1.5, NaN])
    assert.equal(setExhibitionLevel(s, level), false);
  s.drill = {};
  assert.equal(setExhibitionLevel(s, 0), false);
  assert.equal(setExhibitionLevel(createMatch({ ai: false }), 0), false);
  delete s.drill;
  s.phase = 'over';
  assert.equal(setExhibitionLevel(s, 0), false);
});

test('result breakdown counts actual contacts once and does not count a service fault as a drive', () => {
  const stats = freshStats(),
    state = createMatch();
  state.events = [
    { id: 1, type: 'serve', label: 'flat', seat: 0 },
    { id: 2, type: 'fault', label: 'Net', seat: 0 },
    { id: 3, type: 'serve', label: 'flat', seat: 0 },
    { id: 4, type: 'hit', label: 'slice', seat: 1 },
    { id: 5, type: 'hit', label: 'topspin', seat: 0 },
    { id: 6, type: 'hit', label: 'lob', seat: 1 },
    { id: 7, type: 'hit', label: 'flat', seat: 0 }
  ];
  collectStats(stats, state);
  collectStats(stats, structuredClone(state));
  assert.deepEqual(stats.shots, [4, 2]);
  assert.deepEqual(stats.strokes, {
    serve: [2, 0],
    slice: [0, 1],
    topspin: [1, 0],
    lob: [0, 1],
    flat: [1, 0]
  });
});
