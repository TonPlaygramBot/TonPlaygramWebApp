import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';
import ts from 'typescript';
import { build } from 'esbuild';
import { advance, createMatch, neutralInput, setInput, side } from '../shared/tennis/engine.js';
import { beginSwipe, readSwipe, sampleSwipe } from '../shared/tennis/swipe.js';

const dir = new URL('../webapp/src/games/tennis/', import.meta.url);
const bundled = await build({
  stdin: { contents: "export * from './footwork'; export * from './automaticStroke'; export {FootworkPad} from './FootworkPad'; export {nextSwingId} from './courtRead';",
    resolveDir: fileURLToPath(dir) },
  platform: 'node', bundle: true, format: 'esm', write: false, define: { 'process.env.NODE_ENV': '"production"' }
});
const { automaticStroke, automaticSwipe, forwardSliceDirection, Footwork, FootworkPad, runLocation, runTarget, nextSwingId, canRun } =
  await import('data:text/javascript;base64,' + Buffer.from(bundled.outputFiles[0].text).toString('base64'));
const jsx = readFileSync(new URL('Game.tsx', dir), 'utf8');
const ref = current => ({ current });
function fragment(first, after) {
  const from = jsx.indexOf(first);
  const to = jsx.indexOf(after, from);
  assert.ok(from > 0 && to > from);
  return jsx.slice(from, to);
}

// Execute the real stroke callbacks alongside the left-thumb control.
const callbacks = ts.transpileModule(
  fragment('  const clearStroke = () =>', '  const clearTouch = () =>') +
  fragment('  const release = (power:', '  const openRoom =') +
  fragment('  const finishCourtTouch =', '  useEffect(') +
  '\nglobalThis.fire = finishCourtTouch; globalThis.strokeMove = move; globalThis.abort = cancelCourtTouch;',
  { compilerOptions: { target: ts.ScriptTarget.ES2022 } }
).outputText;

function rig(seat, width = 390) {
  const state = createMatch({ ai: false });
  state.phase = 'rally';
  state.time = state.phaseAt = 2;
  Object.assign(state.ball, { x: 0, y: 1.7, z: -8 * side(seat), vx: 0, vy: 13,
    vz: side(seat) * 10, bounces: 0, serve: false, last: 1 - seat });
  const input = ref({ ...neutralInput(), assist: false });
  const frame = ref(state), control = new Footwork();
  const pad = FootworkPad({ state, frame, input, control, seat, enabled: true, hints: true }).props;
  const rect = { left: 14, top: 590, width: (width - 38) / 2.15, height: 120 };
  const currentTarget = {
    clientWidth: width, clientHeight: 650, getBoundingClientRect: () => rect, setPointerCapture() {}, hasPointerCapture: () => false
  };
  const event = (u, v, pointerId = 7) => ({
    pointerId, button: 0, clientX: rect.left + rect.width * u, clientY: rect.top + rect.height * v,
    timeStamp: 90, nativeEvent: {}, currentTarget, preventDefault() {}
  });
  const context = { input, frame, own: seat, side, nextSwingId, nextSwing: ref(0),
    automaticStroke, automaticSwipe, forwardSliceDirection, gestureViewport:ref({width,height:650}),
    precision: ref(null), charging: ref(true), canHit: () => true, touches: ref(new Set([8])),
    pointer: ref(8), gesture: ref(beginSwipe(170, 490, 0, width)),
    sampleSwipe, readSwipe, setCharge() {}, setAim() {}, unlock() {},
    renderer: ref({ shotDirection: (x, y) => ({ x: x * side(seat), z: -side(seat) }) })
  };
  vm.runInNewContext(callbacks, context);
  return { state, frame, input, control, pad, event, context };
}

test('manual half court follows the screen, including a mirrored second seat and runs outside the lines', () => {
  for (const seat of [0, 1]) {
    for (const u of [0, .3, .5, 1]) for (const v of [.2, .7, 1]) {
      const target = runTarget(seat, u, v);
      const p = runLocation(seat, target);
      assert.ok(Math.abs(p.u - u) < 1e-9 && Math.abs(p.v - v) < 1e-9);
      assert.equal(Math.sign(target.x * side(seat)) || 0, Math.sign(u - .5));
    }
    assert.equal(runTarget(seat, -1, 2).x * side(seat), -5.2);
    assert.equal(runTarget(seat, .3, -1).z * side(seat), 1.8);
    assert.equal(runTarget(seat, Infinity, .4), null);
  }
});

