import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from '../webapp/node_modules/three/build/three.module.js';
import { createChipFactory } from '../webapp/src/utils/chips3d.js';
import { texasChipStyle } from '../webapp/src/pages/Games/shared/texasChips.js';
import {
  CARD_W, CHIP_PITCH, seatSurface, texasChipReleasePoint, TEXAS_CHIP_TIMING
} from '../webapp/src/pages/Games/shared/texasSurface.js';
import { texasActionPhase } from '../webapp/src/pages/Games/shared/texasSeatAssets.js';

function fixture(t, style) {
  const noop = () => {};
  const context = { createRadialGradient: () => ({ addColorStop: noop }),
    beginPath: noop, arc: noop, fill: noop, fillRect: noop, stroke: noop, fillText: noop };
  const original = Object.getOwnPropertyDescriptor(globalThis, 'document');
  Object.defineProperty(globalThis, 'document', {
    configurable: true, value: { createElement: () => ({ getContext: () => context }) }
  });
  t.after(() => {
    if (original) Object.defineProperty(globalThis, 'document', original);
    else delete globalThis.document;
  });
  const scene = new T.Group();
  const factory = createChipFactory(null, { cardWidth: CARD_W, style });
  t.after(() => factory.dispose());
  const seat = seatSurface(2, 5);
  const start = seat.chipAnchor;
  const mid = texasChipReleasePoint(seat);
  const end = new T.Vector3(0, start.y, 0);
  const at = 5000;
  const completed = [];
  const options = { scene, start, mid, end,
    startLayout: { perRow: 20, spacing: 0, rowSpacing: 0, jitter: 0 },
    onComplete: value => completed.push(value) };
  return { scene, factory, start, mid, end, at, completed, options };
}

test('Texas inlays wrap one beveled mesh without moving grip, felt or stack contacts', t => {
  const { factory, scene, options, at } = fixture(t, texasChipStyle);
  const stack = factory.createStack(2000);
  const [first, second] = stack.children;
  const { geometry } = first;
  assert.deepEqual(geometry.groups, [{ start: 0, count: geometry.index.count, materialIndex: 0 }]);
  assert.equal(first.material.length, 1);
  const texture = first.material[0].map;
  assert.ok(texture.isCanvasTexture);
  assert.equal(second.material[0].map, texture);
  const bounds = new T.Box3().setFromObject(stack, true);
  assert.ok(Math.abs(bounds.min.y) < 1e-7);
  assert.ok(Math.abs(bounds.max.y - 2 * factory.chipHeight) < 1e-7);
  let grip;
  factory.animateTransfer(1000, { ...options, compactCarry: true,
    contactTiming: { ...TEXAS_CHIP_TIMING, startedAt: at }, onGrip: next => { grip = next; } });
  const [moving] = scene.children;
  assert.equal(moving.geometry, geometry);
  assert.equal(moving.material[0].map, texture);
  const { position, uv } = geometry.attributes;
  let edge = 0, face = 0;
  for (let i = 0; i < position.count; ++i) {
    const x = position.getX(i), z = position.getZ(i);
    const r = Math.hypot(x, z);
    edge = Math.max(edge, r);
    if (Math.abs(position.getY(i)) > grip.height / 2 - 1e-7) face = Math.max(face, r);
    // A radial inlay should never shear as it rounds the upper edge.
    if (position.getY(i) > 0) {
      assert.ok(Math.abs(x * (uv.getY(i) - .5) + z * (uv.getX(i) - .5)) < 1e-7);
    }
  }
  assert.ok(Math.abs(edge - grip.radius) < 1e-7);
  assert.ok(face < edge && face > edge * .95);
  let disposed = 0;
  texture.addEventListener('dispose', () => { disposed++; });
  factory.disposeStack(stack);
  factory.cancelTransfers();
  assert.equal(disposed, 0);
  t.after(() => assert.equal(disposed, 1));
});

