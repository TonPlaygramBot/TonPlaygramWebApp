import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import * as THREE from '../webapp/node_modules/three/build/three.module.js';
import { HumanModelLoader } from '../webapp/src/games/tiranastreets/HumanModelLoader.ts';
import { frameBilliardApproach, clearPoolSightline, createLiveBilliardPlayers, fitPoolAimRails } from '../webapp/src/pages/Games/shared/liveBilliardPlayers.ts';
import { captureRoyalPlayerView, applyBilliardPlayerView, royalCueLineView } from '../webapp/src/pages/Games/shared/royalCameraControls.ts';
import { PoolRoyalShotCamera } from '../webapp/src/pages/Games/shared/poolRoyalShotCamera.ts';
import { createPoolRoyalCue } from '../webapp/src/pages/Games/shared/createPoolRoyalCue.ts';
import { readPoolRoyalMetrics } from '../scripts/read-pool-royal-metrics.mjs';
import { readSnookerViewMetrics } from '../scripts/read-snooker-view-metrics.mjs';

test('an obstructed local Pool sightline clears the head and raised butt without moving the aim point', () => {
  const ball = new THREE.Vector3(10, 25, -3);
  for (const aspect of [390 / 844, 844 / 390]) for (let i = 0; i < 12; i++) {
    const yaw = i * Math.PI / 6;
    const project = (depth, height) => ball.clone().add(new THREE.Vector3(
      Math.sin(yaw) * depth, height, Math.cos(yaw) * depth));
    const camera = new THREE.PerspectiveCamera(66, aspect, .01, 500);
    camera.position.copy(project(32, 5));
    camera.lookAt(ball);
    camera.rotateX(.16);
    camera.updateMatrixWorld(true);
    const before = camera.matrixWorld.clone();
    const lens = new THREE.PerspectiveCamera();
    const eye = project(24, 5), butt = project(40, 9);
    assert.equal(clearPoolSightline(camera, lens, ball, eye, butt, 1), lens);
    assert.ok(camera.matrixWorld.equals(before));
    const white = ball.clone().project(lens);
    assert.ok(Math.abs(white.x) < 1e-8);
    assert.ok(Math.abs(white.y - ball.clone().project(camera).y) < 1e-8);
    assert.ok(eye.clone().project(lens).y < white.y - .4);
    assert.equal(clearPoolSightline(lens, camera, ball, eye, butt, 1), null, 'a clear view is unchanged');
    assert.equal(clearPoolSightline(camera, lens, ball, eye, project(-32, 4), 1), null, 'opposite rail');
    assert.equal(clearPoolSightline(camera, lens, ball, eye, project(40, 1), 1), lens, 'head alone');
    assert.equal(clearPoolSightline(camera, lens, ball, project(-25, 4), butt, 1), lens, 'butt alone');
  }
});

test('near-rail portrait aim also clears the shooting elbow with the head off-axis', () => {
  // In the captured frame the head cleared the white but the raised
  // elbow covered it. Preserve that same screen-space touch ray.
  const ball = new THREE.Vector3(-1.0484, 1.8976, -16.6485);
  const camera = new THREE.PerspectiveCamera(66, 390 / 844, .04, 4000);
  camera.position.set(-1.791568, 13.706268, -33.900247);
  camera.lookAt(camera.position.clone().add(new THREE.Vector3(.034241, -.60582, .794864)));
  camera.updateMatrixWorld(true);
  const pixel = ball.clone().project(camera);
  const eye = new THREE.Vector3(1.99, 8.7, -29.4);
  const rear = new THREE.Vector3(-1.89, 6.663, -36.205);
  const radius = .4924;
  const lens = camera.clone();
  const elbow = new THREE.Vector3(-2.03, 11.59, -30.57);
  const ray = new THREE.Ray(camera.position.clone(), ball.clone().sub(camera.position).normalize());
  assert.ok(ray.distanceToPoint(elbow) < 2 * radius);
  assert.equal(clearPoolSightline(camera, lens, ball, eye, rear, radius, elbow), lens);
  ray.set(lens.position, ball.clone().sub(lens.position).normalize());
  assert.ok(ray.distanceToPoint(elbow) > 2.5 * radius);
  const held = ball.clone().project(lens);
  assert.ok(Math.hypot(held.x - pixel.x, held.y - pixel.y) < .0001);
  const without = camera.clone(), away = camera.clone();
  clearPoolSightline(camera, without, ball, eye, rear, radius);
  clearPoolSightline(camera, away, ball, eye, rear, radius, elbow.setX(12));
  assert.ok(away.matrixWorld.equals(without.matrixWorld), 'an elbow away from the shot has no effect');
});

