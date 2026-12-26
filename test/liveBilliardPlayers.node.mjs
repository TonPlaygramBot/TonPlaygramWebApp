import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import * as THREE from '../webapp/node_modules/three/build/three.module.js';
import { HumanModelLoader } from '../webapp/src/games/tiranastreets/HumanModelLoader.ts';
import { clearPoolSightline, createLiveBilliardPlayers } from '../webapp/src/pages/Games/shared/liveBilliardPlayers.ts';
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

test('local and AI shots use the original table cue with real skinned models in both games', async t => {
  const loaded = [];
  t.mock.method(HumanModelLoader.prototype, 'loadAsync', async function(url) {
    this.register(() => ({ name: 'TestImages', loadTexture: () => Promise.resolve(null) }));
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
    players.draw(frame);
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
    if (game === 'pool') {
      assert.ok(aimCamera && aimCamera !== camera, 'a low cue view behind Turi uses the clear lens');
      assert.ok(Math.abs(focus.clone().project(aimCamera).y - startY) < 1e-8);
      assert.ok(aimCamera.position.y > camera.position.y);
    } else assert.equal(aimCamera, null, 'the separate Snooker view remains unchanged');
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
    players.hide();
    assert.equal(find().visible, false);
    players.disable();
    assert.equal(find(), undefined);
    players.dispose();
    assert.deepEqual(table.children, [cueStick]);
  }
  assert.equal(loaded.length, 4);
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
      livePlayers: { draw(data) { frame = data; }, disable() { frame = null; } },
      cueAnimating: false, localSeatRef: { current: 'A' }, powerRef: { current: .6 },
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
    if (game === 'SnookerRoyal') assert.equal(frame.support, support);
    context.cueAnimating = true;
    tick();
    assert.equal(frame.activeSeat, 'A');
    assert.equal(frame.anchor, context.cueStickAnchorRef.current);
    if (game === 'PoolRoyale') {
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
      for (const gate of ['topViewRef', 'lookModeRef', 'shootingRef', 'pocketCameraStateRef']) {
        context[gate].current = true;
        tick();
        assert.equal(frame.protectAim, false);
        context[gate].current = false;
      }
    }
    context.replayPlaybackRef.current = {};
    tick();
    assert.equal(frame.hidden, true);
    context.humanPlayers.enabled.current = false;
    tick();
    assert.equal(frame, null);
  }
});