test('a fast movement tap survives a room sync delay without a phantom return', () => {
  for (const seat of [0, 1]) for (const width of [360, 390, 430]) {
    const { state, input, pad, event, control } = rig(seat, width);
    const player = state.players[seat], start = { x: player.x, z: player.z };
    pad.onPointerDown(event(.4, .4));
    pad.onPointerUp(event(.84, .52));
    pad.onLostPointerCapture(event(.1, .1));
    advance(state, .14);
    control.sync(state, seat, input.current);
    setInput(state, seat, input.current);
    advance(state, .1);
    const target = runTarget(seat, .84, .52);
    assert.ok(Math.hypot(player.targetX - target.x, player.targetZ - target.z) < 1e-8);
    assert.ok(Math.hypot(player.x - start.x, player.z - start.z) > .5);
    assert.equal(player.swingId, 0);
    assert.equal(player.queuedInput, null);
    assert.equal(input.current.swing, 0);
  }
});

test('a court swipe queues exactly one physical return while the other thumb keeps running', () => {
  for (const seat of [0, 1]) for (const fps of [30, 60, 120]) {
    const { state, input, pad, event, context } = rig(seat);
    const p = state.players[seat];
    Object.assign(state.ball, { x: p.x, z: p.z - side(seat), y: 1.2, vy: 1, vz: side(seat), bounces: 1 });
    pad.onPointerDown(event(.25, .55));
    const before = input.current.moveX;
    const swipe = { ...event(.9, .4, 8), clientX: 215, clientY: 337 };
    context.strokeMove(swipe);
    assert.equal(input.current.moveX, before);
    context.fire(swipe);
    assert.equal(input.current.moveX, before);
    assert.equal(input.current.swing, 1);
    setInput(state, seat, input.current);
    const queued = structuredClone(p.queuedInput);
    pad.onPointerMove(event(.78, .72));
    pad.onPointerUp(event(.78, .72));
    assert.ok(input.current.moveX * side(seat) > 0);
    setInput(state, seat, input.current);
    assert.deepEqual(p.queuedInput, queued);
    advance(state, 1 / fps);
    assert.equal(state.ball.last, seat);
    assert.equal(p.swingId, 1);
    assert.equal(state.events.filter(e => e.type === 'hit').length, 1);
  }
});

test('only the owning touch can change a run and interruption stops it without touching shot intent', () => {
  const { pad, event, input, state } = rig(0);
  const placement = { x: 2, z: -6 };
  Object.assign(input.current, { placement, swing: 10, power: .81 });
  pad.onPointerDown(event(.2, .7));
  const x = input.current.moveX;
  pad.onPointerDown(event(.9, .8, 9));
  pad.onPointerMove(event(.8, .4, 9));
  pad.onPointerCancel(event(0, 0, 9));
  assert.equal(input.current.moveX, x);
  pad.onLostPointerCapture(event(0, 0));
  pad.onPointerMove(event(.9, .5));
  assert.equal(input.current.moveX, state.players[0].x);
  assert.equal(input.current.moveZ, state.players[0].z);
  assert.equal(input.current.swing, 10);
  assert.equal(input.current.placement, placement);
  assert.equal(input.current.power, .81);
});

test('the server stays behind the line and a previous point cannot carry movement into the next', () => {
  for (const seat of [0, 1]) {
    for (const phase of ['serve', 'toss']) {
      const { state, pad, event, input } = rig(seat);
      state.phase = phase;
      state.score.server = seat;
      pad.onPointerDown(event(.5, .2));
      assert.equal(input.current.moveZ, null);
      assert.equal(canRun(state, 1 - seat), true);
    }
    for (const stop of [
      s => ++s.score.totalPoints, s => ++s.fault, s => s.phase = 'point',
      s => s.phase = 'over', s => s.review = { startedAt: s.time },
      (_, input) => input.assist = true
    ]) {
      const { state, pad, event, input, control } = rig(seat);
      pad.onPointerDown(event(.9, .4));
      stop(state, input.current);
      control.sync(state, seat, input.current);
      pad.onPointerUp(event(.7, .8));
      assert.equal(input.current.moveX, null);
      assert.equal(input.current.moveZ, null);
    }
  }
});

test('an interrupted court swipe leaves the movement finger active and creates no shot', () => {
  const { pad, event, input, context } = rig(0);
  pad.onPointerDown(event(.2, .6));
  context.abort(event(.9, .4, 8));
  context.fire(event(.9, .4, 8));
  assert.equal(input.current.swing, 0);
  assert.ok(input.current.moveX < 0);
  pad.onPointerMove(event(.85, .9));
  assert.ok(input.current.moveX > 0);
});

test('keyboard, an unsupported capture API and a missing release do not strand a destination', () => {
  const { pad, event, input } = rig(1);
  const tap = event(.9, .9);
  tap.currentTarget.setPointerCapture = () => { throw new Error('capture unavailable'); };
  pad.onPointerDown(tap);
  assert.ok(input.current.moveX < 0);
  const z = input.current.moveZ;
  pad.onKeyDown({ key: 'ArrowUp', preventDefault() {} });
  assert.ok(input.current.moveZ < z);
  pad.onClick({ detail: 0 });
  assert.equal(Math.abs(input.current.moveX), 0);
  pad.onPointerDown(event(.1, .2, 12));
  assert.ok(input.current.moveX > 0);
  assert.equal(input.current.swing, 0);
});
