import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as T from '../webapp/node_modules/three/build/three.module.js';
import { GLTFLoader } from '../webapp/node_modules/three/examples/jsm/loaders/GLTFLoader.js';
import { clone } from '../webapp/node_modules/three/examples/jsm/utils/SkeletonUtils.js';
import { applyLudoSeatedHumanPose } from '../webapp/src/utils/ludoSeatedPose.js';
import { createLudoWeaponHands, createLudoWeaponMotion, restLudoHands } from '../webapp/src/utils/ludoWeaponGrip.ts';
import { prepareSnakeFirearm, readSnakeWeaponContacts } from '../webapp/src/utils/snakeWeaponGrip.ts';
import { tipPosition } from '../webapp/src/games/chess/anatomicalHand.ts';

// Use the same seat lookup as the page, including Turi's swapped finger names.
const source = readFileSync(new URL('../webapp/src/pages/Games/LudoBattleRoyal.jsx', import.meta.url), 'utf8');
const save = Function('THREE', source.slice(source.indexOf('function normalizeBoneName('),
  source.indexOf('function resetBoneRig(')) + 'return saveBoneRig;')(T);
const loader = new GLTFLoader();
loader.register(() => ({ name: 'geometry-test-textures', loadTexture: async () => new T.Texture() }));
async function glb(path) {
  const file = readFileSync(new URL('../webapp/public/assets/' + path + '.glb', import.meta.url));
  return (await loader.parseAsync(file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength), '')).scene;
}
const world = o => o.getWorldPosition(new T.Vector3());
const timing = { pickupLeadMs: 420, preFireLeadMs: 1020, durationMs: 4200 };
const actors = {
  turi: await glb('tirana-streets/players/turi'),
  rpm: await glb('pool-royale/readyplayer.me')
};
const weapons = {
  polyAssaultRifle01Attack: await glb('tirana-streets/imported/polyAssaultRifle01Attack'),
  polyShotgun01Attack: await glb('tirana-streets/imported/polyShotgun01Attack'),
  polyPistol01Attack: await glb('tirana-streets/imported/polyPistol01Attack')
};

const twoHanded = id => !id.includes('Pistol');

function fixture(who, id, seat = 0, flatRail = false) {
  const scene = new T.Group(), root = new T.Group();
  scene.add(root);
  scene.position.set(.3, .12, -.2);
  scene.rotation.y = .17;
  scene.scale.setScalar(seat % 2 ? .74 : 1);
  root.rotation.y = seat * Math.PI / 2;
  const actor = clone(actors[who]);
  root.add(actor);
  actor.scale.setScalar(1.033);
  actor.userData.playerCharacterId = who;
  const rig = save(actor), hands = createLudoWeaponHands(rig);
  let relax;
  const idle = () => {
    applyLudoSeatedHumanPose(rig, 'idle', 1, 0, {}, { idleBreathAmp: 0 }, !(seat % 2));
    relax?.();
    scene.updateMatrixWorld(true);
  };
  idle();
  relax = restLudoHands(hands);
  idle();
  const supported = twoHanded(id);
  const parked = prepareSnakeFirearm(weapons[id].clone(), id, supported ? .8 : .4);
  parked.rotation.x = (flatRail || seat % 2 ? -1 : 1) * Math.PI / 2;
  parked.scale.setScalar(seat % 2 ? .7 : 1);
  root.add(parked);
  const shoulder = root.worldToLocal(world(rig.rightUpperArm));
  parked.position.copy(shoulder).add(new T.Vector3(.01, -.25, .305));
  const target = root.localToWorld(shoulder.clone().add(new T.Vector3(.22, -.35, 1.3)));
  const weapon = parked.clone();
  scene.add(weapon);
  scene.updateMatrixWorld(true);
  const motion = createLudoWeaponMotion(hands, weapon, parked, id, supported);
  const update = (ms, recoil = 0) => {
    idle();
    const carrying = motion.update(ms, timing, target, recoil, .026);
    scene.updateMatrixWorld(true);
    return carrying;
  };
  return { rig, hands, weapon, parked, motion, target, update };
}

