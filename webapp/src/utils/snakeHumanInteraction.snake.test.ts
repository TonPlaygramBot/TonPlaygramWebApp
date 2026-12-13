// @vitest-environment node
import { beforeAll, expect, it, vi } from 'vitest';
import { readFile } from 'node:fs/promises';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { createRestoredSeatedHumanActor, loadSeatedHumanTemplate } from '../pages/Games/shared/seatedHumanActors';
import { createSnakeHumanInteraction, worldPoint } from './snakeHumanInteraction';
import { createSnakeDiceInteraction, SNAKE_DICE_RELEASE_MS, SNAKE_DICE_PRESENTATION_MS } from './snakeDiceInteraction';
import { createSnakeFirearmAnimation, createSnakeFirearmFallback } from './snakeFirearmAnimation';
import { prepareSnakeFirearm, readSnakeWeaponContacts, snakeWeaponProfile } from './snakeWeaponGrip';
import { resolveSeatedPlayerEyePosition } from './seatedPlayerView';
import { attachSnakeSeatActor, createSnakeDiceRollAnimation, fitSnakeSeatedView, computeDiceThrowLayout, getDiceOrientationQuaternion, updateSnakeSeatWeapons, SNAKE_SCENE_DIMENSIONS as D } from '../components/SnakeBoard3D';
import { LUDO_DICE_PRESENTATION_MS, LUDO_DICE_TIMING } from './ludoDiceMotion';
import { getLudoFirearmTiming } from './ludoFirearmPresentation';
import { TURI_CHARACTER } from '../config/playerCharacter';

let template: THREE.Object3D;
beforeAll(async () => {
  const loader = new GLTFLoader();
  loader.register(() => ({ name: 'PoseTestTextures', loadTexture: () => Promise.resolve(null) }));
  const bytes = await readFile('public/assets/pool-royale/readyplayer.me.glb');
  template = (await loader.parseAsync(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength), '')).scene;
});
function fixture(yaw: number) {
  const scene = new THREE.Scene(), chair = new THREE.Group(); scene.add(chair);
  chair.position.set(0, D.chairBaseHeight, D.chairRadius + D.bottomChairExtra).applyAxisAngle(THREE.Object3D.DEFAULT_UP, yaw);
  chair.rotation.y = Math.PI + yaw;
  const restored = createRestoredSeatedHumanActor(template, chair, { targetHeight: 1.13, seatHeight: D.seatHeight })!;
  const human = createSnakeHumanInteraction(restored.actor)!;
  const point = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z).applyAxisAngle(THREE.Object3D.DEFAULT_UP, yaw);
  const boardRoot = new THREE.Group(); boardRoot.scale.set(D.footprintScale, D.boardScale, D.footprintScale);
  boardRoot.position.y = D.tableHeight - 0.01; scene.add(boardRoot);
  const anchor = new THREE.Object3D(); anchor.position.y = D.avatarAnchorHeight; chair.add(anchor);
  const seat = ((Math.round(yaw / (Math.PI / 2)) % 4) + 4) % 4;
  const anchors = []; anchors[seat] = anchor;
  const diceBaseY = 0.33 * D.tileSize * 8 / 10.2 + D.diceSize * 0.5 + D.tileSize * 0.02;
  const board = { root: boardRoot, seatAnchors: anchors, diceBaseY };
  const layout = computeDiceThrowLayout(board, seat, 1);
  return { scene, chair, human, point, board, seat, boardRoot, pickup: layout.basePositions[0] };
}

it('preserves the original seated leg rotations, size and foot positions', () => {
  const scene = new THREE.Scene(), chair = new THREE.Group(); scene.add(chair);
  chair.position.set(0, D.chairBaseHeight, D.chairRadius + D.seatClearance);
  chair.rotation.y = Math.PI;
  const { actor } = createRestoredSeatedHumanActor(template, chair, { targetHeight: 1.13, seatHeight: D.seatHeight })!;
  const legs = ['RightUpLeg', 'RightLeg', 'RightFoot', 'LeftUpLeg', 'LeftLeg', 'LeftFoot'].map(name => actor.getObjectByName(name)!);
  const before = legs.map(bone => ({ position: bone.position.clone(), quaternion: bone.quaternion.clone(), world: worldPoint(bone) }));
  const scale = actor.scale.clone();
  const human = createSnakeHumanInteraction(actor)!;
  human.reset();
  legs.forEach((bone, i) => {
    expect(bone.position.equals(before[i].position)).toBe(true);
    expect(bone.quaternion.angleTo(before[i].quaternion)).toBeLessThan(1e-7);
    expect(worldPoint(bone).distanceTo(before[i].world)).toBeLessThan(1e-10);
  });
  expect(actor.scale.equals(scale)).toBe(true);
  human.dispose();
});

