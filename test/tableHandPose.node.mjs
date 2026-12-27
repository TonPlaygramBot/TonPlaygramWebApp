import { configureTuriLoader } from '../webapp/src/games/shared/careerTuri.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as T from '../webapp/node_modules/three/build/three.module.js';
import { GLTFLoader } from '../webapp/node_modules/three/examples/jsm/loaders/GLTFLoader.js';
import { createTablePlayers, ARENA_BOARD_HUMAN_URL } from '../webapp/src/pages/Games/shared/tablePlayers.js';
import { murlanSeatGrip } from '../webapp/src/pages/Games/shared/murlanSeatGrip.js';
import { createOpponent } from '../webapp/src/pages/Games/shared/texasOpponents.js';
import { createTexasTuriSeat } from '../webapp/src/pages/Games/shared/texasTuriSeat.js';
import { seatSurface, TABLE_HEIGHT, texasCardTouchPoint, TEXAS_CARDS_TIMING } from '../webapp/src/pages/Games/shared/texasSurface.js';
import { texasCheckTouchPoint, texasChipHandTouchPoint } from '../webapp/src/pages/Games/shared/texasSeatAssets.js';
import { TURI_MODEL_URL } from '../webapp/src/config/playerCharacter.js';

const v = () => new T.Vector3();
async function load(path) {
  const loader = configureTuriLoader(new GLTFLoader());
  loader.register(() => ({ name: 'EXT_texture_webp', loadTexture: async () => new T.Texture() }));
  const data = readFileSync(new URL('../webapp/public' + path, import.meta.url));
  return (await loader.parseAsync(data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength), '')).scene;
}

for (const kind of ['murlan', 'domino']) {
  test(kind + ' keeps a measured pinch, clears the supporting hand and uses the nearer arm', async t => {
    const parent = new T.Group();
    parent.rotation.y = -.65;
    parent.position.set(2, .6, -4);
    parent.scale.setScalar(1.3);
    const chairs = [new T.Group(), new T.Group()];
    chairs[1].rotation.y = 1.25;
    const tile = kind === 'domino';
    const game = createTablePlayers({
      parent, chairs, kind, human: 0, deferLocal: false, load, tableHeight: .76,
      handStyle: tile ? null : murlanSeatGrip
    });
    t.after(() => game.dispose());
    const actors = await game.ready;
    for (const [seat, { root, bones }] of actors.entries()) {
      const chair = root.parent;
      const point = name => chair.worldToLocal(bones.get(name).getWorldPosition(v()));
      for (const side of ['left', 'right']) {
        const joint = name => point(side + 'hand' + name);
        // Turi's raw GLB labels exchange thumb/index on both hands.
        assert.ok(joint('thumb1').distanceTo(joint('')) < .75 * joint('index1').distanceTo(joint('')));
      }
      for (const slot of [0, 8]) {
        const from = v();
        if (!game.slot(seat, slot, 9, from)) from.set(-.1, .42, .44).applyMatrix4(chair.matrix);
        const start = 1000 + slot * 2000;
        game.update(start, null, seat);
        const left = tile && seat === 1 && slot === 8;
        const throwing = left ? 'left' : 'right';
        const support = left ? 'right' : 'left';
        const initial = point(support + 'handmiddle1');
        const tip = digit => point(throwing + 'hand' + digit + '4');
        const gap = () => tip('thumb').distanceTo(tip('index'));
        const open = gap();
        const move = game.begin(seat, from, v().set(.1,.763,1.64), start, 1000);
        assert.equal(move.leftHanded, left);
        assert.ok(move.grip < move.release && move.release < move.land);
        for (const phase of [move.grip, .36, move.release]) {
          game.update(start + phase * 1000, null, seat);
          const piece = game.place(move, phase, v()).applyMatrix4(chair.matrix.clone().invert());
          const pads = tip('thumb').lerp(tip('index'), .5);
          assert.ok(gap() < .046 && gap() < open * .55, 'thumb closes on the moving index');
          assert.ok(pads.distanceTo(piece) < .079, 'pinch is on the held item');
          assert.ok(tip('thumb').z < piece.z - .003, 'thumb pad stays behind the piece');
          assert.ok(tip('index').z > piece.z + .003, 'index pad rests against the outward face');
          if (tile) assert.ok(Math.abs(pads.x - piece.x) < .044, 'grip stays within the narrow tile');
          if (seat === 1 && phase === .36) {
            const offset = game.brace(seat, start + phase * 1000, v()).applyQuaternion(chair.quaternion.clone().invert());
            assert.ok(offset.x * (left ? -1 : 1) > .16);
            assert.ok(point(support + 'handmiddle1').sub(initial).distanceTo(offset) < .016);
          }
        }
        game.update(start + 1010, null, seat);
        assert.ok(Math.abs(open - gap()) < .001);
        assert.equal(game.brace(seat, start + 1010, v()).length(), 0);
      }
      const hand = () => point('righthand');
      const left = point('lefthand');
      const rest = hand();
      const index = bones.get('righthandindex2');
      const curl = index.quaternion.clone();
      game.gesture(seat, 'PASS', 20000);
      game.update(20340, null, seat);
      assert.ok(hand().y - rest.y > .05, 'pass lifts the wrist');
      assert.ok(index.quaternion.angleTo(curl) > .065, 'index opens on pass');
      assert.ok(point('lefthand').distanceTo(left) < .02, 'support stays on the rack');
      game.update(20700, null, seat);
      assert.ok(hand().distanceTo(rest) < .015);
      assert.ok(index.quaternion.angleTo(curl) < .001);
    }
  });
}

