import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from '../webapp/node_modules/three/build/three.module.js';
import {
  flatOrientation, foldPosition, holePosition, placeCard, placeFoldedCard, seatSurface, TEXAS_FOLD_TIMING
} from '../webapp/src/pages/Games/shared/texasSurface.js';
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
