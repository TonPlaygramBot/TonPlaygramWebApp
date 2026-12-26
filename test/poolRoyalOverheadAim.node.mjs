import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';
import * as THREE from '../webapp/node_modules/three/build/three.module.js';
import { trackCuePointer } from '../webapp/src/pages/Games/royalCuePointer.js';
import { projectPointerToSnookerTable as projectPointerToBallPlane } from '../webapp/src/games/snooker/ballInHand.ts';

// Execute the actual table listeners, projection and view handoff. The host is
// offset from the page and the balls sit in a lifted, scaled, rotated group.
const source = readFileSync(new URL('../webapp/src/pages/Games/PoolRoyale.jsx', import.meta.url), 'utf8');
function block(start, end) {
  const a = source.indexOf(start), b = source.indexOf(end, a);
  assert.ok(a >= 0 && b > a);
  return source.slice(a, b);
}
const install = [
  block('const aiSpectatorCamera = camera.clone()', 'const ensureOrbitFocus ='),
  block('const exitTopView = (immediate', 'topViewControlsRef.current = {'),
  block('const drag = { on: false', 'const attemptChalkPress ='),
  block('const attemptCueLiftPress =', 'const keyRot ='),
  block('project = (event) => projectPointerToBallPlane(', 'const pickOrbitFocus ='),
  'globalThis.exit = () => exitTopView(true);'
].join('\n');
const ref = current => ({ current });
function rig({ width = 390, height = 844, view = 'top', capture = true, legacy = false } = {}) {
  const rect = { width, height, left: 17, top: 33 };
  const window = Object.assign(new EventTarget(), {
    PointerEvent: legacy ? undefined : Event, innerWidth: width, innerHeight: height
  });
  const doc = Object.assign(new EventTarget(), { defaultView: window });
  const dom = Object.assign(new EventTarget(), {
    ownerDocument: doc,
    getBoundingClientRect: () => rect,
    setPointerCapture(id) {
      if (!capture) throw new Error('no pointer capture');
      this.captured = id;
    },
    releasePointerCapture() { this.captured = null; }
  });
  const table = new THREE.Group();
  table.position.set(2, 20, -3);
  table.rotation.y = .11;
  table.scale.setScalar(.68);
  const root = new THREE.Group();
  root.position.y = 3;
  table.add(root);
  const camera = new THREE.PerspectiveCamera(58, width / height, .1, 1000);
  camera.position.set(2, 186, view === 'top' ? -3 : view === 'front' ? 138 : -138);
  if (view === 'top') camera.up.set(0, 0, 1);
  camera.lookAt(table.position);
  camera.updateMatrixWorld(true);
  const cue = { active: true, pos: new THREE.Vector2(-4, -12), mesh: new THREE.Object3D() };
  root.add(cue.mesh);
  const aim = new THREE.Vector2(0, 1);
  const state = vm.createContext({
    THREE, window, document: doc, dom, performance, table, cue, cueRef: ref(cue),
    activeRenderCameraRef: ref(camera), camera: new THREE.PerspectiveCamera(),
    trackCuePointer, projectPointerToBallPlane, BALL_CENTER_Y: 1, BALL_R: 1,
    replayPlaybackRef: ref(null), cueGalleryStateRef: ref(null), cueLiftRef: ref({}),
    topViewRef: ref(true), topViewLockedRef: ref(true), lookModeRef: ref(false),
    overheadBroadcastVariantRef: ref(view === 'top' ? 'top' : 'rail'),
    railOverheadSideRef: ref(view === 'front' ? 'front' : 'back'),
    inHandPlacementModeRef: ref(false), inHandDragRef: ref({ active: false }),
    cueStrokeStateRef: ref(null), hudRef: ref({ turn: 0 }), shooting: false,
    ENABLE_CUE_GALLERY: false, attemptChalkPress: () => false, chalkAssistEnabledRef: ref(false),
    autoAimRequestRef: ref(true), suggestionAimKeyRef: ref('pot'), aimDirRef: ref(aim),
    cameraUpdateRef: ref(() => {}), setIsTopDownView() {}, updateCamera() {}, fit() {},
    syncBlendToSpherical() {}, sph: { theta: Math.PI },
    STANDING_VIEW: { margin: 0 }, STANDING_VIEW_MARGIN_PORTRAIT: 0, STANDING_VIEW_MARGIN_LANDSCAPE: 0
  });
  vm.runInContext(install, state);
  const sample = (x, z, extra = {}) => {
    const projected = root.localToWorld(new THREE.Vector3(x, 1, z)).project(camera);
    return { clientX: rect.left + (1 + projected.x) * width / 2,
      clientY: rect.top + (1 - projected.y) * height / 2, ...extra };
  };
  const send = (type, x, z, extra = {}) => {
    const release = type === 'pointerup';
    const coords = sample(x, z, extra);
    if (legacy) {
      const name = { pointerdown: 'touchstart', pointermove: 'touchmove', pointerup: 'touchend' }[type];
      (release ? window : dom).dispatchEvent(Object.assign(new Event(name), {
        touches: release ? [] : [coords], changedTouches: [coords]
      }));
    } else {
      const target = capture || type === 'pointerdown' ? dom : window;
      target.dispatchEvent(Object.assign(new Event(type, { cancelable: true }), {
        pointerId: 5, pointerType: 'touch', button: 0, buttons: release ? 0 : 1, ...coords
      }));
    }
  };
  function check(x, z) {
    const expected = new THREE.Vector2(x, z).sub(cue.pos).normalize();
    assert.ok(aim.distanceTo(expected) < 1e-9, `wanted ${expected.toArray()}, got ${aim.toArray()}`);
    assert.equal(state.autoAimRequestRef.current, false);
    assert.equal(state.suggestionAimKeyRef.current, null);
  }
  return { state, window, doc, dom, send, aim, check };
}