function nearestSkin(rig, chain, target) {
  const p = new T.Vector3();
  let nearest = Infinity;
  rig.root.traverse(mesh => {
    if (!mesh.isSkinnedMesh) return;
    const { skinWeight, skinIndex } = mesh.geometry.attributes;
    const joints = chain.map(bone => mesh.skeleton.bones.indexOf(bone));
    if (joints[0] < 0) return;
    for (let i = 0; i < skinWeight.count; i++) {
      for (let k = 0; k < 4; k++) {
        if (skinWeight.getComponent(i, k) <= .4 || !joints.includes(skinIndex.getComponent(i, k))) continue;
        mesh.getVertexPosition(i, p).applyMatrix4(mesh.matrixWorld);
        nearest = Math.min(nearest, target.distanceTo(p));
        break;
      }
    }
  });
  return nearest;
}

for (const who of Object.keys(actors)) for (const id of Object.keys(weapons)) {
  test(who + ' · ' + id + ' · rail, grip, shot, recovery and release follow the same sockets', () => {
    for (let seat = 0; seat < 4; seat++) {
      const { rig, hands, weapon, parked, motion, target, update } = fixture(who, id, seat);
      const rest = rig.bones.map(bone => bone.matrix.clone());
      const base = rig.bones.map(bone => bone.position.clone());
      const contacts = readSnakeWeaponContacts(parked);
      const near = (a, b) => assert.ok(a.distanceTo(b) < 1e-6);
      const checkRack = () => {
        const actual = readSnakeWeaponContacts(weapon);
        for (const key of ['grip', 'muzzle', 'support', 'stock']) near(actual[key], contacts[key]);
      };
      const checkClosing = ms => {
        update(ms);
        const curl = digit => {
          const { bind, bone } = hands.profiles.right.fingers[digit].joints[1];
          return bind.angleTo(bone.quaternion);
        };
        assert.ok(curl('Middle') > curl('Ring') && curl('Ring') > curl('Pinky'), 'staggered grip');
      };
      checkClosing(220);
      assert.equal(update(272), false);
      assert.equal(update(273), true);
      checkRack();
      update(1020);
      const aimed = readSnakeWeaponContacts(weapon);
      assert.ok(aimed.muzzle.clone().sub(aimed.stock).angleTo(target.clone().sub(aimed.muzzle)) < 1e-5);
      near(world(motion.muzzle), aimed.muzzle);
      const before = tipPosition(hands.rig.rightIndex);
      const index = hands.rig.rightIndex[1].quaternion.clone();
      update(1020, 1);
      const shot = readSnakeWeaponContacts(weapon);
      rig.bones.forEach((bone, i) => near(bone.position, base[i]));
      for (const side of twoHanded(id) ? ['right', 'left'] : ['right']) {
        const hand = rig[side + 'Hand'];
        const fingerDirection = hands.profiles[side].forward.clone().applyQuaternion(hand.getWorldQuaternion(new T.Quaternion()));
        const armDirection = world(hand).sub(world(rig[side + 'ForeArm']));
        assert.ok(armDirection.angleTo(fingerDirection) < 1.1, side + ' wrist folds too far');
      }
      assert.ok(index.angleTo(hands.rig.rightIndex[1].quaternion) > .02, 'trigger finger flexes');
      assert.ok(before.distanceTo(shot.trigger) > tipPosition(hands.rig.rightIndex).distanceTo(shot.trigger));
      assert.ok(shot.muzzle.distanceTo(aimed.muzzle) > .005 * hands.arm);
      const ejection = world(motion.ejection);
      assert.ok(ejection.distanceTo(shot.trigger) < .2 * hands.arm);
      assert.ok(ejection.distanceTo(shot.trigger) < ejection.distanceTo(shot.muzzle));
      const skin = (chain, target) => nearestSkin(rig, chain, target) / hands.arm;
      assert.ok(skin(hands.rig.rightIndex, shot.trigger) < .028, 'trigger reaches the skinned finger pad');
      assert.ok(skin(hands.rig.rightMiddle, shot.grip) < .036, 'main grip');
      if (twoHanded(id)) {
        assert.ok(skin(hands.rig.leftMiddle, shot.support) < .032, 'support grip');
        assert.ok(shot.stock.distanceTo(world(rig.rightUpperArm)) < .31 * hands.arm, 'shoulder brace');
        // A close socket alone can also mean fingers went through the model.
        const across = shot.muzzle.clone().sub(shot.stock).cross(shot.up).normalize();
        const offset = digit => tipPosition(hands.rig['left' + digit]).sub(shot.support).dot(across);
        assert.ok(offset('Thumb') < 0);
        for (const digit of ['Index', 'Middle', 'Ring', 'Pinky']) {
          assert.ok(offset(digit) > 0, digit + ' opposes the thumb across the fore-end');
        }
      } else {
        assert.ok(rest[rig.bones.indexOf(rig.leftHand)].equals(rig.leftHand.matrix));
      }
      update(1020);
      near(world(motion.muzzle), aimed.muzzle);
      near(tipPosition(hands.rig.rightIndex), before);
      assert.equal(update(timing.durationMs - 650), true);
      assert.ok(index.angleTo(hands.rig.rightIndex[1].quaternion) > .02, 'index relaxes before lowering');
      near(world(motion.muzzle), aimed.muzzle);
      assert.equal(update(3940), false);
      checkRack();
      checkClosing(timing.durationMs - 215);
      assert.equal(update(4300), false);
      rig.bones.forEach((bone, i) => assert.ok(rest[i].equals(bone.matrix), bone.name + ' returns to idle'));
    }
  });
}

