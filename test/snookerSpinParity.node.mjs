import { bindRoyalSpinDial, paintRoyalSpinDot } from '../webapp/src/pages/Games/royalCuePointer.js';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import * as pool from '../webapp/src/pages/Games/poolRoyaleSpinUtils.js';
import * as snooker from '../webapp/src/pages/Games/snookerRoyalSpinUtils.js';

const source = name => readFileSync(new URL(`../webapp/src/pages/Games/${name}.jsx`, import.meta.url), 'utf8');
const controller = name => {
  const s = source(name); const start = s.indexOf('  // Spin controller interactions');
  return s.slice(start, s.indexOf('  const americanBallSwatches', start));
};
test('Snooker shares Pool spin functions rather than a drifting fork', () => {
  for (const [name, value] of Object.entries(pool)) assert.equal(snooker[name], value, name);
  for (const x of [-1, -.75, -.33, -.001, 0, .001, .33, .75, 1]) {
    for (const y of [-.75, -.01, 0, .01, .75]) {
      assert.deepEqual(snooker.mapSpinForPhysics({x,y}), pool.mapSpinForPhysics({x,y}));
    }
  }
});
function rig(name) {
  const handlers = new Map(), frames = new Map(); let next = 1; let cleanup;
  const box = { style: {}, getBoundingClientRect: () => ({left: 20, top: 30, width: 100, height: 100}),
    setPointerCapture() {}, releasePointerCapture() {},
    addEventListener: (key, fn) => handlers.set(key, fn), removeEventListener: key => handlers.delete(key) };
  const ref = current => ({current});
  const ctx = { ...pool, bindRoyalSpinDial, showSpinController: true, showPlayerControls: true,
    spinDotElRef: ref(null), resetSpinRef: ref(null), spinRequestRef: ref({x:0,y:0}),
    spinLegalityRef: ref({}), spinRef: ref({}), shootingRef: ref(false), cueStrokeStateRef: ref(null),
    document: {getElementById: id => id === 'spinBox' ? box : {style:{}}},
    updateSpinDotPosition() {}, useEffect: fn => cleanup = fn(),
    requestAnimationFrame: fn => { const id = next++; frames.set(id,fn); return id; },
    cancelAnimationFrame: id => frames.delete(id) };
  // Isolate pointer gesturing from table clearances: simulate an open table.
  // The live-strike regression exercises the real resolved contact.
  ctx.resolveSpinDialRef = ref(offset => { ctx.spinRef.current = offset; });
  vm.runInNewContext(controller(name), ctx);
  return {ctx, handlers, frames, cleanup: () => cleanup(),
    send: (type, x, y, extra={}) => handlers.get(type)?.({pointerId:1, clientX:x, clientY:y,
      pointerType:'touch', preventDefault(){}, stopPropagation(){}, ...extra}),
    settle: () => { for(let time=16; frames.size && time<10000; time+=16) {
      const callbacks=[...frames.values()]; frames.clear(); callbacks.forEach(fn=>fn(time));
    } }
  };
}
const plain = value => JSON.parse(JSON.stringify(value));
test('drag, release, cancellation, repeated gestures, busy guard and cleanup match Pool', () => {
  const p=rig('PoolRoyale'), s=rig('SnookerRoyal');
  for (const r of [p,s]) {
    r.send('pointerdown', 81, 59); r.send('pointermove', 96, 105);
    r.send('pointermove', 20, 30, {pointerId:2});
    r.send('pointerup', 96,105); r.settle();
  }
  assert.deepEqual(plain(s.ctx.spinRef.current),plain(p.ctx.spinRef.current));
  assert.deepEqual(plain(s.ctx.spinRequestRef.current), {x:.52,y:-.5});
  for(const r of [p,s]) { r.send('pointerdown',65,75); r.send('pointercancel',65,75); r.settle(); }
  assert.deepEqual(plain(s.ctx.spinRef.current),plain(p.ctx.spinRef.current));
  assert.deepEqual(plain(s.ctx.spinRequestRef.current), {x:-.09999999999999998,y:.09999999999999998});
  for(const r of [p,s]) { r.ctx.shootingRef.current=true; r.send('pointerdown',20,30); }
  assert.deepEqual(plain(s.ctx.spinRequestRef.current),plain(p.ctx.spinRequestRef.current));
  for(const r of [p,s]) {r.cleanup(); assert.equal(r.handlers.size,0);assert.equal(r.frames.size,0);}
});

for (const game of ['PoolRoyale', 'SnookerRoyal']) {
  test(`${game} spin applies immediately, samples the final touch and never runs an idle spring`, () => {
    const r = rig(game);
    r.send('pointerdown', 70, 80, { button: 2 });
    assert.equal(r.handlers.has('pointermove'), false);
    r.send('pointerdown', 70, 80);
    r.send('pointerup', 107.5, 80);
    assert.deepEqual(plain(r.ctx.spinRef.current), { x: .75, y: 0 });
    assert.deepEqual(plain(r.ctx.spinRequestRef.current), { x: .75, y: 0 });
    r.send('pointerdown', 70, 117.5);
    assert.deepEqual(plain(r.ctx.spinRef.current), { x: 0, y: -.75 });
    assert.equal(r.frames.size, 0, 'holding still must not keep requesting frames');
    r.send('lostpointercapture', 0, 0);
    r.send('pointerdown', 70, 42.5, { pointerId: 2 });
    r.send('pointercancel', 0, 0, { pointerId: 2 });
    assert.deepEqual(plain(r.ctx.spinRef.current), { x: 0, y: .75 });
    r.send('pointerdown', 70, 80);
    r.ctx.shootingRef.current = true;
    r.ctx.resetSpinRef.current();
    r.send('pointermove', 20, 80);
    r.send('pointerup', 20, 80);
    assert.deepEqual(plain(r.ctx.spinRef.current), { x: 0, y: 0 });
    r.cleanup();
    assert.equal(r.handlers.size, 0);
    assert.equal(r.frames.size, 0);
  });
}

test('stationary cue guide does not keep writing to the dial while the scene animates', () => {
  let writes = 0;
  const counter = () => new Proxy({}, {
    set(target, key, value) { writes++; target[key] = value; return true; }
  });
  const dot = { style: counter(), dataset: counter() };
  for (let frame = 0; frame < 120; frame++) paintRoyalSpinDot(dot, .5, 0, true, false);
  assert.equal(writes, 4);
  assert.equal(dot.style.left, '75%');
  paintRoyalSpinDot(dot, .5, -.25, true, false);
  assert.equal(writes, 5);
  assert.equal(dot.style.top, '37.5%');
  paintRoyalSpinDot(dot, .5, -.25, true, true);
  assert.equal(dot.dataset.blocked, '1');
  assert.equal(writes, 6);
});