test('the Snooker opening in landscape clears the arm without taking over an oblique view', () => {
  // Table-local sample from the first address after rotating 390×844 to 844×390.
  const camera = new THREE.PerspectiveCamera(66, 844 / 390, .04, 4000);
  camera.position.set(2.6294, 28.4252, -109.419);
  camera.lookAt(camera.position.clone().add(new THREE.Vector3(0, -.50622, .862404)));
  camera.updateMatrixWorld(true);
  const ball = new THREE.Vector3(2.6294, 1.5037, -51.2756);
  const eye = new THREE.Vector3(20, 20, -72);
  const elbow = new THREE.Vector3(3.0497, 22.828, -93.7534);
  const rear = new THREE.Vector3(4.0504, 3.4638, -101.0692);
  const radius = 1.2338;
  const before = ball.clone().project(camera);
  const ray = new THREE.Ray(camera.position.clone(), ball.clone().sub(camera.position).normalize());
  assert.ok(ray.distanceToPoint(elbow) < 2 * radius);
  const lens = new THREE.PerspectiveCamera();
  assert.equal(clearPoolSightline(camera, lens, ball, eye, rear, radius, elbow), lens);
  ray.set(lens.position, ball.clone().sub(lens.position).normalize());
  assert.ok(ray.distanceToPoint(elbow) > 3 * radius);
  const after = ball.clone().project(lens);
  assert.ok(Math.hypot(before.x - after.x, before.y - after.y) < .0001);
  assert.equal(clearPoolSightline(camera, lens, ball, eye, rear.setX(13.138), radius, elbow), null);
});

