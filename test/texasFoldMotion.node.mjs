import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from '../webapp/node_modules/three/build/three.module.js';
import {
  clearTexasFoldSlot, createTexasFoldPile, flatOrientation, foldPosition, holePosition,
  placeCard, placeFoldedCard, seatSurface, TEXAS_FOLD_TIMING, texasHoleCardFace, updateTexasCardPeek
} from '../webapp/src/pages/Games/shared/texasSurface.js';
import { runTexasCharacterPoseAction } from '../webapp/src/pages/Games/shared/texasOpponents.js';
import { texasActionPhase } from '../webapp/src/pages/Games/shared/texasSeatAssets.js';

globalThis.requestAnimationFrame ??= () => 0;
globalThis.cancelAnimationFrame ??= () => {};

test('both cards stay at rest until avatar releases and stagger on the same clock', t => {
  let sequence=0;
  const ticks=new Map();
  t.mock.method(globalThis,'requestAnimationFrame', fn=>{ticks.set(++sequence,fn);return sequence;});
  t.mock.method(globalThis,'cancelAnimationFrame', id=>ticks.delete(id));
  function advance(now) {
    const queued=[...ticks.values()];
    ticks.clear();
    for (const tick of queued) tick(now);
  }
  const startedAt=1200;
  const seat=seatSurface(2,5);
  const cards=[new T.Object3D(),new T.Object3D()];
  const pile=new T.Vector3(0,seat.betAnchor.y,-.25);
  const facing=new T.Vector3(0,0,1);
  const slot=cards.map((_,i)=>holePosition(seat,i));
  cards.forEach((mesh,i)=>{
    mesh.userData.face='back';
    mesh.rotateX(1); // Simulate cancelling a peek or partially dealt pose.
    placeFoldedCard(mesh,seat,i,pile,i+2,facing,startedAt);
    assert.ok(mesh.quaternion.angleTo(flatOrientation(seat.forward))<1e-6);
  });
  const at=t=>advance(startedAt+t);
  const pose={pokerAction:'FOLD',pokerActionAt:startedAt};
  assert.equal(texasActionPhase(pose,startedAt+TEXAS_FOLD_TIMING.release,true),0);
  at(TEXAS_FOLD_TIMING.release-1);
  cards.forEach((mesh,i)=>assert.equal(mesh.position.distanceTo(slot[i]),0));
  at(TEXAS_FOLD_TIMING.release+20);
  assert.ok(cards[0].position.distanceTo(slot[0])>.06);
  assert.equal(cards[1].position.distanceTo(slot[1]),0);
  assert.ok(cards[0].position.y-slot[0].y<.03);
  at(TEXAS_FOLD_TIMING.release+TEXAS_FOLD_TIMING.separation+TEXAS_FOLD_TIMING.slide);
  cards.forEach((mesh,i)=>{
    assert.ok(mesh.position.distanceTo(foldPosition(pile,i+2))<1e-9);
    assert.equal(mesh.userData.face,'back');
  });
  assert.equal(ticks.size,0);
});

test('a new round cancels a pending release and reduced motion places without waiting', t => {
  let sequence=0;
  const ticks=new Map();
  t.mock.method(globalThis,'requestAnimationFrame', fn=>{ticks.set(++sequence,fn);return sequence;});
  t.mock.method(globalThis,'cancelAnimationFrame', id=>ticks.delete(id));
  const mesh=new T.Object3D(), seat=seatSurface(0,4);
  const pile=new T.Vector3(), facing=new T.Vector3(0,0,1);
  placeFoldedCard(mesh,seat,0,pile,0,facing,100);
  assert.equal(ticks.size,1);
  placeCard(mesh,holePosition(seat,0),seat.forward);
  assert.equal(ticks.size,0);
  placeFoldedCard(mesh,seat,0,pile,3,facing);
  assert.equal(ticks.size,0);
  assert.ok(mesh.position.distanceTo(foldPosition(pile,3))<1e-9);
});

