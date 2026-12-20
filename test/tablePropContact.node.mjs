import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import * as T from '../webapp/node_modules/three/build/three.module.js';
import { createTablePlayers } from '../webapp/src/pages/Games/shared/tablePlayers.js';
import { poseMurlanPlay } from '../webapp/src/pages/Games/shared/murlanHand.js';
import {
  CARD_H, TEXAS_CARDS_TIMING, canPeekHand, flatOrientation, holePosition, placeCard,
  seatSurface, texasCardTouchPoint, updateTexasCardPeek
} from '../webapp/src/pages/Games/shared/texasSurface.js';

function tableMove(kind) {
  const chair = new T.Group();
  chair.position.z = -2.2;
  const table = createTablePlayers({ parent: new T.Group(), chairs: [chair], human: 0, kind, tableHeight: .76 });
  const move = table.begin(0, new T.Vector3(0, .87, -1.8), new T.Vector3(0, .775, 0), 0, 1000);
  table.dispose();
  return { move, place: table.place };
}

test('a rotated support hand shifts only the remaining pieces and restores their slot positions', () => {
  for (const kind of ['murlan', 'domino']) {
    const chair = new T.Group();
    chair.rotation.y = Math.PI / 2;
    const motion = { matches: false };
    const table = createTablePlayers({
      parent: new T.Group(), chairs: [chair], human: -1, kind, tableHeight: .76,
      motion, load: () => new T.Group()
    });
    try {
      const mesh = new T.Object3D(), origin = mesh.position.set(.35, .8, .2).clone();
      const players = [{ hand: [{ mesh }] }];
      table.begin(0, new T.Vector3(.3, .88, 0), new T.Vector3(), 0, 1000);
      const render = draw => table.renderHands(440, players, piece => piece.mesh, draw);
      for (let frame = 0; frame < 4; frame++) {
        render(() => assert.ok(Math.abs(mesh.position.z - origin.z) > .15));
        assert.ok(mesh.position.distanceTo(origin) < 1e-9);
      }
      assert.throws(() => render(() => { throw new Error('lost context'); }), /lost context/);
      assert.ok(mesh.position.distanceTo(origin) < 1e-9);
      motion.matches = true;
      render(() => assert.ok(mesh.position.distanceTo(origin) < 1e-9));
    } finally {
      table.dispose();
    }
  }
});

test('Murlan reveals singles and packets only on release', () => {
  const { move } = tableMove('murlan');
  const gripRotation = new T.Quaternion().setFromEuler(new T.Euler(-.14, .65, .08));
  const landingRotation = new T.Quaternion().setFromEuler(new T.Euler(-Math.PI / 2, 0, 0));
  for (const packetRotation of [null, new T.Quaternion()]) {
    const mesh = new T.Object3D();
    const anim = { mesh, move: { ...move, packetRotation }, gripRotation, landingRotation, handScale: .49 };
    for (const t of [move.grip, (move.grip + move.release) / 2, move.release - .001]) {
      assert.equal(poseMurlanPlay(anim, t, 1.14), false);
      assert.ok(mesh.quaternion.angleTo(packetRotation ?? gripRotation) < 1e-6);
      assert.equal(mesh.scale.x, anim.handScale);
    }
    assert.equal(poseMurlanPlay(anim, move.release, 1.14), true);
    assert.equal(mesh.scale.x, anim.handScale);
    assert.equal(poseMurlanPlay(anim, move.land, 1.14), true);
    assert.ok(mesh.quaternion.angleTo(landingRotation) < 1e-6);
    assert.equal(mesh.scale.x, 1.14);
  }
});

test('the public Domino runtime opens the played tile at handoff and lands flat before the slide', () => {
  const source = readFileSync(new URL('../webapp/public/domino-royal-game.js', import.meta.url), 'utf8');
  const start = source.indexOf('function smoothPlacementStep(');
  const stop = source.indexOf('function updateWinnerHighlight(', start);
  const { move, place } = tableMove('domino');
  const mesh = new T.Object3D();
  const hiddenPips = new T.Group();
  const startQuat = new T.Quaternion();
  const endQuat = new T.Quaternion().setFromEuler(new T.Euler(-Math.PI / 2, 0, 0));
  const startScale = new T.Vector3(.09, .09, .062);
  const endScale = new T.Vector3(.13, .095, .13);
  const queue = [{ move, mesh, hiddenPips, startTime: 0, duration: 1000, startQuat, endQuat, startScale, endScale }];
  const update = new Function('THREE', 'placementAnimations', 'seatedPlayers',
    'disposeDominoMesh', 'renderChain', 'refreshTurnControls',
    source.slice(start, stop) + '\nreturn updatePlacementAnimations;'
  )(T, queue, { place }, () => {}, () => {}, () => {});
  update(move.release * 1000 - 1);
  assert.equal(hiddenPips.visible, false);
  assert.ok(mesh.scale.equals(startScale) && mesh.quaternion.equals(startQuat));
  update(move.release * 1000);
  assert.equal(hiddenPips.visible, true);
  assert.ok(mesh.position.distanceTo(move.launch) < 1e-7);
  update(move.land * 1000);
  assert.ok(mesh.scale.distanceTo(endScale) < 1e-7 && mesh.quaternion.angleTo(endQuat) < 1e-6);
  assert.ok(mesh.position.distanceTo(move.slide) < 1e-7);
  update(1100);
  assert.ok(mesh.position.distanceTo(move.to) < 1e-7);
  assert.equal(queue.length, 0);
});

test('Texas fingertips track both card edges through private peeks and interruptions', () => {
  const { contact, lift, lower, release } = TEXAS_CARDS_TIMING;
  for (let i = 0; i < 8; i++) {
    const seat = seatSurface(i, 8);
    seat.pokerAction = 'CARDS';
    seat.pokerActionAt = 1000;
    seat.cardMeshes = [0, 1].map(index => {
      const mesh = new T.Object3D();
      placeCard(mesh, holePosition(seat, index), seat.forward);
      mesh.userData.face = 'back';
      return mesh;
    });
    for (const age of [contact, contact + 60, lift, lower, release - 40, release]) {
      updateTexasCardPeek(seat, seat.pokerActionAt + age, false);
      seat.cardMeshes.forEach((mesh, index) => {
        const fingertip = mesh.localToWorld(new T.Vector3(0, -CARD_H / 2 + .025, 0));
        fingertip.y += .012;
        const pivot = mesh.localToWorld(new T.Vector3(0, CARD_H / 2, 0));
        assert.ok(fingertip.distanceTo(texasCardTouchPoint(seat, age, undefined, index)) < 1e-6);
        assert.ok(Math.abs(pivot.y - seat.cardAnchor.y) < 1e-6);
        assert.equal(mesh.userData.face, 'back');
      });
    }
    for (const reduced of [true, false]) {
      seat.pokerAction = 'CARDS';
      updateTexasCardPeek(seat, seat.pokerActionAt + lift, false);
      assert.equal(canPeekHand(seat), false);
      if (!reduced) seat.pokerAction = 'CHIP';
      updateTexasCardPeek(seat, seat.pokerActionAt + lower, reduced);
      assert.equal(canPeekHand(seat), true);
      seat.cardMeshes.forEach((mesh, index) => {
        assert.ok(mesh.position.distanceTo(holePosition(seat, index)) < 1e-7);
        assert.ok(mesh.quaternion.angleTo(flatOrientation(seat.forward)) < 1e-6);
      });
    }
  }
});