it.each([0, Math.PI / 2, Math.PI, -Math.PI / 2])('reaches a stationary die, carries it and releases continuously at seat yaw %f', yaw => {
  const { scene, human, point, boardRoot, pickup } = fixture(yaw);
  // Nonuniform parent scaling is present on the production Snake board.
  const parent = boardRoot;
  const die = new THREE.Object3D(); parent.add(die); die.position.copy(pickup);
  const initial = die.position.clone(), initialQ = die.quaternion.clone(), rootPosition = human.actor.position.clone();
  const destination = parent.worldToLocal(point(0.08, 1.01, 1.7));
  const target = new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.PI / 2, 0, 0));
  const feet = ['RightFoot', 'LeftFoot'].map(name => human.actor.getObjectByName(name)!);
  const footPositions = feet.map(worldPoint);
  const animation = createSnakeDiceInteraction(die, destination, { human, startedAt: 0, target });
  expect(human.arms.right.fingers.Index).toHaveLength(3);
  for (let time = 0; time < 640; time += 10) {
    animation.update(time);
    expect(die.position.distanceTo(initial)).toBeLessThan(1e-12);
    expect(die.quaternion.angleTo(initialQ)).toBeLessThan(1e-7);
    if (time >= 480) {
      expect(worldPoint(human.arms.right.palm).distanceTo(worldPoint(die))).toBeLessThan(0.002);
      feet.forEach((foot, index) => expect(worldPoint(foot).distanceTo(footPositions[index])).toBeLessThan(0.002));
    }
  }
  for (let time = 640; time < SNAKE_DICE_RELEASE_MS; time += 10) {
    animation.update(time);
    expect(worldPoint(human.arms.right.palm).distanceTo(worldPoint(die))).toBeLessThan(1e-8);
    expect(human.actor.position.distanceTo(rootPosition)).toBeLessThan(1e-12);
  }
  animation.update(SNAKE_DICE_RELEASE_MS - 0.001); const beforeRelease = worldPoint(die);
  animation.update(SNAKE_DICE_RELEASE_MS);
  expect(worldPoint(die).distanceTo(beforeRelease)).toBeLessThan(1e-5);
  expect(animation.update(SNAKE_DICE_PRESENTATION_MS)).toBe(true);
  expect(die.position.distanceTo(destination)).toBeLessThan(1e-10);
  expect(die.quaternion.angleTo(target)).toBeLessThan(1e-7);
  animation.dispose(); animation.dispose(); human.dispose();
});

it.each(['glockSidearmAttack', 'uziSprayAttack', 'ak47VolleyAttack', 'shotgunBlastAttack', 'sniperShotAttack'])('holds %s at both grips and aims from its actual muzzle', id => {
  for (const yaw of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) {
    const { scene, human, point } = fixture(yaw);
    const rack = prepareSnakeFirearm(createSnakeFirearmFallback(), id, human.unit * snakeWeaponProfile(id).lengthInArms);
    rack.rotation.x = Math.PI / 2; rack.rotation.y = yaw;
    rack.position.copy(point(0.65, 1.03, 2.05)); scene.add(rack);
    const initial = rack.matrix.clone(), scale = rack.scale.clone();
    const target = point(-0.35, 1.02, 0.5);
    const motion = createSnakeFirearmAnimation({ scene, weaponId: id, parkedWeapon: rack, origin: worldPoint(rack), target, human, startedAt: 0, reducedMotion: true });
    for (let time = 0; time < 420; time += 20) {
      motion.update(time);
      expect(rack.visible).toBe(true);
      expect(rack.scale.equals(scale)).toBe(true);
      if (time >= 320) expect(worldPoint(human.arms.right.palm).distanceTo(readSnakeWeaponContacts(rack)!.grip)).toBeLessThan(0.003);
    }
    motion.update(1020);
    expect(rack.visible).toBe(false);
    const held = scene.getObjectByName('snake-held-firearm')!;
    const contact = readSnakeWeaponContacts(held)!;
    expect(worldPoint(human.arms.right.palm).distanceTo(contact.grip)).toBeLessThan(0.003);
    expect(worldPoint(human.arms.left.palm).distanceTo(contact.support)).toBeLessThan(0.003);
    const bore = contact.muzzle.clone().sub(contact.stock).normalize();
    expect(target.clone().sub(contact.muzzle).cross(bore).length()).toBeLessThan(0.003);
    motion.update(getLudoFirearmTiming(id).durationMs + 480);
    expect(rack.visible).toBe(true);
    expect(held.visible).toBe(false);
    expect(motion.update(motion.duration)).toBe(true);
    motion.dispose(); human.dispose();
    expect(rack.scale.equals(scale)).toBe(true);
  }
});

