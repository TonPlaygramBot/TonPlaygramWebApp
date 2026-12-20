import vm from 'node:vm';
import { recenterDiceBoardYaw } from '../webapp/src/utils/diceBoardGestures.mjs';
import { resolveSeatedPlayerEyePosition } from '../webapp/src/utils/seatedPlayerView.ts';
import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import {
  Group,
  PerspectiveCamera,
  Vector3,
  Vector2,
  Raycaster,
  Plane
} from '../webapp/node_modules/three/build/three.module.js';
import { createLudoSeatCamera } from '../webapp/src/utils/ludoSeatCamera.ts';
import {
  applyLudoCinematicPose,
  resolveLudoFirearmCameraPose
} from '../webapp/src/utils/ludoCameraPresentation.ts';

const radius = (15 * 0.075 * 3.22 * 0.72 * 0.374) / 2;
const die = 0.054;
const neutral = { yaw: 0, pitch: 0, active: false };
function setup(width = 390, height = 844) {
  const camera = new PerspectiveCamera(78, width / height, 0.1, 5000);
  const home = new Vector3(0, 0.08, -0.017);
  const target = home.clone();
  const eye = new Vector3(0.02, 0.58, 0.92);
  const seat = createLudoSeatCamera(camera, target, radius, die);
  const draw = (action = null, delta = 1 / 60, reduced = false, look = neutral) =>
    seat.update(eye, home, action, 0.074, look, delta, reduced);
  return { camera, home, eye, target, seat, draw };
}

function checkVisible(camera, label) {
  const span = radius + die * 1.18;
  for (const x of [-span, span])
    for (const z of [-span, span])
      for (const y of [0.074, 0.074 + die * 2.2]) {
        const p = new Vector3(x, y, z).project(camera);
        assert.ok(
          Math.abs(p.x) <= 0.94001 && Math.abs(p.y) <= 0.78001 && Math.abs(p.z) < 1,
          label + ' ' + p.toArray()
        );
      }
  assert.ok(
    new Vector3(0, 0.074, span).project(camera).y < new Vector3(0, 0.074, -span).project(camera).y,
    'bottom seat stayed at +Z'
  );
}

for (const [w, h] of [
  [320, 900],
  [360, 800],
  [390, 844],
  [430, 932],
  [844, 390],
  [1024, 768]
]) {
  test('seated Ludo keeps the board, rail and outside die lane visible at ' + w + 'x' + h, () => {
    const { camera, draw, eye, home, seat } = setup(w, h);
    draw();
    checkVisible(camera, 'seat');
    const v = new Vector3(radius, 0.1, radius).project(camera);
    const left = new Vector3(-radius, 0.1, radius).project(camera);
    if (w < h) assert.ok(v.x - left.x > 1.34, 'avoid a postage-stamp board');
    for (const direction of [-1, 1]) {
      for (let i = 0; i < 70; i++) {
        eye.y = i % 2 ? 0.93 : 0.27;
        draw(new Vector3(direction * 0.88, 0.13, direction * 0.54));
        checkVisible(camera, 'side action');
      }
      assert.equal(Math.sign(camera.position.x), direction);
    }
    eye.z = NaN;
    draw();
    checkVisible(camera, 'bad head sample');
    camera.aspect = h / w;
    camera.updateProjectionMatrix();
    seat.transition(0);
    draw(home);
    checkVisible(camera, 'rotated host');
    assert.equal(camera.fov, 78);
  });
}

test('zoom limits and recenter preserve the ray through the die after a resize', () => {
  const { camera, seat, target, draw } = setup();
  draw();
  const distance = camera.position.distanceTo(target);
  for (const [scale, factor] of [
    [0.001, 0.68],
    [NaN, 0.68],
    [-2, 0.68],
    [200, 1.34]
  ]) {
    seat.zoom(scale);
    draw();
    assert.ok(Math.abs(camera.position.distanceTo(target) - distance * factor) < 1e-9);
  }
  camera.aspect = 360 / 800;
  camera.updateProjectionMatrix();
  seat.center();
  draw();
  const dieCenter = new Vector3(0.52, 0.1, 0.38),
    p = dieCenter.clone().project(camera);
  const ray = new Raycaster();
  ray.setFromCamera(new Vector2(p.x, p.y), camera);
  const point = ray.ray.intersectPlane(new Plane(new Vector3(0, 1, 0), -dieCenter.y), new Vector3());
  assert.ok(point.distanceTo(dieCenter) < 1e-8);
  checkVisible(camera, 'centered');
});