test('an incomplete imported hand keeps the original mount', () => {
  assert.equal(createLudoWeaponHands({}), undefined);
});


test('RPM wrists settle above the lap on both stool types in every rotated seat', () => {
  for (let seat = 0; seat < 4; seat++) {
    const { rig, hands, update } = fixture('rpm', 'polyAssaultRifle01Attack', seat);
    for (const time of [0, timing.durationMs]) {
      update(time);
      for (const side of ['left', 'right']) {
        const wrist = world(rig[side + 'Hand']);
        const shoulder = world(rig[side + 'UpperArm']);
        const axis = world(rig[side === 'right' ? 'leftUpperArm' : 'rightUpperArm']).sub(shoulder).normalize();
        const elbow = world(rig[side + 'ForeArm']).sub(shoulder);
        const forward = new T.Vector3(0, 0, 1).applyQuaternion(rig.root.getWorldQuaternion(new T.Quaternion()));
        assert.ok(elbow.dot(axis) > -.05 * hands.arm, 'elbow clears the outer armrest');
        assert.ok(elbow.dot(forward) > .06 * hands.arm, 'elbow sits forward of the seat back');
        const inboard = wrist.clone().sub(shoulder).dot(axis) / hands.arm;
        assert.ok(inboard > -.04 && inboard < .21, 'hand stays within chair width');
        assert.ok(wrist.y < shoulder.y - hands.arm * .42);
        assert.ok(wrist.y > world(rig[side + 'LowerLeg']).y);
      }
    }
  }
});