test('wagers wait for the right wrist, carry to its release point, and settle once even after a frame gap', t => {
  const { scene, factory, start, mid, end, at, completed, options } = fixture(t);
  const { pickup, release, rest, settle } = TEXAS_CHIP_TIMING;
  const withHeight = point => point.clone().add(new T.Vector3(0, factory.chipHeight / 2, 0));
  factory.animateTransfer(145, { ...options, contactTiming: { ...TEXAS_CHIP_TIMING, startedAt: at } });
  const chips = [...scene.children];
  assert.ok(chips.length > 1);
  factory.update(.1, at + pickup);
  chips.forEach(chip => assert.ok(chip.position.distanceTo(withHeight(start)) < 1e-8));
  const actor = { pokerAction: 'CHIP', pokerActionAt: at };
  assert.equal(texasActionPhase(actor, at + pickup, false), pickup / rest);

  factory.update(.001, at + (pickup + release) / 2);
  chips.forEach(chip => assert.ok(chip.position.y > withHeight(start).y && chip.position.y < start.y + .05));
  factory.update(.001, at + release);
  chips.forEach(chip => assert.ok(chip.position.distanceTo(withHeight(mid)) < 1e-8));
  assert.equal(texasActionPhase(actor, at + release, false), release / rest);
  factory.update(.1, at + settle + 300);
  factory.update(.1, at + settle + 600);
  assert.equal(scene.children.length, 0);
  chips.forEach(chip => assert.ok(chip.position.distanceTo(withHeight(end)) < 1e-8));
  assert.equal(completed.length, chips.length);
  assert.equal(completed.reduce((sum, v) => sum + v, 0), 145);
});

test('leaving a hand cancels pending wagers, and a legacy payout keeps its original timeline', t => {
  const { scene, factory, at, completed, options } = fixture(t);
  factory.animateTransfer(20, { ...options, contactTiming: { ...TEXAS_CHIP_TIMING, startedAt: at } });
  factory.update(.016, at + 90);
  factory.cancelTransfers();
  factory.update(.1, at + 9000);
  assert.deepEqual(completed, []);
  assert.equal(scene.children.length, 0);

  factory.animateTransfer(20, { ...options, pauseDuration: 0 });
  factory.update(.1, at + 9001);
  assert.equal(completed.length, 0, 'showdown still uses its relative animation clock');
  for (let i = 0; i < 30; i++) factory.update(.1, at + 9001 + i * 100);
  assert.deepEqual(completed, [20]);
  assert.equal(scene.children.length, 0);
});

test('large wagers stay within a hand span and preserve horizontal speed through release', t => {
  const { scene, factory, mid, at, completed, options } = fixture(t);
  const { pickup, release, settle } = TEXAS_CHIP_TIMING;
  const height = factory.chipHeight;
  const rail = { perRow: 3, spacing: CHIP_PITCH, rowSpacing: CHIP_PITCH, jitter: 0 };
  factory.animateTransfer(10999, {
    ...options, startLayout: rail, midLayout: rail, startLift: height, endLift: 2 * height,
    endLayout: { perRow: 1, spacing: 0, rowSpacing: 0, jitter: 0 },
    compactCarry: true, contactTiming: { ...TEXAS_CHIP_TIMING, startedAt: at }
  });
  const chips = [...scene.children];
  assert.ok(chips.length > 9);
  const sample = age => {
    factory.update(.016, at + age);
    return chips[0].position.clone().setY(0);
  };
  sample(pickup);
  assert.ok(chips.every(chip => chip.position.y >= mid.y + height));
  const before = sample(release - .1);
  const contact = sample(release);
  assert.ok(contact.distanceTo(mid.clone().setY(0)) < 1e-8);
  for (const chip of chips) {
    assert.ok(chip.position.clone().setY(0).distanceTo(contact) < CHIP_PITCH);
  }
  const arrival = contact.clone().sub(before);
  const departure = sample(release + .1).sub(contact);
  assert.ok(arrival.length() > .0001);
  assert.ok(arrival.distanceTo(departure) < .002 * arrival.length());
  sample(settle);
  chips.forEach((chip, i) => {
    assert.ok(Math.abs(chip.position.y - mid.y - (i + 2.5) * height) < 1e-7);
  });
  assert.equal(completed.reduce((sum, value) => sum + value, 0), 10999);
});