test('landscape Pool fits the rack and both far corners around the same white-ball ray', async () => {
  // Lifted lens, direction and scale recorded at 844 x 390 on the free AI
  // route. The white was centred horizontally at y=173 in the capture.
  const m = await readPoolRoyalMetrics();
  const table = new THREE.Group();
  table.scale.setScalar(.346590475);
  table.updateMatrixWorld(true);
  const world = (x, y, z) => table.localToWorld(new THREE.Vector3(x, y, z));
  const camera = new THREE.PerspectiveCamera(66, 844 / 390, .04, 4000);
  camera.position.set(-1.575759, 15.329863, -28.890542);
  camera.lookAt(camera.position.clone().add(new THREE.Vector3(.026611, -.785936, .617735)));
  camera.updateMatrixWorld(true);
  const ray = new THREE.Raycaster();
  const screen = new THREE.Vector2(0, 1 - 2 * 173 / 390);
  ray.setFromCamera(screen, camera);
  const white = ray.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0),
    -m.ballY * table.scale.y), new THREE.Vector3());
  const size = { ...m, railY: m.clothY + m.railH };
  const far = [1, -1].map(sign => world(sign * m.tableW / 2, size.railY,
    (m.playL + m.tableW - m.playW) / 2));
  const rack = world(0, m.ballY + m.ballR, m.playL / 4 + 4 * m.ballR);
  assert.ok(rack.clone().project(camera).y > 1);
  for (const p of far) assert.ok(p.clone().project(camera).y > 1);
  for (const aspect of [844 / 390, 800 / 360, 932 / 430]) {
    const lens = camera.clone();
    lens.aspect = aspect;
    lens.updateProjectionMatrix();
    const target = white.clone();
    if (aspect !== camera.aspect) target.x += .8; // off-axis touch target
    const pixel = target.clone().project(lens);
    const projection = lens.projectionMatrix.clone();
    fitPoolAimRails(lens, target, table.matrixWorld, size);
    assert.ok(lens.quaternion.equals(camera.quaternion), 'no rotation');
    assert.ok(projection.equals(lens.projectionMatrix), 'no change to the projection');
    for (const p of [...far, rack]) {
      const projected = p.clone().project(lens);
      assert.ok(Math.abs(projected.y) <= .920001 && Math.abs(projected.x) < 1);
    }
    const fitted = target.clone().project(lens);
    assert.ok(Math.hypot(fitted.x - pixel.x, fitted.y - pixel.y) < 1e-8);
    ray.setFromCamera(pixel, lens);
    assert.ok(ray.ray.distanceToPoint(target) < 1e-8, 'touch still selects the white');
    const look = lens.getWorldDirection(new THREE.Vector3()).add(lens.position);
    const shot = new PoolRoyalShotCamera();
    shot.beginShot(captureRoyalPlayerView(lens, look, table, null));
    const held = shot.resolve({ eye: null, stroke: true, shooting: true, cueBlend: 1, now: 10 });
    const released = new THREE.PerspectiveCamera(held.fov, aspect, lens.near, lens.far);
    released.zoom = held.zoom;
    released.updateProjectionMatrix();
    released.position.copy(table.localToWorld(held.position.clone()));
    released.lookAt(table.localToWorld(held.target.clone()));
    released.updateMatrixWorld(true);
    for (const p of [...far, rack, target]) {
      assert.ok(p.clone().project(released).distanceTo(p.clone().project(lens)) < 1e-8,
        'no jump when the shot camera takes over');
    }
  }
  for (const aspect of [390 / 844, 844 / 390]) {
    const other = camera.clone();
    other.aspect = aspect;
    if (aspect > 1) other.zoom = .5; // already fits
    other.updateProjectionMatrix();
    const before = other.matrixWorld.clone();
    fitPoolAimRails(other, white, table.matrixWorld, size);
    assert.ok(before.equals(other.matrixWorld));
  }
  camera.setViewOffset(844, 390, 4, -5, 844, 390);
  const customPosition = camera.position.clone();
  fitPoolAimRails(camera, white, table.matrixWorld, size);
  assert.ok(customPosition.equals(camera.position));
});