it.each([30, 60, 90])('preserves contact after skipped pickup frames at %i Hz', fps => {
  const { scene, human, point } = fixture(0);
  const die = new THREE.Object3D(); scene.add(die); die.position.copy(point(0, 1.01, 1.65));
  const destination = point(0, 1.01, 1.7);
  const motion = createSnakeDiceInteraction(die, destination, { human, startedAt: 0 });
  for (let time = 800; time <= SNAKE_DICE_PRESENTATION_MS; time += 1000 / fps) motion.update(time);
  expect(motion.update(SNAKE_DICE_PRESENTATION_MS)).toBe(true);
  expect(die.position.distanceTo(destination)).toBeLessThan(1e-10);
  motion.dispose(); human.dispose();
});


it('reaches the production parking slots without moving or resizing the gun before contact', () => {
  const loading = vi.spyOn(GLTFLoader.prototype, 'loadAsync').mockResolvedValue({ scene: null } as any);
  try {
    for (const yaw of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) {
      const { scene, human, point, board, seat, boardRoot } = fixture(yaw);
      const weaponDisplayGroup = new THREE.Group(); weaponDisplayGroup.userData.byPlayer = new Map(); boardRoot.add(weaponDisplayGroup);
      const liveBoard = { ...board, scene, weaponDisplayGroup, getSeatHuman: () => human,
        tableInfo: { surfaceY: D.tableHeight }, boardLookTarget: new THREE.Vector3(0, D.tableHeight, 0) };
      const players = [{ seatIndex: seat, weaponType: 'poly-assault-rifle-01' }];
      updateSnakeSeatWeapons(liveBoard, players);
      const rack = weaponDisplayGroup.userData.byPlayer.get(`seat-${seat}`);
      const contacts = readSnakeWeaponContacts(rack)!;
      const origin = worldPoint(rack), target = point(0, 0.95, 0.2);
      const motion = createSnakeFirearmAnimation({ scene, weaponId: 'assaultRifleAttack', human, parkedWeapon: rack, origin, target, startedAt: 0 });
      for (let time = 320; time <= 400; time += 10) {
        motion.update(time);
        expect(worldPoint(rack).distanceTo(origin)).toBeLessThan(1e-10);
        expect(worldPoint(human.arms.right.palm).distanceTo(contacts.grip)).toBeLessThan(0.003);
      }
      for (let time = 420; time < 1600; time += 1000 / 60) {
        motion.update(time);
        const held = readSnakeWeaponContacts(scene.getObjectByName('snake-held-firearm')!)!;
        expect(worldPoint(human.arms.right.palm).distanceTo(held.grip)).toBeLessThan(0.003);
        if (time >= 1020) expect(worldPoint(human.arms.left.palm).distanceTo(held.support)).toBeLessThan(0.003);
      }
      motion.dispose(); expect(rack.visible).toBe(true); human.dispose();
    }
  } finally { loading.mockRestore(); }
});