for (const fps of [30, 60, 120])
  test('authored close-up returns smoothly at ' + fps + ' Hz', () => {
    const { camera, target, seat, draw } = setup();
    draw();
    const home = camera.position.clone();
    const pose = resolveLudoFirearmCameraPose({
      muzzle: new Vector3(0.3, 0.21, 0.4),
      target: new Vector3(-0.28, 0.13, -0.32),
      phase: 'impact'
    });
    for (let i = 0; i < fps; i++) {
      assert.equal(seat.shot(true, false, false), true);
      applyLudoCinematicPose(camera.position, target, pose, 1 / fps);
    }
    assert.ok(camera.position.distanceTo(pose.position) < 1e-8);
    assert.equal(camera.near, 0.025);
    assert.equal(seat.shot(false, false, false), false);
    draw(null, 1 / fps);
    assert.equal(camera.near, 0.1);
    assert.ok(camera.position.distanceTo(pose.position) < 0.1, 'no snap on release');
    for (let i = 1; i < fps * 0.55; i++) draw(null, 1 / fps);
    assert.ok(camera.position.distanceTo(home) < 1e-8);
  });

test('manual look cancels the current shot, and reduced motion skips new ones', () => {
  const { camera, seat, draw, target } = setup();
  draw();
  assert.ok(seat.shot(true, false, false));
  seat.interrupt();
  assert.equal(seat.shot(true, false, false), false);
  assert.equal(camera.near, 0.1);
  draw(null, 1 / 60, false, { yaw: 0.18, pitch: 0.04, active: true });
  assert.ok(target.x > 0);
  assert.equal(seat.shot(false, false, false), false);
  assert.equal(seat.shot(true, true, false), false);
  draw(new Vector3(2, 0.12, 1), 1 / 60, true);
  assert.equal(target.x, 0);
  assert.equal(seat.shot(true, false, false), true);
});

test('camera integration has one render-time pose writer and cleans up the viewport observer', () => {
  const src = readFileSync(
    new URL('../webapp/src/pages/Games/LudoBattleRoyal.jsx', import.meta.url),
    'utf8'
  );
  const start = src.indexOf('const cinematic = !overheadRef.current && framing.shot(');
  const end = src.indexOf('renderer.render(scene, camera);', start);
  assert.ok(start > 0 && end > start);
  const beforeDraw = src.slice(start, end);
  assert.match(beforeDraw, /framing\.update\(eye/);
  assert.ok(beforeDraw.indexOf('framing.update') < beforeDraw.indexOf('.project(camera)'));
  assert.doesNotMatch(beforeDraw, /controls\.update\(/);
  assert.match(src, /hostObserver\.observe\(host\)/);
  assert.match(src, /hostObserver\?\.disconnect\(\)/);
});

test('the live render loop follows a token, releases it on removal and respects overhead mode', () => {
  const src = readFileSync(
    new URL('../webapp/src/pages/Games/LudoBattleRoyal.jsx', import.meta.url),
    'utf8'
  );
  const end = src.indexOf('// Project badges and cast tap rays');
  const start = src.lastIndexOf('const arenaState = arenaRef.current;', end);
  assert.ok(start > 0 && end > start);
  const { camera, home, seat, target } = setup();
  const layer = new Group(),
    token = new Group(),
    head = new Group();
  layer.add(token);
  token.position.set(-0.45, 0.12, 0.35);
  head.position.set(0, 0.52, 0.98);
  const ref = (current) => ({ current });
  const flags = { active: false, yaw: 0, pitch: 0 };
  const overheadRef = ref(false);
  const cameraTurnStateRef = ref({ followObject: token, currentTarget: home });
  const step = vm.runInNewContext('()=>{' + src.slice(start, end) + '}', {
    camera,
    controls: { target },
    arenaRef: ref({ tableInfo: { surfaceY: 0.074 } }),
    seatedHumanActorsRef: ref([{ playerIndex: 0, rig: { head } }]),
    cameraTurnStateRef,
    cameraLookStateRef: ref(flags),
    cameraSeatLockPositionRef: ref(null),
    dynamicFirearmCameraRef: ref(false),
    firearmCinematicCameraPoseRef: ref(null),
    overheadRef,
    motionPreference: { matches: false },
    framing: seat,
    delta: 1 / 60,
    resolveSeatedPlayerEyePosition,
    boardLookTarget: home,
    seatEye: new Vector3(),
    actionPoint: new Vector3(),
    state: { animation: { token } },
    captureFxRef: ref(null),
    recenterDiceBoardYaw,
    applyLudoCinematicPose
  });
  step();
  assert.ok(target.x < 0);
  checkVisible(camera, 'token focus');
  token.position.x = 0.45;
  for (let i = 0; i < 32; i++) step();
  assert.ok(target.x > 0);
  layer.remove(token);
  flags.yaw = 0.3;
  flags.pitch = 0.12;
  for (let i = 0; i < 180; i++) step();
  assert.ok(Math.abs(target.x) < 1e-5);
  assert.equal(flags.pitch, 0);
  assert.equal(flags.yaw, 0);
  overheadRef.current = true;
  const top = new Vector3(0, 2, 0.001);
  camera.position.copy(top);
  step();
  assert.ok(camera.position.equals(top));
});
