import vm from 'node:vm';
import { recenterDiceBoardYaw } from '../webapp/src/utils/diceBoardGestures.mjs';
import { resolveSeatedPlayerEyePosition, SEATED_PLAYER_VIEW } from '../webapp/src/utils/seatedPlayerView.ts';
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
  test('rear shoulder entry stays clear of the look-at axis at ' + fps + ' Hz', () => {
    const { camera, target, seat, draw } = setup();
    draw();
    const pose = resolveLudoFirearmCameraPose({
      muzzle: new Vector3(-0.1, 0.25, -0.57),
      target: new Vector3(0, 0.12, 0.2),
      pickupLeadMs: 450,
      preFireLeadMs: 1000
    });
    for (let i = 0; i < fps; i++) {
      const previous = camera.quaternion.clone();
      assert.ok(seat.shot(true, false, false));
      applyLudoCinematicPose(camera.position, target, pose, 1 / fps);
      camera.lookAt(target);
      assert.ok(previous.angleTo(camera.quaternion) < 11 / fps, 'camera spun during entry');
      assert.ok(Math.hypot(camera.position.x - target.x, camera.position.z - target.z) > 0.75);
    }
    assert.ok(camera.position.distanceTo(pose.position) < 0.01, 'late to the shoulder');
    assert.ok(target.distanceTo(pose.target) < 0.001);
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
    morningEye: new Vector3(),
    morningLook: new Vector3(),
    SEATED_PLAYER_VIEW,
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

// World-space samples from configureDiceAnchors + applyRailLayout with the
// standard table in 78c4a5a7. The rail layout extends beyond the board mesh.
function bindTable(seat, scale = 0.8670816, players = 4) {
  const board = new Group(),
    dice = new Group();
  board.position.y = 0.074 - 0.0025;
  board.rotation.y = Math.PI / 2;
  board.scale.setScalar(scale);
  board.add(dice);
  const stops = [],
    pads = [];
  for (let i = 0; i < players; i++) {
    const angle = (i * Math.PI) / 2,
      x = Math.sin(angle),
      z = Math.cos(angle);
    const distance = i % 2 ? 0.62780638 : 0.60027699;
    stops.push(
      board.worldToLocal(new Vector3(x * distance, board.position.y + die * scale, z * distance))
    );
    const row = [];
    for (const offset of [-0.058268, 0.058268])
      for (const r of [0.014, 0.102]) {
        row.push(
          board.worldToLocal(
            new Vector3(
              x * (distance - r) + z * offset,
              board.position.y,
              z * (distance - r) - x * offset
            )
          )
        );
      }
    pads.push(row);
  }
  seat.setRails(dice, stops, pads);
  return { board, dice, stops, pads };
}

for (const [w, h] of [
  [360, 800],
  [390, 844],
  [844, 390],
  [1024, 768]
]) {
  test('full pinch preserves playable rails and the rolling die at ' + w + '×' + h, () => {
    const { camera, target, seat, draw } = setup(w, h);
    const { board, dice, stops, pads } = bindTable(seat);
    seat.transition(0);
    draw();
    const neutralDistance = camera.position.distanceTo(target);
    seat.zoom(0.01);
    for (const stop of stops) {
      dice.position.copy(stop);
      const action = board.localToWorld(stop.clone());
      draw(action);
      for (const x of [-1, 1]) for (const y of [-1, 1]) for (const z of [-1, 1]) {
        const local = stops[0].clone().addScaledVector(new Vector3(x, y, z), die / 2);
        const p = board.localToWorld(local).project(camera);
        assert.ok(p.y > -0.52, 'local roll behind avatar: ' + p.toArray());
      }
      for (const point of pads.flat()) {
        const base = board.localToWorld(point.clone());
        for (const y of [0.026, 0.108])
          for (const x of [-0.024, 0.024]) {
            const p = base
              .clone()
              .add(new Vector3(x, y, 0))
              .project(camera);
            assert.ok(
              Math.abs(p.x) < 0.99 && Math.abs(p.y) < 0.93 && Math.abs(p.z) < 1,
              'rail clipped: ' + p.toArray()
            );
          }
      }
      for (const x of [-1, 1])
        for (const y of [-1, 1])
          for (const z of [-1, 1]) {
            const p = dice.localToWorld(new Vector3(x, y, z).multiplyScalar(die / 2)).project(camera);
            assert.ok(
              Math.abs(p.x) < 0.941 && Math.abs(p.y) < 0.781 && Math.abs(p.z) < 1,
              'die clipped: ' + p.toArray()
            );
          }
    }
    draw();
    const close = camera.position.distanceTo(target);
    assert.ok(close < neutralDistance, 'pinch still moves closer');
    seat.zoom(1.025);
    draw();
    assert.ok(camera.position.distanceTo(target) > close, 'reverse pinch has no dead band');
    seat.center();
    draw();
    checkVisible(camera, 'released');
  });
}

test('the seated camera can see the bottom of the die above the local hat at both zoom limits', () => {
  for (const [w, h] of [[320, 900], [390, 844], [844, 390], [768, 768]]) {
    for (const zoom of [0.68, 1, 1.34]) {
      const { camera, seat, draw } = setup(w, h);
      const { dice, stops } = bindTable(seat);
      dice.position.copy(stops[0]);
      seat.zoom(zoom);
      draw();
      // Approximate the front edge of the brim on the bundled bottom player.
      const brim = new Vector3(0, 0.54, 0.9).project(camera);
      const edge = dice.localToWorld(new Vector3(0, -die / 2, die / 2)).project(camera);
      assert.ok(edge.y > brim.y + 0.01, `blocked at ${w}×${h}, zoom ${zoom}`);
    }
  }
});

test('replacing a table discards previous rail positions and the old rolling die', () => {
  const { camera, seat, target, draw } = setup();
  const old = bindTable(seat);
  old.dice.position.copy(old.stops[0]);
  old.stops[1].z = 5;
  seat.setRails(old.dice, old.stops, old.pads);
  draw();
  const wide = camera.position.distanceTo(target);
  const next = bindTable(seat, 0.9, 2);
  next.dice.position.copy(next.stops[1]);
  seat.zoom(0.68);
  draw();
  const replaced = camera.position.clone();
  assert.ok(wide > 2 * replaced.distanceTo(target));
  old.dice.position.set(100, 0, 100);
  draw();
  assert.ok(replaced.distanceTo(camera.position) < 1e-9);
});

for (const fps of [30, 60, 120])
  test('pinching out of a reverse shot arcs around the board at ' + fps + ' Hz', () => {
    const { camera, target, seat, draw } = setup();
    draw();
    assert.ok(seat.shot(true, false, false));
    target.set(0, 0.13, -0.2);
    camera.position.copy(target).add(new Vector3(0, 0.14, -0.27));
    camera.lookAt(target);
    seat.zoom(0.95);
    const start = camera.position.clone();
    for (let i = 0; i < fps * 0.52; i++) {
      assert.equal(seat.shot(true, false, false), false);
      const q = camera.quaternion.clone();
      draw(null, 1 / fps);
      if (i === 0) assert.ok(camera.position.distanceTo(start) < 0.1, 'pinch teleported');
      assert.ok(q.angleTo(camera.quaternion) < 0.42, 'reverse view flipped');
      assert.ok(
        Math.hypot(camera.position.x - target.x, camera.position.z - target.z) > 0.24,
        'crossed vertical axis'
      );
    }
    assert.ok(camera.position.z > target.z);
    assert.equal(camera.near, 0.1);
  });

test('reduced motion holds a steady board when the seated rig gestures', () => {
  const { camera, seat, draw, eye } = setup();
  draw(null, 1 / 60, true);
  const resting = camera.position.clone();
  eye.y = 2;
  draw(new Vector3(0.65, 0.3, 0.15), 1 / 60, true);
  assert.ok(camera.position.distanceTo(resting) < 1e-9);
  assert.equal(seat.shot(true, false, true), false);
  assert.equal(
    seat.shot(true, false, false),
    false,
    'releasing a drag must not replay the same close-up'
  );
  seat.shot(false, false, false);
  assert.equal(seat.shot(true, false, false), true);
});

test('normal Ludo uses the lower player seat without moving the roll target on rotation', () => {
  const { camera, draw, seat, target } = setup();
  const { dice, stops } = bindTable(seat);
  dice.position.copy(stops[0]);
  seat.transition(0);
  draw(null, 1 / 60, true);
  const portrait = camera.position.clone();
  // The pre-overhead-refit Ludo seat pose for this actual table/rail fixture.
  assert.ok(portrait.distanceTo(new Vector3(0, 1.5942299441734256, 1.3388230292351073)) < 1e-9);
  camera.aspect = 844 / 390;
  camera.updateProjectionMatrix();
  draw(null, 1 / 60, true);
  const tilt = Math.atan2(camera.position.y - target.y, camera.position.z - target.z);
  assert.ok(Math.abs(tilt - 0.67) < 1e-9, 'wide default is player perspective, not the raised zoom-out view');
  const die = dice.getWorldPosition(new Vector3());
  const pick = die.clone().project(camera);
  assert.ok(pick.y > -0.52 && Math.abs(pick.x) < 0.97);
  const ray = new Raycaster();
  ray.setFromCamera(new Vector2(pick.x, pick.y), camera);
  assert.ok(ray.ray.intersectPlane(new Plane(new Vector3(0, 1, 0), -die.y), new Vector3()).distanceTo(die) < 1e-8);
  camera.aspect = 390 / 844;
  camera.updateProjectionMatrix();
  draw(null, 1 / 60, true);
  assert.ok(camera.position.distanceTo(portrait) < 1e-9, 'restored identical portrait framing');
});

test('actual eye mode keeps dice touchable and restores lens for board view', () => {
  for (const [w, h] of [[360, 800], [390, 844], [430, 932], [667, 375], [844, 390]]) {
    const { camera, seat, home } = setup(w,h);
    const { dice, stops } = bindTable(seat);
    const eye = new Vector3(0, 0.50, 0.90);
    dice.position.copy(stops[0]);
    const draw = () => seat.update(eye, home, null, 0.074, neutral, 1/60, true, true);
    draw();
    assert.ok(seat.isPlayerEye());
    assert.ok(camera.position.y < 1.15, 'behind-head portrait fitting must not replace the player viewpoint');
    const point = dice.getWorldPosition(new Vector3());
    const p = point.clone().project(camera);
    assert.ok(Math.abs(p.x) < 0.9 && p.y > -0.52 && p.y < 0.9 && p.z < 1);
    const ray = new Raycaster();
    ray.setFromCamera(new Vector2(p.x,p.y), camera);
    assert.ok(ray.ray.intersectPlane(new Plane(new Vector3(0,1,0), -point.y),new Vector3()).distanceTo(point) < 1e-8);
    seat.interrupt();
    assert.equal(camera.fov, 78);
    assert.equal(seat.isPlayerEye(), false);
    assert.ok(Number.isFinite(seat.overheadFit(2 * Math.PI/180).minimum));
    draw();
    assert.ok(seat.isPlayerEye());
  }
});

test('only the local Ludo head is hidden during the rendered player view', () => {
  const source = readFileSync(new URL('../webapp/src/pages/Games/LudoBattleRoyal.jsx', import.meta.url), 'utf8');
  assert.match(source, /const selfActor = seatedHumanActorsRef.current\?\.find\(\(entry\) => entry.playerIndex === 0\)/);
  assert.match(source, /const localHead = !overheadRef.current && !cinematic && framing.isPlayerEye\(\)/);
  assert.match(source, /renderer\.render\(scene, camera\);\s*\} finally \{\s*if \(localHead\) localHead\.scale\.copy\(renderHeadScale\)/);
});

test('slightly closer player view retains the reference sightline and legal die ray', () => {
  const oldReach = [
    [320, 900, 1.588637600679928, 0.5421034148671868],
    [360, 800, 1.372252864150476, 0.4962388681305867],
    [390, 844, 1.3509472900921917, 0.4909240237012476],
    [430, 932, 1.3521714133622984, 0.49123395118989566],
    [667, 375, 1.3457567485427033, 0.25302566702484747],
    [844, 390, 1.3457567485427033, 0.20796071647132258]
  ];
  for (const [w, h, reach, oldEdge] of oldReach) {
    const { camera, target, home, seat } = setup(w, h);
    const { dice, stops } = bindTable(seat);
    const eye = new Vector3(0, 0.50, 0.90);
    dice.position.copy(stops[0]);
    seat.update(eye, home, null, 0.074, neutral, 1 / 60, true, true);
    const delta = camera.position.clone().sub(target);
    const fraction = delta.length() / reach;
    assert.ok(fraction >= 0.895 - 1e-10 && fraction < (w < h ? 0.925 : 0.97), String(w));
    assert.ok(Math.abs(Math.atan2(delta.y, delta.z) -
      Math.atan2(eye.y - 0.074, eye.z - home.z)) < 1e-9, 'same seat angle');
    assert.ok(new Vector3(radius, 0.074, 0).project(camera).x > oldEdge * 1.04);
    const point = dice.getWorldPosition(new Vector3());
    const projected = point.clone().project(camera);
    assert.ok(projected.y > -0.52 && Math.abs(projected.x) < 0.94);
    const ray = new Raycaster();
    ray.setFromCamera(new Vector2(projected.x, projected.y), camera);
    assert.ok(ray.ray.intersectPlane(new Plane(new Vector3(0, 1, 0), -point.y), new Vector3())
      .distanceTo(point) < 1e-8);
    seat.interrupt();
    assert.equal(camera.fov, 78);
  }
});

test('the closer local chair carries the camera toward the table without moving the die', () => {
  for (const [w,h] of [[390,844],[667,375],[844,390]]) {
    const renderAt = (inset) => {
      const { camera, home, seat } = setup(w,h);
      const { dice, stops } = bindTable(seat);
      dice.position.copy(stops[0]);
      const eye = new Vector3(0, .50, .90 - inset);
      seat.update(eye, home, null, .074, neutral, 1/60, true, true, inset);
      const diePoint = dice.getWorldPosition(new Vector3());
      return { camera, diePoint };
    };
    const before = renderAt(0);
    const firstCloser = renderAt(.04);
    const after = renderAt(.07);
    assert.ok(after.camera.position.z <= before.camera.position.z + 1e-9);
    if (w < h) assert.ok(after.camera.position.z < firstCloser.camera.position.z - .01);
    const a = before.camera.getWorldDirection(new Vector3());
    const b = after.camera.getWorldDirection(new Vector3());
    assert.ok(a.distanceTo(b) < 1e-9, 'same sightline at the new chair position');
    assert.ok(before.diePoint.distanceTo(after.diePoint) < 1e-12);
    assert.ok(after.diePoint.clone().project(after.camera).y > -.52);
  }
});

test('the Snake-style view uses the raised seat and original 78° lens', () => {
  for (const [w,h] of [[390,844],[844,390]]) {
    const { camera, target, home, seat } = setup(w,h);
    const {dice,stops} = bindTable(seat);
    dice.position.copy(stops[0]);
    const eye = new Vector3(0,.50,.96);
    seat.update(eye, home, null, .074, neutral, 1/60, true, true);
    assert.equal(seat.morning(eye,home,neutral), true);
    assert.equal(seat.isPlayerEye(), true);
    assert.equal(camera.fov, 78);
    assert.ok(camera.position.distanceTo(eye.clone().add(new Vector3(0, .18, 0))) < 1e-12);
    assert.ok(target.distanceTo(home) < 1e-12);
    assert.ok(dice.getWorldPosition(new Vector3()).project(camera).y > -.72);
    seat.zoom(.86);
    assert.equal(seat.morning(eye,home,neutral), false);
    seat.center();
    assert.equal(seat.morning(eye,home,neutral), true);
  }
});

test('the morning view leaves an off-screen die to current fit safeguards', () => {
  const { camera, home, seat } = setup(320,900);
  const { dice, stops } = bindTable(seat);
  dice.position.copy(stops[0]).add(new Vector3(0,0,2));
  const eye = new Vector3(0,.30,.80);
  assert.equal(seat.morning(eye,home,neutral), false);
  seat.update(eye,home,null,.074,neutral,1/60,true,true);
  assert.ok(camera.position.toArray().every(Number.isFinite));
});