test('local and AI shots use the original table cue with real skinned models in both games', async t => {
  const loaded = [];
  t.mock.method(HumanModelLoader.prototype, 'loadAsync', async function(url) {
    this.register(() => ({ name: 'TestImages', loadTexture: () => Promise.resolve(null) }));
    this.register(() => ({ name: 'EXT_texture_webp', loadTexture: async () => new THREE.Texture() }));
    const data = await readFile(new URL('../webapp/public' + url, import.meta.url));
    const gltf = await this.parseAsync(data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength), '');
    loaded.push(url);
    return gltf;
  });
  for (const game of ['pool', 'snooker']) {
    const m = game === 'pool' ? await readPoolRoyalMetrics() : await readSnookerViewMetrics();
    const table = new THREE.Group();
    table.position.y = 10;
    table.scale.setScalar(.5);
    const cue = { pos: { x: 0, y: m.playL / 4 }, active: true };
    const cueStick = new THREE.Group();
    const cueRadius = m.ballR / .0525 * .009;
    const wood = createPoolRoyalCue({ ballRadius: m.ballR, length: m.cueLength, tipRadius: cueRadius, snooker: game === 'snooker' });
    cueStick.add(wood.body);
    cueStick.userData.shadow = new THREE.Group();
    cueStick.position.set(0, m.ballY, cue.pos.y - wood.tipLocal.z + m.ballR);
    table.add(cueStick);
    const players = createLiveBilliardPlayers(table, { ...m, game, cueStick, cueRadius, cueTipLocal: wood.tipLocal,
      cueButtLocal: wood.buttLocal, railY: m.clothY + m.railH });
    const anchor = new THREE.Vector3(0, m.ballY, cue.pos.y);
    const camera = new THREE.PerspectiveCamera();
    camera.position.set(80, 100, 70);
    const frame = { now: 10, camera, anchor, activeSeat: 'A', localSeat: 'A', cue,
      balls: [cue], striking: false, power: .3, hidden: false };
    const shot = JSON.stringify([cue, anchor, cueStick.position, cueStick.quaternion]);
    const loadingLens = players.draw({ ...frame, protectAim:true, playerHeight:0 });
    assert.ok(loadingLens && loadingLens !== camera, game + ' frames the white without waiting for a GLB');
    assert.equal(players.actorsLoaded, false);
    assert.equal(players.addressedFor('A', cue.pos, {x:0,y:-1}), true, 'no dependency on downloading a model');
    const find = () => table.getObjectByName('PoolRoyalReferencePlayers');
    const end = Date.now() + 20000;
    while (!find()?.children.length && Date.now() < end) await new Promise(resolve => setTimeout(resolve, 10));
    assert.ok(find()?.children.length);
    const focus = table.localToWorld(anchor.clone());
    camera.position.copy(table.localToWorld(anchor.clone().add(
      new THREE.Vector3(0, m.ballR, m.cueLength * .7))));
    camera.lookAt(focus);
    camera.updateMatrixWorld(true);
    const startY = focus.clone().project(camera).y;
    let aimCamera;
    for (let i = 0; i < 45; i++) {
      frame.now += 33;
      aimCamera = players.draw({ ...frame, protectAim: true });
    }
    assert.ok(players.players[0].walk, game + ' keeps the city walk clip through GLTF loading');
    assert.equal(players.players[1].walk, undefined, 'the opponent retains its own rig');
    assert.ok(aimCamera && aimCamera !== camera, game + ' clears the raised cue in local aim');
    assert.ok(Math.abs(focus.clone().project(aimCamera).y - startY) < 1e-8);
    assert.ok(aimCamera.position.y > camera.position.y);
    assert.equal(players.draw({ ...frame, protectAim: true, striking: true }), null, 'do not take over the stroke');
    assert.equal(players.draw({ ...frame, protectAim: false }), null, 'manual camera');
    assert.equal(players.draw({ ...frame, activeSeat: 'B', protectAim: true }), null, 'AI camera');
    for (const activeSeat of ['A', 'B']) {
      for (let i = 0; i < 18; i++) {
        frame.now += 33;
        players.draw({ ...frame, activeSeat, striking: i >= 15 });
      }
      table.updateMatrixWorld(true);
      let skins = 0, cues = 0, turi = 0;
      table.traverseVisible(object => {
        if (object.name === 'PoolRoyalOriginalCue') cues++;
        if (object.userData.playerCharacterId === 'turi') turi++;
        if (object.isSkinnedMesh) skins++;
        if (object.isBone) assert.ok(object.matrixWorld.elements.every(Number.isFinite));
      });
      assert.ok(find().visible && skins > 1);
      assert.equal(turi, 1);
      assert.equal(cues, 1);
      assert.equal(JSON.stringify([cue, anchor, cueStick.position, cueStick.quaternion]), shot);
      console.log({ game, activeSeat, skins, turi, cues });
    }
    const carried = seat => table.getObjectByName('BilliardCueInHand-' + seat);
    const cueStripe = body => body.children.find(mesh => mesh.userData.isCueStripe);
    const originalMaterial = wood.stripeMaterial;
    const used = [];
    wood.body.children[0].geometry.addEventListener('dispose', () => used.push('host'));
    cueStripe(carried('B')).material.addEventListener('dispose', () => used.push('trim'));
    assert.notEqual(cueStripe(carried('B')).material, originalMaterial);
    assert.equal(cueStripe(carried('A')).material, originalMaterial);
    assert.equal(carried('B').children[0].geometry, wood.body.children[0].geometry);

    // End the visit. As the white rolls the two owners keep their cues
    // and the standing shooter does not follow the white around the rail.
    cueStick.visible = false;
    const old = players.players[0].movement.root.clone();
    const y = cue.pos.y;
    for (let i = 0; i < 12; i++) {
      cue.pos.y -= m.ballR;
      frame.now += 50;
      players.draw(frame);
      assert.ok(carried('A').visible && carried('B').visible);
      assert.equal(wood.body.visible, false);
      assert.ok(old.distanceTo(players.players[0].movement.root) < 1e-5);
    }
    cue.pos.y = y;
    cueStick.visible = true;
    const pending = { seat: 'B', deadline: 0 };
    let walking = 0, lowering = 0, previousWeight = 0;
    for (let i = 0; i < 300; i++) {
      frame.now += 50;
      players.draw({ ...frame, activeSeat: 'B' });
      const actor = players.players.find(p => p.seat === 'B');
      if (players.atTable) {
        assert.equal(wood.body.userData.cueOwner, 'B');
        assert.equal(cueStripe(wood.body).material, cueStripe(carried('B')).material);
        assert.equal(carried('B').visible, false);
        assert.ok(carried('A').visible);
        assert.ok(actor.movement.settled);
        if (players.readyToShoot) break;
        continue;
      }
      players.extendAddress(pending);
      assert.ok(pending.deadline > 0);
      assert.ok(carried('B').visible && carried('A').visible);
      assert.equal(wood.body.visible, false);
      assert.equal(cueStick.userData.shadow.visible, false);
      assert.ok(actor.carry.weight >= previousWeight);
      previousWeight = actor.carry.weight;
      const model = carried('B');
      model.updateMatrix();
      for (const [local, expected] of [[wood.tipLocal, actor.carry.tip], [wood.buttLocal, actor.carry.back]]) {
        assert.ok(local.clone().applyMatrix4(model.matrix).distanceTo(expected) < 1e-5);
      }
      if (actor.movement.velocity.lengthSq() > .01) walking++;
      if (actor.carry.weight > 0) {
        assert.ok(actor.movement.settled);
        lowering++;
      }
    }
    assert.ok(walking > 4 && lowering > 4, game + ' must walk and lower the cue');
    assert.equal(players.readyToShoot, true, game + ' AI settles before striking');
    assert.equal(players.actorsLoaded, true);
    assert.equal(players.addressedFor('B', cue.pos, {x:0,y:-1}), true);
    assert.equal(players.addressedFor('A', cue.pos, {x:0,y:-1}), false);
    assert.equal(players.addressedFor('B', {x:m.ballR,y:cue.pos.y}, {x:0,y:-1}), false);
    assert.equal(players.addressedFor('B', cue.pos, {x:.1,y:-1}), false);
    players.draw({ ...frame, activeSeat: 'B', striking: true });
    assert.equal(JSON.stringify([cue, anchor, cueStick.position, cueStick.quaternion]), shot);
    // The next local visit is at the opposite rail. From its first frame
    // the view must follow the white, not the travelling avatar's eyes.
    camera.aspect = 390 / 844;
    camera.updateProjectionMatrix();
    const originalCamera = camera.matrixWorld.clone();
    cue.pos.y = -y;
    cueStick.rotation.y = Math.PI;
    cueStick.position.z = cue.pos.y + wood.tipLocal.z - m.ballR;
    const white = table.localToWorld(new THREE.Vector3(0, m.ballY, cue.pos.y));
    let approachFrames = 0;
    const loweringViews = new Set();
    for (let i=0; i<300; i++) {
      frame.now += 50;
      const lens = players.draw({ ...frame, protectAim:true, playerHeight:0 });
      if (players.atTable) break;
      assert.ok(lens && lens !== camera);
      const shooter = players.players.find(p => p.seat === 'A');
      if (shooter.state === 'dragging' && shooter.carry.weight > .25) {
        loweringViews.add(lens.position.y.toFixed(4));
      }
      const screen = white.clone().project(lens);
      assert.ok(Math.abs(screen.x) < 1e-6 && Math.abs(screen.y + .28) < 1e-6, game + ' holds the cue on the mobile sightline');
      assert.deepEqual(camera.matrixWorld, originalCamera, 'preserve the manual orbit');
      assert.equal(players.addressedFor('A', cue.pos, {x:0,y:1}), false);
      approachFrames++;
    }
    assert.ok(loweringViews.size > 2, game + ' eases into the eye pose while lowering the cue');
    assert.ok(approachFrames > 3 && players.atTable, game + ' transitions from walk to address');
    players.hide();
    assert.equal(players.addressedFor('A', cue.pos, {x:0,y:1}), false, 'replay hide clears the stance');
    assert.ok(wood.body.visible);
    assert.equal(cueStripe(wood.body).material, originalMaterial);
    assert.equal(find().visible, false);
    players.disable();
    assert.equal(find(), undefined);
    players.dispose();
    assert.deepEqual(used, ['trim'], 'release only owned materials, never the original cue');
    assert.deepEqual(table.children, [cueStick]);
  }
  assert.equal(loaded.length, 4);
  const { selectedPlayerUrl } = await import('../webapp/src/games/tiranastreets-november/playerCatalog.mjs');
  assert.equal(loaded.filter(url => url === selectedPlayerUrl()).length, 2);
});