test('Texas keeps 4 and 6 wager chips together at actual rail/table spacing until release', t => {
  t.mock.method(Math, 'random', () => .5);
  const { scene, factory, mid, at, completed, options } = fixture(t);
  const { pickup, release, settle } = TEXAS_CHIP_TIMING;
  const diameter = CARD_W * .36;
  const rail = { perRow: 3, spacing: CHIP_PITCH, rowSpacing: CHIP_PITCH, jitter: 0 };
  const felt = { perRow: 5, spacing: CARD_W * .56, rowSpacing: CARD_W * .44, jitter: CARD_W * .1 };
  const horizontal = (a, b) => Math.hypot(a.x-b.x, a.z-b.z);
  const spread = chips => Math.max(...chips.flatMap(a => chips.map(b => horizontal(a.position,b.position))));
  for (const [amount, count] of [[145, 4], [187, 6]]) {
    completed.length = 0;
    factory.animateTransfer(amount, { ...options, startLayout: rail, midLayout: felt, endLayout: felt,
      compactCarry: true, contactTiming: { ...TEXAS_CHIP_TIMING, startedAt: at } });
    const chips = [...scene.children];
    assert.equal(chips.length, count);
    factory.update(.1, at+pickup);
    assert.ok(spread(chips) > diameter, 'rack position unchanged at pickup');
    factory.update(.1, at+(pickup+release)/2);
    assert.ok(spread(chips) < diameter*.2, 'one stack during carry');
    factory.update(.1, at+release);
    chips.forEach((chip,i) => {
      assert.ok(horizontal(chip.position,mid) < 1e-8, 'each chip stays at the shared release point');
      if (i>0) assert.ok(chip.position.y-chips[i-1].position.y >= factory.chipHeight-1e-8);
    });
    factory.update(.1, at+settle-70);
    assert.ok(spread(chips) > diameter, 'presentation can spread after release');
    factory.update(.1, at+settle);
    factory.update(.1, at+settle+50);
    assert.equal(scene.children.length, 0);
    assert.equal(completed.length, count);
    assert.equal(completed.reduce((sum,value)=>sum+value,0), amount);
  }
});

test('a fractional frame clock settles chips exactly at the deadline', t => {
  const { scene, factory, completed, options } = fixture(t);
  const startedAt = 1996.954457;
  const deadline = startedAt + TEXAS_CHIP_TIMING.settle;
  factory.animateTransfer(20, { ...options, contactTiming: { ...TEXAS_CHIP_TIMING, startedAt } });
  factory.update(.016, deadline - .01);
  assert.deepEqual(completed, []);
  factory.update(.016, deadline);
  assert.equal(scene.children.length, 0);
  factory.update(.016, deadline + .01);
  assert.deepEqual(completed, [20]);
});

test('the exposed chip under the fingers finishes on top of each grouped Texas wager', t => {
  const { scene, factory, at, options, completed } = fixture(t);
  const rail = { perRow: 3, spacing: CHIP_PITCH, rowSpacing: CHIP_PITCH, jitter: 0 };
  const { pickup, release, settle } = TEXAS_CHIP_TIMING;
  for (const amount of [1, 3, 7, 8, 145, 185, 187, 999, 10999]) {
    completed.length = 0;
    let grip;
    factory.animateTransfer(amount, {
      ...options, startLayout: rail, midLayout: rail, compactCarry: true,
      contactTiming: { ...TEXAS_CHIP_TIMING, startedAt: at },
      onGrip: next => { assert.equal(grip, undefined); grip = next; }
    });
    const moving = [...scene.children];
    assert.ok(moving.some(chip => chip.position === grip.point));
    factory.update(.016, at + pickup);
    const near = Math.max(...moving.map(m => m.position.z));
    assert.ok(Math.abs(near - grip.point.z) < 1e-6, 'starts on the near side');
    const unique = new Set(moving.map(m => m.position.toArray().join(',')));
    assert.equal(unique.size, moving.length, 'every rack slot is still occupied once');
    for (const age of [pickup, (pickup + release) / 2, release]) {
      factory.update(.016, at + age);
      for (const { position } of moving) {
        if (Math.hypot(position.x - grip.point.x, position.z - grip.point.z) < grip.radius) {
          assert.ok(position.y <= grip.point.y + 1e-7, 'chip over fingertip for wager ' + amount);
        }
      }
    }
    assert.ok(grip.point.distanceTo(grip.release) < 1e-7);
    factory.update(.016, at + settle);
    assert.equal(completed.reduce((sum, value) => sum + value, 0), amount);
  }
});

test('showdown follows the actual leading chip and settles once on a dropped-frame deadline', t => {
  const { scene, factory, start, at, completed, options } = fixture(t);
  let track;
  factory.animateTransfer(145, {
    ...options, startAt: at, pauseDuration: 0, toMidDuration: .32, toEndDuration: .42,
    onTrack: point => { track = point; }
  });
  assert.ok(scene.children.some(chip => chip.position === track));
  const initial = track.clone();
  factory.update(.001, at + 245);
  assert.ok(track.distanceTo(initial) > .05);
  factory.update(.001, at + 1300);
  factory.update(.001, at + 1400);
  assert.equal(scene.children.length, 0);
  assert.equal(completed.reduce((sum, value) => sum + value, 0), 145);
});