test('Murlan directs the open palm to the next active player past an empty seat', async t => {
  const chairs = [new T.Group(), new T.Group(), new T.Group()];
  chairs[1].position.set(1, 0, 1);
  chairs[2].position.set(-1, 0, 1);
  const game = createTablePlayers({
    parent: new T.Group(), chairs, kind: 'murlan', human: -1, load,
    tableHeight: .76, handStyle: murlanSeatGrip
  });
  t.after(() => game.dispose());
  const [{ bones }] = await game.ready;
  const offer = (at, next) => {
    game.gesture(0, 'PASS', at, next);
    game.update(at + 340, null, 0);
    return {
      head: bones.get('head').rotation.y,
      hand: bones.get('righthandmiddle1').getWorldPosition(v()).x
    };
  };
  const adjacent = offer(1000);
  const across = offer(2000, 2);
  assert.ok(adjacent.hand > across.hand + .04);
  assert.ok(adjacent.head > across.head + .65);
});

test('single pieces and card packets leave the hand and slide on the cloth without a speed jump', async t => {
  const game = createTablePlayers({
    parent: new T.Group(), chairs: [new T.Group()], kind: 'murlan', human: -1, load,
    tableHeight: .76, handStyle: murlanSeatGrip
  });
  t.after(() => game.dispose());
  await game.ready;
  const cards = [-1, 0, 1].map(n => ({
    from: v().set(n * .05, .88, .41), to: v().set(.19 * n, .765, 1.8), rotation: new T.Quaternion()
  }));
  const single = game.begin(0, cards[0].from, cards[0].to, 0, 1000);
  const packet = game.beginPacket(0, cards, 1000, 1000);
  const near = game.begin(0, cards[1].from, single.launch.clone().setY(.765).add(v().set(0,0,.04)), 2000, 1000);
  assert.ok(near.slide.z > near.launch.z && near.slide.z < near.to.z, 'braking never reverses a short throw');
  const dt = .000001;
  for (const move of [single, near, ...packet]) {
    const at = phase => game.place(move, phase, v());
    const velocity = (t, delta) => at(t + delta).sub(at(t)).divideScalar(delta);
    const { release, land } = move;
    const launch = velocity(release, dt);
    assert.ok(launch.length() > .1);
    assert.ok(launch.distanceTo(velocity(release, -dt)) < .002);
    if (move.packet) assert.ok(launch.distanceTo(move.packet.velocity) < .002);
    const landing = velocity(land, -dt).setY(0);
    assert.ok(landing.distanceTo(velocity(land, dt)) < .002);
    assert.ok(velocity(1, -dt).length() < .001);
    assert.ok(at(1).distanceTo(move.to) < 1e-8);
  }
});