test('live route callbacks keep the shooter on the anchored stroke and respect the opt-in switch', async () => {
  const { runInNewContext } = await import('node:vm');
  for (const game of ['PoolRoyale', 'SnookerRoyal']) {
    const source = await readFile(new URL('../webapp/src/pages/Games/' + game + '.jsx', import.meta.url), 'utf8');
    const start = source.indexOf('if (humanPlayers.enabled.current)');
    const end = source.indexOf('ballRenderLod.render(renderer, scene, renderCamera, balls);', start);
    assert.ok(start > 0 && end > start);
    const callback = source.slice(start, end);
    const support = { restGrip: new THREE.Vector3(0, 5, 4) };
    let frame = null;
    const context = {
      now: 10, cue: {}, balls: [], renderCamera: {}, support,
      humanPlayers: { enabled: { current: false } },
      playerHeightRef: { current: 0 },
      livePlayers: { draw(data) { frame = data; }, disable() { frame = null; } },
      syncAddressLock() {},
      cueAnimating: false, localSeatRef: { current: 'A' }, powerRef: { current: .6 }, displayedPower: .74,
      frameRef: { current: { activePlayer: 'B' } }, characterShotShooter: 'A',
      characterShotShooterRef: { current: 'A' }, cueStickAnchorRef: { current: new THREE.Vector3() },
      cueGalleryStateRef: { current: null }, inHandPlacementModeRef: { current: false },
      activeRenderCameraRef: { current: null }, lastCameraTargetRef: { current: new THREE.Vector3() },
      shootingRef: {current:false}, topViewRef: {current:false}, lookModeRef: {current:false},
      pocketCameraStateRef: {current:null}, aiSpectatorCamera: {},
      replayPlaybackRef: { current: null }, hudRef: { current: { over: false } }
    };
    const tick = () => runInNewContext(callback, context);
    tick();
    assert.equal(frame, null);
    context.humanPlayers.enabled.current = true;
    tick();
    assert.equal(frame.activeSeat, 'B');
    assert.equal(frame.camera, context.renderCamera);
    assert.equal(frame.localSeat, 'A');
    assert.equal(frame.playerHeight, 0);
    context.playerHeightRef.current = 1;
    tick();
    assert.equal(frame.playerHeight, 1);
    if (game === 'PoolRoyale') assert.equal(frame.power, context.displayedPower);
    if (game === 'SnookerRoyal') assert.equal(frame.support, support);
    context.cueAnimating = true;
    tick();
    assert.equal(frame.activeSeat, 'A');
    assert.equal(frame.anchor, context.cueStickAnchorRef.current);
    context.cueAnimating = false;
    context.frameRef.current.activePlayer = 'A';
    const corrected = new THREE.PerspectiveCamera();
    context.livePlayers.draw = data => {
      frame = data;
      return data.protectAim ? corrected : null;
    };
    tick();
    assert.equal(context.renderCamera, corrected);
    assert.equal(context.activeRenderCameraRef.current, corrected);
    context.renderCamera = context.aiSpectatorCamera;
    tick();
    assert.equal(frame.protectAim, false);
    assert.equal(context.renderCamera, context.aiSpectatorCamera);
    context.renderCamera = corrected;
    for (const gate of ['topViewRef', 'lookModeRef', 'shootingRef', 'pocketCameraStateRef']) {
      context[gate].current = true;
      tick();
      assert.equal(frame.protectAim, false);
      context[gate].current = false;
    }
    context.replayPlaybackRef.current = {};
    tick();
    assert.equal(frame.hidden, true);
    context.humanPlayers.enabled.current = false;
    tick();
    assert.equal(frame, null);
  }
});

