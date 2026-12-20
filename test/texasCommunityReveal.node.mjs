import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from '../webapp/node_modules/three/build/three.module.js';
import { RoundedBoxGeometry } from '../webapp/node_modules/three/examples/jsm/geometries/RoundedBoxGeometry.js';
import {
  CARD_D, CARD_H, CARD_W, CHIP_PITCH, COMMUNITY_CARD_SCALE, TEXAS_BOARD_TIMING, computeCommunitySlotPosition,
  createTexasCommunityReveal, flatOrientation, seatSurface
} from '../webapp/src/pages/Games/shared/texasSurface.js';

const { turn, settle, stagger } = TEXAS_BOARD_TIMING;
const cards = ['AS', 'TH', 'QC', 'JD', 'KH'];
const started = 1996.954457;

function fixture(t, seat = 0) {
  const surfaceY = 1.72;
  const axes = { ...seatSurface(seat, 7, surfaceY), surfaceY };
  const geometry = new RoundedBoxGeometry(CARD_W, CARD_H, CARD_D, 5, CARD_D * .45);
  t.after(() => geometry.dispose());
  const meshes = cards.map(() => {
    const mesh = new T.Mesh(geometry);
    mesh.scale.setScalar(COMMUNITY_CARD_SCALE);
    return mesh;
  });
  const reveal = createTexasCommunityReveal(meshes);
  const sync = (count, options = {}) => reveal.sync({
    handId: options.hand ?? 1, community: cards.slice(0, count), showdown: options.showdown
  }, axes, options.now ?? started, options.reduced);
  const at = source => meshes[4 - source];
  const target = source => computeCommunitySlotPosition(4 - source, axes);
  const angle = source => at(source).quaternion.angleTo(flatOrientation(axes.forward));
  function settled(count) {
    for (let i = 0; i < cards.length; i++) {
      assert.equal(at(i).visible, i < count);
      if (i < count) {
        assert.ok(angle(i) < 1e-6);
        assert.ok(at(i).position.distanceTo(target(i)) < 1e-9);
      }
    }
  }
  return { reveal, sync, at, angle, settled, surfaceY };
}

test('flop pivots on its rounded edges, stays clear of its neighbours, and lands exactly on the felt', t => {
  const { reveal, sync, at, angle, settled, surfaceY } = fixture(t);
  sync(0);
  assert.equal(sync(3), true);
  assert.ok(angle(0) > Math.PI - 1e-6);
  const deadline = turn + 2 * stagger + settle;
  for (let elapsed = 0; elapsed < deadline; elapsed += 4) {
    reveal.update(started + elapsed);
    if (elapsed === stagger) {
      assert.ok(angle(0) < angle(1));
      assert.ok(angle(1) > Math.PI - 1e-6);
    }
    let previous = -Infinity;
    for (let i = 0; i < 3; i++) {
      const bounds = new T.Box3().setFromObject(at(i), true);
      assert.ok(bounds.min.y >= surfaceY - 1e-7, 'corner under felt');
      assert.ok(bounds.min.y < surfaceY + .00002, 'edge hovering above felt');
      assert.ok(bounds.min.x > previous, 'two cards overlap');
      previous = bounds.max.x;
    }
  }
  reveal.update(started + deadline);
  settled(3);
});

test('turn and river leave earlier cards untouched even when a repeated snapshot arrives mid-turn', t => {
  const { reveal, sync, at, angle, settled } = fixture(t, 2);
  assert.equal(sync(3), false, 'joining on the flop is immediate');
  settled(3);
  for (const next of [4, 5]) {
    const now = started + next * 1000;
    assert.equal(sync(next, { now }), true);
    reveal.update(now + turn / 2);
    for (let i = 0; i < next - 1; i++) assert.ok(angle(i) < 1e-6);
    const card = at(next - 1);
    assert.ok(angle(next - 1) > 1);
    const middle = card.position.clone();
    assert.equal(sync(next, { now: now + turn / 2 }), false);
    assert.equal(card.position.distanceTo(middle), 0);
    reveal.update(now + turn);
    assert.ok(angle(next - 1) < 1e-6);
    reveal.update(now + turn + settle / 2);
    assert.ok(Math.abs(angle(next - 1) - .02) < 1e-6);
    reveal.update(now + turn + settle);
    settled(next);
  }
});

test('skipped streets, reduced motion, showdown and a new hand retire any pending turns', t => {
  const { reveal, sync, settled } = fixture(t);
  sync(0);
  sync(3);
  reveal.update(started + 150, true);
  settled(3);
  sync(4, { reduced: true });
  settled(4);
  sync(5);
  sync(5, { showdown: true });
  settled(5);
  sync(0, { hand: 2 });
  sync(3, { hand: 2 });
  sync(0, { hand: 3 });
  reveal.update(started + 150);
  settled(0);
  assert.equal(sync(5, { hand: 3 }), false);
  settled(5);
  reveal.update(started + 5000);
  settled(5);
});

test('a fast river finishes the turn first and starts face down inside the nearest rack and hand', t => {
  const { reveal, sync, at, angle, settled } = fixture(t);
  sync(3);
  sync(4);
  reveal.update(started + 91);
  sync(5, { now: started + 91 });
  assert.ok(angle(3) < 1e-6);
  assert.ok(new T.Vector3(0, 0, 1).applyQuaternion(at(4).quaternion).y < -.999);
  const extent = new T.Box3().setFromObject(at(4), true).max;
  const reach = Math.hypot(extent.x, extent.z);
  const seat = seatSurface(0, 8);
  assert.ok(reach < seat.forward.dot(seat.cardAnchor) - CARD_H / 2);
  assert.ok(reach < seat.forward.dot(seat.chipAnchor) - CHIP_PITCH * 1.5);
  reveal.update(started + 900);
  settled(5);
});