test('Poker hands follow both hinged cards, check twice on the felt and push a raised wager', async t => {
  for (const local of [false, true]) {
    const arena = new T.Group();
    arena.rotation.y = .32;
    arena.scale.setScalar(1.12);
    const group = new T.Group();
    const seat = { ...seatSurface(2, 5), index: 2, group, wagerLift: .068 };
    group.position.copy(seat.forward).multiplyScalar(3.31).setY(.698);
    group.lookAt(0, .698, 0);
    arena.add(group);
    const targetHeight = 1.31625 * 2.7 * 1.14;
    let bones, pose;
    if (local) {
      const host = createTexasTuriSeat({
        chairWidth: 1.31625, targetHeight, seatTop: .131625, seatHeight: .324,
        seatedZOffset: .065, load: () => load(TURI_MODEL_URL), saveData: false
      });
      t.after(() => host.dispose());
      bones = (await host.setPlayers([seat], [{ isHuman: true }])).bones;
      const camera = new T.PerspectiveCamera();
      pose = now => host.update(camera, Math.PI, now / 1000, false);
    } else {
      const actor = createOpponent(await load(ARENA_BOARD_HUMAN_URL), {
        id: 'board', model: 'chess', build: 1, preserveMaterials: true
      }, { targetHeight, seatTop: .131625, lower: -1.2, inward: .08 });
      group.add(actor.root);
      actor.root.position.y += .131625;
      bones = actor.bones;
      pose = now => actor.pose(seat, now, false);
    }
    const point = name => arena.worldToLocal(bones.get(name).getWorldPosition(v()));
    const tip = side => point(side + 'handindex4');
    const pelvis = point('hips');
    const rest = bones.get('righthandindex2').quaternion.clone();
    const { contact, lift, lower, release } = TEXAS_CARDS_TIMING;
    seat.pokerActionAt = 1000;
    seat.pokerAction = 'CARDS';
    for (const age of [contact, (contact + lift) / 2, lift, lower, release]) {
      pose(seat.pokerActionAt + age);
      for (const [i, side] of ['right', 'left'].entries()) {
        assert.ok(tip(side).distanceTo(texasCardTouchPoint(seat, age, v(), i)) < .025);
        assert.ok(point(side + 'handpinky4').y > TABLE_HEIGHT);
      }
      assert.ok(pelvis.distanceTo(point('hips')) < 1e-6);
    }
    pose(seat.pokerActionAt + release + 50);
    assert.ok(point('righthandthumb4').y > TABLE_HEIGHT + .016, 'thumb clears the lowered cards');
    seat.pokerActionAt = 2000;
    seat.pokerAction = 'CHECK';
    let wrist;
    for (const age of [180, 255, 346]) {
      pose(seat.pokerActionAt + age);
      const middle = point('righthandmiddle4').y - TABLE_HEIGHT;
      if (age === 255) {
        assert.ok(tip('right').y > TABLE_HEIGHT + .075 && middle > .075, 'lift between taps');
        assert.ok(Math.abs(point('righthand').y - wrist) < .04, 'fingers lead the rebound');
      } else {
        assert.ok(tip('right').distanceTo(texasCheckTouchPoint(seat)) < .015);
        assert.ok(middle > .005 && middle < .026, 'middle finger lands with the index');
        wrist = point('righthand').y;
      }
    }
    pose(seat.pokerActionAt + 395);
    assert.ok(point('righthandthumb4').y > TABLE_HEIGHT + .016, 'thumb stays raised after the second tap');
    seat.pokerActionAt = 3000;
    seat.pokerAction = 'CHIP';
    for (const age of [227, 381, 535]) {
      pose(seat.pokerActionAt + age);
      assert.ok(tip('right').distanceTo(texasChipHandTouchPoint(seat, age)) < .028);
      assert.ok(rest.angleTo(bones.get('righthandindex2').quaternion) > .12);
    }
    pose(4000);
    assert.ok(rest.angleTo(bones.get('righthandindex2').quaternion) < .001);
  }
});