test('portrait Snooker keeps the white clear of the raised elbow while the shaft leads the camera', () => {
  // Captured at first address. Positions relative to the white in ball radii.
  const ball = new THREE.Vector3();
  const camera = new THREE.PerspectiveCamera(66, 390 / 844, .04, 4000);
  camera.position.set(0, 30.76, -62.37);
  camera.lookAt(camera.position.clone().add(new THREE.Vector3(0, -.50622, .862404)));
  camera.updateMatrixWorld(true);
  const lens = new THREE.PerspectiveCamera();
  const eye = new THREE.Vector3(13.65, 14.86, -13.6);
  const elbow = new THREE.Vector3(1.992, 17.72, -36.552);
  const butt = new THREE.Vector3(4.385, 1.589, -40.137);
  const ray = c => new THREE.Ray(c.position.clone(), ball.clone().sub(c.position).normalize());
  assert.ok(ray(camera).distanceToPoint(elbow) < 2.1);
  const pixel = ball.clone().project(camera);
  assert.equal(clearPoolSightline(camera, lens, ball, eye, butt, 1, elbow), lens);
  assert.ok(ray(lens).distanceToPoint(elbow) > 4);
  const held = ball.clone().project(lens);
  assert.ok(Math.hypot(held.x - pixel.x, held.y - pixel.y) < 1e-6);
  assert.equal(clearPoolSightline(camera, lens, ball, eye, butt, 1), null);
  assert.equal(clearPoolSightline(camera, lens, ball, eye, butt, 1, elbow.clone().setX(9)), null);
  assert.equal(clearPoolSightline(camera, lens, ball, eye, butt.clone().setX(8), 1, elbow), null);
});