it.each([2, 3, 4])('lands for the next of %i seated players without torso lean or a handoff slide', count => {
  const yaws = count === 2 ? [0, Math.PI] : Array.from({ length: count }, (_, i) => i * Math.PI / 2);
  const seats = yaws.map(fixture);
  for (let roller = 0; roller < count; roller++) {
    const source = seats[roller], receiver = seats[(roller + count - 1) % count];
    const die = new THREE.Object3D(); source.boardRoot.add(die); die.position.copy(source.pickup);
    const destinationWorld = receiver.boardRoot.localToWorld(receiver.pickup.clone());
    const destination = source.boardRoot.worldToLocal(destinationWorld.clone());
    const motion = createSnakeDiceInteraction(die, destination, { human: source.human, startedAt: 0 });
    const spine = source.human.actor.getObjectByName('Spine')!, hips = source.human.actor.getObjectByName('Hips')!;
    const spineQ = spine.quaternion.clone(), hipsPosition = hips.position.clone();
    for (let t = 0; t <= 1120; t += 10) {
      motion.update(t);
      expect(spine.quaternion.angleTo(spineQ)).toBeLessThan(1e-7);
      expect(hips.position.distanceTo(hipsPosition)).toBeLessThan(1e-10);
      if (t >= 480) expect(worldPoint(source.human.arms.right.palm).distanceTo(worldPoint(die))).toBeLessThan(0.003);
    }
    // Compare both sides of release in world space, including nonuniform board scale.
    motion.dispose(); die.position.copy(source.pickup);
    const fresh = createSnakeDiceInteraction(die, destination, { human: source.human, startedAt: 0 });
    fresh.update(1119.99); const before = worldPoint(die);
    fresh.update(1120); const release = worldPoint(die);
    fresh.update(1120.01); const after = worldPoint(die);
    expect(worldPoint(source.human.arms.right.palm).distanceTo(after)).toBeLessThan(0.00001);
    expect(release.clone().sub(before).divideScalar(0.00001).distanceTo(after.clone().sub(release).divideScalar(0.00001))).toBeLessThan(0.02);
    fresh.update(SNAKE_DICE_PRESENTATION_MS);
    expect(worldPoint(die).distanceTo(destinationWorld)).toBeLessThan(1e-9);
    fresh.dispose();
    const pickup = createSnakeDiceInteraction(die, source.pickup, { human: receiver.human, startedAt: 3000 });
    const receiverSpine = receiver.human.actor.getObjectByName('Spine')!, q = receiverSpine.quaternion.clone();
    for (let time = 3000; time <= 3640; time += 10) {
      pickup.update(time);
      expect(receiverSpine.quaternion.angleTo(q)).toBeLessThan(1e-7);
      expect(worldPoint(die).distanceTo(destinationWorld)).toBeLessThan(0.003);
      if (time >= 3480) expect(worldPoint(receiver.human.arms.right.palm).distanceTo(destinationWorld)).toBeLessThan(0.003);
    }
    pickup.dispose();
  }
  seats.forEach(s => s.human.dispose());
});

it.each(['polyAssaultRifle01Attack', 'polyPistol01Attack', 'polyShotgun01Attack'])('uses the actual %s grip geometry throughout draw and recoil', async id => {
  const loader = new GLTFLoader(); loader.register(() => ({ name: 'ContactTextures', loadTexture: () => Promise.resolve(null) }));
  const bytes = await readFile(`public/assets/tirana-streets/imported/${id}.glb`);
  const model = (await loader.parseAsync(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength), '')).scene;
  const { scene, human, point } = fixture(0);
  const rack = prepareSnakeFirearm(model, id, human.unit * snakeWeaponProfile(id).lengthInArms);
  rack.rotation.x = Math.PI / 2; rack.position.copy(point(0.65, 0.92, 2.05)); scene.add(rack);
  const target = point(-0.35, 0.94, 0.5);
  const motion = createSnakeFirearmAnimation({ scene, weaponId: id, parkedWeapon: rack, origin: worldPoint(rack), target, human, startedAt: 0 });
  for (let time = 420; time < 1700; time += 17) {
    motion.update(time);
    const contacts = readSnakeWeaponContacts(scene.getObjectByName('snake-held-firearm')!)!;
    expect(worldPoint(human.arms.right.palm).distanceTo(contacts.grip)).toBeLessThan(0.003);
    if (time >= 1020) expect(worldPoint(human.arms.left.palm).distanceTo(contacts.support)).toBeLessThan(0.003);
    const radial = new THREE.Vector3(1, 0, 0).applyQuaternion(human.arms.right.basis).applyQuaternion(human.arms.right.hand.getWorldQuaternion(new THREE.Quaternion()));
    expect(radial.dot(contacts.up)).toBeGreaterThan(0.95);
  }
  motion.dispose(); human.dispose();
});