test('a lower seat folding 180 ms later does not snap or restart the first pair', t => {
  let sequence = 0;
  const ticks = new Map();
  t.mock.method(globalThis, 'requestAnimationFrame', fn => {
    ticks.set(++sequence, fn);
    return sequence;
  });
  t.mock.method(globalThis, 'cancelAnimationFrame', id => ticks.delete(id));
  function advance(now) {
    const queued = [...ticks.values()];
    ticks.clear();
    queued.forEach(tick => tick(now));
  }

  const pile = createTexasFoldPile();
  const seats = Array.from({ length: 3 }, (_, i) => seatSurface(i, 3));
  const cards = seats.map(() => [new T.Object3D(), new T.Object3D()]);
  const anchor = new T.Vector3(0, seats[0].betAnchor.y, -.25);
  const facing = new T.Vector3(0, 0, 1);
  const snapshot = (hand, folded, startedAt = {}) => {
    pile.sync(hand, seats.map((_, index) => ({ folded: folded.includes(index) })));
    folded.forEach(index => {
      cards[index].forEach((mesh, slot) => {
        mesh.userData.face = texasHoleCardFace(true, index === 0, hand === 2);
        pile.place(mesh, seats[index], index, slot, anchor, facing, startedAt[index]);
      });
    });
  };

  snapshot(1, [2], { 2: 100 });
  advance(280);
  snapshot(1, [0, 2], { 0: 280 });
  snapshot(1, [0, 2]); // A repeated snapshot must not reschedule either wrist.
  assert.equal(sequence, 6); // Two initial requests, two frame continuations, two new requests.
  assert.equal(ticks.size, 4);
  assert.deepEqual(cards[2].map(c => c.userData.foldLayer), [0, 1]);
  assert.deepEqual(cards[0].map(c => c.userData.foldLayer), [2, 3]);
  advance(100 + TEXAS_FOLD_TIMING.release - 1);
  for (const index of [0, 2]) {
    cards[index].forEach((mesh, slot) => {
      assert.equal(mesh.position.distanceTo(holePosition(seats[index], slot)), 0);
      assert.equal(mesh.userData.face, 'back');
    });
  }
  advance(100 + TEXAS_FOLD_TIMING.release + 20);
  assert.ok(cards[2][0].position.distanceTo(holePosition(seats[2], 0)) > .06);
  assert.equal(cards[2][1].position.distanceTo(holePosition(seats[2], 1)), 0);
  assert.equal(cards[0][0].position.distanceTo(holePosition(seats[0], 0)), 0);
  advance(280 + TEXAS_FOLD_TIMING.release + TEXAS_FOLD_TIMING.separation + TEXAS_FOLD_TIMING.slide);
  for (const index of [0, 2]) {
    cards[index].forEach(mesh => {
      assert.ok(mesh.position.distanceTo(foldPosition(anchor, mesh.userData.foldLayer)) < 1e-9);
      assert.equal(mesh.userData.face, 'back');
    });
  }

  // Once the hand changes, its pile is empty. Initial/late snapshots and
  // reduced motion supply no timestamp and therefore place cards immediately.
  snapshot(2, [0, 2]);
  assert.equal(ticks.size, 0);
  assert.deepEqual(cards[0].map(c => c.userData.foldLayer), [0, 1]);
  assert.deepEqual(cards[2].map(c => c.userData.foldLayer), [2, 3]);
  cards[2].forEach(mesh => {
    assert.equal(mesh.userData.foldHand, 2);
    assert.equal(mesh.userData.face, 'back');
    assert.ok(mesh.position.distanceTo(foldPosition(anchor, mesh.userData.foldLayer)) < 1e-9);
    clearTexasFoldSlot(mesh);
    assert.equal(mesh.userData.foldHand, undefined);
    assert.equal(mesh.userData.foldLayer, undefined);
  });
});

test('a fold puts down a raised hand before release, including skipped frames and reduced motion', t => {
  let id = 0;
  const ticks = new Map();
  t.mock.method(globalThis, 'requestAnimationFrame', fn => { ticks.set(++id, fn); return id; });
  t.mock.method(globalThis, 'cancelAnimationFrame', key => ticks.delete(key));
  const pile = new T.Vector3(.08, 1.36, -.2);
  for (const scenario of ['normal', 'slow', 'reduced', 'cancelled']) {
    const seat = seatSurface(3, 7);
    const flat = flatOrientation(seat.forward);
    seat.cardMeshes = [0,1].map(index => {
      const mesh = new T.Object3D();
      placeCard(mesh, holePosition(seat,index), seat.forward);
      return mesh;
    });
    runTexasCharacterPoseAction(seat, 'INSPECT');
    updateTexasCardPeek(seat, seat.pokerActionAt + 850, false);
    const raised = seat.cardMeshes.map(mesh => mesh.position.clone());
    runTexasCharacterPoseAction(seat, 'FOLD');
    seat.folded = true;
    const { release, separation, slide } = TEXAS_FOLD_TIMING;
    seat.cardMeshes.forEach((mesh,index) => {
      mesh.userData.face = 'back';
      placeFoldedCard(mesh,seat,index,pile,index,seat.forward,seat.pokerActionAt);
      assert.ok(mesh.position.distanceTo(raised[index]) < 1e-6);
    });
    const frame = age => {
      const now = seat.pokerActionAt + age;
      const work = [...ticks.values()];
      ticks.clear();
      for (const tick of work) tick(now);
      updateTexasCardPeek(seat,now,scenario === 'reduced');
    };
    if (scenario !== 'slow') {
      frame(54);
      for (const mesh of seat.cardMeshes) {
        assert.equal(mesh.userData.face, 'back');
        const expected = scenario === 'reduced' ? 0 : Math.PI / 6;
        assert.ok(Math.abs(mesh.quaternion.angleTo(flat) - expected) < 1e-6);
      }
      frame(release - 1);
      seat.cardMeshes.forEach((mesh,index) => assert.ok(mesh.position.distanceTo(holePosition(seat,index)) < 1e-6));
    }
    if (scenario === 'cancelled') {
      seat.cardMeshes.forEach(mesh => placeCard(mesh,pile,seat.forward));
      assert.equal(ticks.size, 0);
    }
    frame(release + separation + slide + 1);
    assert.equal(ticks.size, 0);
    assert.equal(seat.regrip, null);
    seat.cardMeshes.forEach((mesh,index) => {
      const expected = scenario === 'cancelled' ? pile : foldPosition(pile,index);
      assert.ok(mesh.position.distanceTo(expected) < 1e-6, 'stale hinge cannot rewind the slide');
    });
  }
});