// The flat rack lies across each player's front edge. Exercise the full
// transitions, not just contact keyframes where both poses are constrained.
for (const who of Object.keys(actors)) {
  test(who + ' · no wrist flip or grip slip while lifting and lowering on the flat rail', () => {
    for (const id of Object.keys(weapons)) {
      const { rig, hands, weapon, update } = fixture(who, id, 1, true);
      const supported = twoHanded(id);
      const previous = {};
      const check = ms => {
        update(ms);
        for (const side of supported ? ['left', 'right'] : ['right']) {
          const hand = rig[side + 'Hand'];
          const forward = hands.profiles[side].forward.clone().applyQuaternion(hand.getWorldQuaternion(new T.Quaternion()));
          const arm = world(hand).sub(world(rig[side + 'ForeArm']));
          assert.ok(arm.angleTo(forward) < 1.32, side + ' folds backwards at ' + ms);
          if (previous[side]) {
            assert.ok(hand.quaternion.angleTo(previous[side]) < .6, side + ' flips at ' + ms);
          }
          previous[side] = hand.quaternion.clone();
        }
        if (ms >= 280 && ms <= timing.durationMs - 260) {
          const { grip } = readSnakeWeaponContacts(weapon);
          assert.ok(world(hands.rig.rightMiddle[1]).distanceTo(grip) < .08 * hands.arm, 'palm drift at ' + ms);
        }
      };
      for (let ms = 0; ms <= timing.preFireLeadMs; ms += 20) check(ms);
      for (let ms = timing.durationMs - 640; ms <= timing.durationMs; ms += 20) check(ms);
    }
  });

  test(who + ' · recoil rotates about the stock or wrist and eases back to aim', () => {
    for (const id of Object.keys(weapons)) {
      const { rig, hands, weapon, update } = fixture(who, id, 3, true);
      const supported = twoHanded(id);
      const anchor = pose => supported ? pose.stock : world(rig.rightHand);
      const axis = pose => pose.muzzle.clone().sub(pose.stock).normalize();
      const time = timing.preFireLeadMs;
      update(time);
      const rest = readSnakeWeaponContacts(weapon);
      const start = anchor(rest), forward = axis(rest);
      let peak, previous = Infinity;
      for (const recoil of [1, .75, .5, .25, .1, 0]) {
        update(time + (1 - recoil) * 94, recoil);
        const pose = readSnakeWeaponContacts(weapon);
        const movement = anchor(pose).clone().sub(start).divideScalar(hands.arm);
        assert.ok(movement.dot(forward) <= 1e-6, 'recoil stays behind rest');
        assert.ok(movement.projectOnPlane(forward).length() < 1e-5, 'no sideways pivot drift');
        const rise = axis(pose).angleTo(forward);
        if (recoil === 1) {
          peak = rise;
          assert.ok(supported ? rise < .025 : rise > .04, 'wrist allows more rotation than a braced stock');
        }
        assert.ok(rise < previous, 'monotonic recovery');
        if (recoil === .1) assert.ok(rise < .05 * peak, 'settles gently before the next shot');
        if (!recoil) assert.ok(pose.muzzle.distanceTo(rest.muzzle) < 1e-6);
        previous = rise;
      }
    }
  });

  test(who + ' · off-axis shots keep the supporting fingers on the fore-end', () => {
    for (let seat = 0; seat < 4; seat++) {
      const { rig, hands, weapon, target, update } = fixture(who, 'polyAssaultRifle01Attack', seat, true);
      const direction = new T.Vector3(seat < 2 ? -.85 : .85, -.35, .61);
      direction.applyQuaternion(rig.root.getWorldQuaternion(new T.Quaternion()));
      target.copy(world(rig.rightUpperArm)).add(direction);
      for (const recoil of [0, 1]) {
        update(timing.preFireLeadMs, recoil);
        const { grip, trigger, support } = readSnakeWeaponContacts(weapon);
        const skin = (chain, point) => nearestSkin(rig, chain, point) / hands.arm;
        assert.ok(skin(hands.rig.leftMiddle, support) < .036, 'support hand reaches throughout recoil');
        assert.ok(skin(hands.rig.rightMiddle, grip) < .036, 'main hand remains planted');
        if (recoil) assert.ok(skin(hands.rig.rightIndex, trigger) < .028, 'index pad stays on trigger');
      }
    }
  });
}