it.each([0, Math.PI / 2, Math.PI, -Math.PI / 2])('centers the readable result between board and player at yaw %f', yaw => {
  const { boardRoot, pickup, chair, human } = fixture(yaw);
  const center = boardRoot.getWorldPosition(new THREE.Vector3());
  const die = boardRoot.localToWorld(pickup.clone()).sub(center).setY(0);
  const towardPlayer = chair.position.clone().sub(center).setY(0).normalize();
  expect(die.clone().normalize().distanceTo(towardPlayer)).toBeLessThan(1e-9);
  expect(die.length()).toBeGreaterThan(D.tileSize * 4 * D.footprintScale + D.diceSize);
  expect(die.length()).toBeLessThan(D.tableRadius - D.diceSize);
  human.dispose();
});

it.each([1, 2, 3, 4, 5, 6])('pinches landed face %i above the tabletop with thumb contact and fixed finger lengths', face => {
  const { scene, human, boardRoot, pickup } = fixture(0);
  const die = new THREE.Mesh(new THREE.BoxGeometry(D.diceSize, D.diceSize, D.diceSize), new THREE.MeshBasicMaterial());
  boardRoot.add(die); die.position.copy(pickup); die.quaternion.copy(getDiceOrientationQuaternion(face));
  const half = D.diceSize * 0.5; die.userData.gripHalfExtent = half;
  const lengths = Object.values(human.arms.right.fingers).flat().map(bone => [bone, bone.position.length()] as const);
  const motion = createSnakeDiceInteraction(die, pickup, { human, startedAt: 0 }); motion.update(630);
  const thumb = human.fingertip('right', 'Thumb'), local = die.worldToLocal(thumb.clone());
  const surface = die.localToWorld(local.clone().clampScalar(-half, half));
  expect(thumb.distanceTo(surface)).toBeLessThan(0.003);
  for (const name of ['Thumb', 'Index', 'Middle', 'Ring', 'Pinky']) {
    expect(human.fingertip('right', name).y).toBeGreaterThan(D.tableHeight + 0.01);
  }
  lengths.forEach(([bone, length]) => expect(bone.position.length()).toBeCloseTo(length, 10));
  motion.dispose(); human.dispose();
});

it.each([
  ['turi', 'public/assets/tirana-streets/players/turi.glb'],
  ['rpm-current', 'public/assets/pool-royale/readyplayer.me.glb']
])('uses the seated %s rig for the live Ludo-style dice throw', async (id, path) => {
  const loader = new GLTFLoader();
  loader.register(() => ({ name: 'LiveDiceTextures', loadTexture: () => Promise.resolve(null) }));
  const bytes = await readFile(path);
  const model = (await loader.parseAsync(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength), '')).scene;
  model.userData.playerCharacterId = id;
  const { scene, chair, boardRoot, pickup } = fixture(0);
  const entry = attachSnakeSeatActor(model, chair, id === 'turi' ? 0 : 1)!;
  expect(entry.actor.parent).toBe(chair);
  expect(entry.diceHand.rig.rightHand?.isBone).toBe(true);

  const die = new THREE.Group();
  die.userData.setValue = (value: number) => die.quaternion.copy(getDiceOrientationQuaternion(value));
  boardRoot.add(die);
  die.position.copy(pickup);
  const landing = pickup.clone().setZ(-pickup.z);
  const startedAt = performance.now();
  const motion = createSnakeDiceRollAnimation([die], {
    actor: entry, basePositions: [landing], values: [6], rollId: 1,
    visibility: { update() {}, dispose() {} }
  });
  const handAtRest = worldPoint(entry.rig.rightHand!);
  if (id === 'rpm-current') {
    const span = handAtRest.distanceTo(worldPoint(entry.rig.leftHand!));
    expect(span / entry.actor.scale.x).toBeGreaterThan(0);
    expect(span).toBeLessThan(entry.interaction.unit);
  }
  motion.update(startedAt + LUDO_DICE_TIMING.reach);
  expect(die.position.distanceTo(pickup)).toBeLessThan(1e-6);
  expect(worldPoint(entry.rig.rightHand!).distanceTo(handAtRest)).toBeGreaterThan(0.02);
  motion.update(startedAt + LUDO_DICE_TIMING.windup);
  expect(die.position.y).toBeGreaterThan(pickup.y);
  motion.update(startedAt + LUDO_DICE_PRESENTATION_MS + 100);
  expect(die.position.distanceTo(landing)).toBeLessThan(1e-6);
  expect(die.quaternion.angleTo(getDiceOrientationQuaternion(6))).toBeLessThan(1e-6);
  expect(worldPoint(entry.rig.rightHand!).distanceTo(handAtRest)).toBeLessThan(1e-6);
  expect(entry.actor.parent).toBe(chair);
  motion.dispose();
  scene.clear();
});