test('follow the approach without moving the white touch pixel or overwriting the manual camera', () => {
  const ball = new THREE.Vector3(-8, 1.7, 2);
  for (const aspect of [430 / 932, 932 / 430]) {
    const camera = new THREE.PerspectiveCamera(65, aspect, .02, 400);
    camera.position.set(-18, 7, -11);
    camera.lookAt(ball);
    camera.rotateX(.16);
    camera.rotateY(.045);
    camera.updateMatrixWorld(true);
    const matrix = camera.matrixWorld.clone();
    const target = ball.clone().project(camera);
    let distance = Infinity;
    for (let i = 0; i <= 16; i++) {
      const lens = frameBilliardApproach(camera, new THREE.PerspectiveCamera(), ball, 19, i / 16);
      assert.ok(lens.position.distanceTo(ball) <= distance + 1e-6);
      distance = lens.position.distanceTo(ball);
      const after = ball.clone().project(lens);
      assert.ok(Math.hypot(after.x - target.x, after.y - target.y) < 1e-8);
      assert.ok(camera.matrixWorld.equals(matrix));
      if (!i) assert.ok(distance > camera.position.distanceTo(ball));
      if (i === 16) assert.ok(camera.position.distanceTo(lens.position) < 1e-7);
    }
  }
});

test('the last approach view meets the aligned shooting eye without a jump', () => {
  const table=new THREE.Group(), ball=new THREE.Vector3(1,3,5);
  const direction=new THREE.Vector3(3,0,4).normalize();
  const eye=new THREE.Vector3(-1,10,-4);
  const camera=new THREE.PerspectiveCamera(66,360/800,.01,400);
  const lens=new THREE.PerspectiveCamera();
  for (const hz of [30,60,120]) {
    let previousY=0;
    for(let i=0;i<=hz;i++){
      const sight=royalCueLineView(ball,direction,21,.4,eye,i/hz);
      applyBilliardPlayerView(camera,lens,table,sight,0);
      const screen=ball.clone().project(lens);
      assert.ok(Math.abs(screen.x)<1e-6 && Math.abs(screen.y+.28)<1e-6);
      assert.ok(lens.position.y>=previousY-1e-9);
      previousY=lens.position.y;
    }
    assert.ok(Math.abs(lens.position.y-eye.y)<1e-6);
    assert.ok(Math.abs(lens.position.distanceTo(ball)-eye.distanceTo(ball))<1e-6);
  }
});