test('one tap aligns the cue on the rendered line in portrait overhead and both rail views', () => {
  for (const [width, height] of [[360, 800], [390, 844], [430, 932]]) {
    for (const view of ['top', 'front', 'back']) {
      const { state, send, check } = rig({ width, height, view });
      for (const [x, z] of [[-32, 37], [34, 44], [30, -64], [-28, -58]]) {
        send('pointerdown', x, z);
        send('pointerup', x, z);
        check(x, z);
      }
      state.exit();
      const v = state.aimDirRef.current;
      assert.ok(Math.abs(Math.sin(state.sph.theta) + v.x) < 1e-9);
      assert.ok(Math.abs(Math.cos(state.sph.theta) + v.y) < 1e-9);
    }
  }
});

test('the actual release can differ from the last preview or arrive without a move', () => {
  for (const options of [{}, { capture: false }, { legacy: true }]) {
    const { send, check } = rig(options);
    send('pointerdown', -10, -14);
    send('pointermove', -9, 61);
    check(-9, 61);
    send('pointerup', 21, -8);
    check(21, -8);
    send('pointerdown', 3, 40);
    send('pointerup', 4, 60);
    check(4, 60);
  }
});

test('cue-line view targets the rendered ball across table transforms and clears during placement', async () => {
  const { royalAimView, ROYAL_CUE_BALL_SCREEN_Y } = await import('../webapp/src/pages/Games/shared/royalCameraControls.ts');
  const world = new THREE.Group(), table = new THREE.Group();
  world.position.set(-18, 22, 1);
  world.rotation.y = .42;
  world.scale.setScalar(1.8);
  table.position.set(1, 3, 7);
  world.add(table);
  const cue = { active: true, mesh: new THREE.Object3D() };
  cue.mesh.position.set(2, 6, -8);
  table.add(cue.mesh);
  const aim = new THREE.Vector2();
  for (const [x, y] of [[1, 0], [-.4, .6], [0, -1], [0, 0]]) {
    const pose = royalAimView(cue, aim.set(x, y), world, 36, 1);
    const camera = new THREE.PerspectiveCamera(pose.fov, 390 / 844, .01, 1000);
    camera.position.copy(world.localToWorld(pose.position));
    camera.lookAt(world.localToWorld(pose.target));
    camera.updateMatrixWorld();
    const screen = cue.mesh.getWorldPosition(new THREE.Vector3()).project(camera);
    assert.ok(Math.abs(screen.x) < 1e-8);
    assert.ok(Math.abs(screen.y - ROYAL_CUE_BALL_SCREEN_Y) < 1e-8);
  }
  cue.active = false;
  assert.equal(royalAimView(cue, aim, world, 36, 1), null);
  cue.active = true;
  cue.mesh.visible = false;
  assert.equal(royalAimView(cue, aim, world, 36, 1), null);
});

test('an interrupted tap cannot take aim on release and the next gesture still works', () => {
  for (const reason of ['pointercancel', 'blur', 'pagehide', 'second touch', 'turn', 'placement', 'camera']) {
    const { send, state, dom, aim, window, check } = rig();
    send('pointerdown', -15, 4);
    assert.equal(dom.captured, 5);
    if (reason === 'pointercancel') send(reason, 23, 9);
    if (reason === 'blur' || reason === 'pagehide') window.dispatchEvent(new Event(reason));
    if (reason === 'second touch') send('pointerdown', -20, -30, { pointerId: 6, isPrimary: false });
    if (reason === 'turn') state.hudRef.current.turn = 1;
    if (reason === 'placement') state.inHandDragRef.current.active = true;
    if (reason === 'camera') state.overheadBroadcastVariantRef.current = 'rail';
    send('pointerup', 23, 9);
    assert.deepEqual(aim.toArray(), [0, 1], reason);
    assert.equal(dom.captured, null, reason);
    state.hudRef.current.turn = 0;
    state.inHandDragRef.current.active = false;
    state.overheadBroadcastVariantRef.current = 'top';
    send('pointerdown', 28, -21);
    send('pointerup', 28, -21);
    check(28, -21);
  }
});