it('keeps Ludo fixed lens and real eye anchor at narrow portrait widths', async () => {
  const loader = new GLTFLoader();
  loader.register(() => ({ name: 'PortraitTextures', loadTexture: () => Promise.resolve(null) }));
  const bytes = await readFile('public/assets/tirana-streets/players/turi.glb');
  const gltf = await loader.parseAsync(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength), '');
  const model = await loadSeatedHumanTemplate({
    option: TURI_CHARACTER, targetHeight: D.humanHeight, visualScaleMultiplier: D.humanScale,
    createLoader: () => ({ loadAsync: async () => gltf })
  });
  const { chair, boardRoot } = fixture(0);
  const actor = attachSnakeSeatActor(model, chair, 0)!;
  expect(new THREE.Box3().setFromObject(actor.actor, true).min.y).toBeCloseTo(D.floorY, 5);
  expect(chair.worldToLocal(worldPoint(actor.rig.hips)).z).toBeCloseTo(D.humanSeatOffset, 6);
  const head = worldPoint(actor.rig.head);
  const target = new THREE.Vector3(0, D.tableHeight + 0.08, 0);
  const board = { root: boardRoot, baseLevelTop: 0.05 };
  const eye = new THREE.Vector3();
  for (const [width, height] of [[320, 740], [390, 844], [430, 932]]) {
    const aspect = width / height;
    const fov = fitSnakeSeatedView(actor.rig.head, board, target, aspect, eye);
    const camera = new THREE.PerspectiveCamera(fov, aspect, 0.06, 100);
    camera.position.copy(eye);
    camera.lookAt(target);
    camera.updateMatrixWorld(true);
    expect(eye.z).toBeLessThan(head.z);
    const unlifted = new THREE.Vector3();
    resolveSeatedPlayerEyePosition(actor.rig.head, target, unlifted);
    expect(eye.distanceTo(unlifted)).toBeCloseTo(0.12, 12);
    expect(eye.y).toBeCloseTo(unlifted.y + 0.12, 12);
    // The fixed lens fits the entire playable spiral on portrait displays.
    for (const x of [-0.26, 0.26]) for (const z of [-0.26, 0.26]) {
      const projected = new THREE.Vector3(x, D.tableHeight + 0.064, z).project(camera);
      expect(Math.abs(projected.x)).toBeLessThan(0.95);
    }
    expect(fov).toBe(78);
    const screen = target.clone().project(camera);
    expect(Math.abs(screen.x)).toBeLessThan(1e-7);
    expect(Math.abs(screen.y)).toBeLessThan(1e-7);
  }
});

it('raises the seated camera once and preserves fallback through repeated missing heads', () => {
  const head = new THREE.Object3D(); head.position.set(0, 0.8, 1);
  const target = new THREE.Vector3(0, 0.2, 0);
  const eye = new THREE.Vector3();
  fitSnakeSeatedView(head, {}, target, 1, eye);
  const expected = new THREE.Vector3();
  resolveSeatedPlayerEyePosition(head, target, expected);
  expect(eye.y - expected.y).toBeCloseTo(0.12, 12);
  expect(eye.x).toBe(expected.x); expect(eye.z).toBe(expected.z);
  // Compare with the shared resolver rather than duplicating its eye offsets.
  const stable = eye.clone();
  for (let i = 0; i < 30; i++) {
    fitSnakeSeatedView(head, {}, target, 1, eye);
    expect(eye.distanceTo(stable)).toBeLessThan(1e-12);
    fitSnakeSeatedView(null, {}, target, 1, eye);
    expect(eye.distanceTo(stable)).toBeLessThan(1e-12);
    head.position.x = NaN;
    fitSnakeSeatedView(head, {}, target, 1, eye);
    expect(eye.distanceTo(stable)).toBeLessThan(1e-12);
    head.position.x = 0;
  }
});
