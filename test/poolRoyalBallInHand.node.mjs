import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';
import * as THREE from '../webapp/node_modules/three/build/three.module.js';
import { trackCuePointer } from '../webapp/src/pages/Games/royalCuePointer.js';
import { findClearPoolBallPosition } from '../webapp/src/pages/Games/poolRoyaleBallSeparation.js';
import { projectPointerToSnookerTable as projectPointerToBallPlane } from '../webapp/src/games/snooker/ballInHand.ts';

// Run the handlers registered by the live Pool renderer with real Three.js cameras.
const src = readFileSync(new URL('../webapp/src/pages/Games/PoolRoyale.jsx', import.meta.url), 'utf8');
function section(start, end) {
  const i = src.indexOf(start), j = src.indexOf(end, i);
  assert.ok(i >= 0 && j > i);
  return src.slice(i, j);
}
const setup = [
  section('project = (event) => projectPointerToBallPlane(', 'const updateTopViewAimFromPointer'),
  section('const allowFullTableInHand = () => {', 'const findAiInHandPlacement'),
  section('const canPlaceCue = () => {', 'if (hudRef.current?.inHand) {')
].join('\n');
const cleanup = section("dom.removeEventListener('pointerdown', handleInHandDown);", 'applyBaseRef.current =');
const ref = current => ({ current });

function rig({ overhead = false, capture = true, width = 390, height = 844, baulk = false } = {}) {
  const rect = { left: 10, top: 20, width, height };
  const view = new EventTarget();
  const doc = Object.assign(new EventTarget(), { defaultView: view });
  const surface = () => Object.assign(new EventTarget(), {
    ownerDocument: doc,
    getBoundingClientRect: () => rect,
    setPointerCapture(id) {
      if (!capture) throw new Error('capture unavailable');
      this.captured = id;
    },
    releasePointerCapture() { this.captured = null; }
  });
  const dom = surface(), icon = surface();
  const table = new THREE.Group();
  table.position.set(3, 24, -2);
  table.rotation.y = .12;
  table.scale.setScalar(.7);
  const liftedRoot = new THREE.Group();
  liftedRoot.position.y = 3;
  table.add(liftedRoot);
  const camera = new THREE.PerspectiveCamera(60, width / height, .1, 1000);
  camera.position.set(3, 200, overhead ? -2 : -90);
  if (overhead) camera.up.set(0, 0, 1);
  camera.lookAt(table.position);
  camera.updateMatrixWorld(true);
  const cue = { id: 'cue', active: true, mesh: new THREE.Object3D(),
    pos: new THREE.Vector2(0, -60), vel: new THREE.Vector2() };
  cue.mesh.position.set(0, 1, -60);
  liftedRoot.add(cue.mesh);
  const c = vm.createContext({
    THREE, dom, cue, table, balls: [cue], camera: new THREE.PerspectiveCamera(),
    activeRenderCameraRef: ref(camera), getDisplayedInputCamera: () => c.activeRenderCameraRef.current,
    projectPointerToBallPlane, findClearPoolBallPosition, trackCuePointer,
    PLAY_W: 100, PLAY_H: 200, BALL_R: 1, BALL_CENTER_Y: 1, CUE_Y: .82, baulkZ: -50,
    frameRef: ref({ meta: { variant: 'american', state: { mustPlayFromBaulk: baulk } } }),
    hudRef: ref({ inHand: true, turn: 0, over: false }), cueStrokeStateRef: ref(null),
    inHandPlacementModeRef: ref(true), cueBallPlacedFromHandRef: ref(false),
    replayPlaybackRef: ref(null), autoAimRequestRef: ref(false), pendingInHandResetRef: ref(false),
    cueStickAnchorRef: ref(new THREE.Vector3()), inHandDragRef: ref({ active: false }),
    inHandPlacementApiRef: ref(null), isTraining: false, shooting: false, CUSHION_SEGMENTS: [],
    allStopped: balls => balls.every(b => b.vel.lengthSq() === 0),
    setInHandPlacementMode(value) { c.inHandPlacementModeRef.current = value; }
  });
  vm.runInContext(setup, c);
  icon.addEventListener('pointerdown', e => c.inHandPlacementApiRef.current?.(e));
  function send(target, type, x, y, extra = {}) {
    const v = liftedRoot.localToWorld(new THREE.Vector3(x, 1, y)).project(camera);
    target.dispatchEvent(Object.assign(new Event(type, { cancelable: true }), {
      pointerId: 7, button: 0, pointerType: 'touch',
      clientX: rect.left + (v.x + 1) * width / 2 + (target === icon ? 28 : 0),
      clientY: rect.top + (1 - v.y) * height / 2 - (target === icon ? 22 : 0), ...extra
    }));
  }
  const at = (x, y) => assert.ok(cue.pos.distanceTo(new THREE.Vector2(x, y)) < 1e-7,
    `expected (${x}, ${y}), got (${cue.pos.x}, ${cue.pos.y})`);
  return { c, cue, at, dom, icon, send, view, doc, cleanup: () => vm.runInContext(cleanup, c) };
}

test('Pool tap and drag place on the rendered ball plane in overhead and angled portrait views', () => {
  for (const [width, height] of [[360, 800], [390, 844], [430, 932]]) for (const overhead of [true, false]) {
    const { c, at, dom, send } = rig({ width, height, overhead });
    send(dom, 'pointerdown', -20, 30);
    at(-20, 30);
    send(dom, 'pointermove', 20, 10);
    at(20, 10);
    send(dom, 'pointerup', 20, 10, { pointerId: 8 });
    assert.equal(dom.captured, 7);
    send(dom, 'pointerup', 24, 15);
    at(24, 15);
    assert.equal(c.autoAimRequestRef.current, true);
    assert.equal(c.cueBallPlacedFromHandRef.current, true);
    assert.equal(c.inHandPlacementModeRef.current, false);
    send(dom, 'pointerdown', -10, -45);
    at(24, 15); // normal camera drag no longer moves the placed ball
  }
});

test('Pool icon grab has no initial jump and maintains the screen offset until release', () => {
  const { icon, at, send } = rig();
  send(icon, 'pointerdown', 0, -60);
  at(0, -60);
  send(icon, 'pointermove', -10, 20);
  at(-10, 20);
  send(icon, 'pointerup', 14, 30);
  at(14, 30);
});

test('Pool cancellation restores the initial spot and lost capture always lets a new contact start', () => {
  for (const cause of ['pointercancel', 'lostpointercapture', 'outside', 'blur', 'pagehide', 'hidden']) {
    const { dom, c, at, send, view, doc } = rig();
    send(dom, 'pointerdown', 0, 30);
    if (cause === 'outside') send(dom, 'pointerup', 0, 20, { clientX: -1 });
    else if (cause === 'hidden') { doc.hidden = true; doc.dispatchEvent(new Event('visibilitychange')); doc.hidden = false; }
    else if (cause === 'blur' || cause === 'pagehide') view.dispatchEvent(new Event(cause));
    else send(dom, cause, 0, 0);
    at(0, -60);
    assert.equal(c.cueBallPlacedFromHandRef.current, false);
    assert.equal(c.inHandDragRef.current.active, false);
    send(dom, 'pointerdown', 4, 12);
    send(dom, 'pointerup', 4, 12);
    at(4, 12);
  }
});

test('Pool ignores opponent and replay input, observes baulk and avoids object balls', () => {
  const { dom, c, at, cue, send } = rig({ baulk: true });
  c.hudRef.current.turn = 1;
  send(dom, 'pointerdown', 20, 10);
  c.hudRef.current.turn = 0;
  c.replayPlaybackRef.current = {};
  send(dom, 'pointerdown', 20, 10);
  at(0, -60);
  c.replayPlaybackRef.current = null;
  const other = { id: '1', active: true, pos: new THREE.Vector2(20, -50), vel: new THREE.Vector2() };
  c.balls.push(other);
  send(dom, 'pointerdown', 20, 10);
  send(dom, 'pointerup', 20, 10);
  assert.equal(c.cueBallPlacedFromHandRef.current, true);
  assert.ok(cue.pos.y <= -50 && cue.pos.distanceTo(other.pos) >= 2);
});

test('Pool fallback tracks one pointer on the window and unmount removes its listeners', () => {
  const { view, dom, send, cleanup, at } = rig({ capture: false });
  send(dom, 'pointerdown', 12, 12);
  send(view, 'pointermove', 16, 24);
  at(16, 24);
  cleanup();
  send(view, 'pointerup', 18, 30);
  send(dom, 'pointerdown', -15, -10);
  at(16, 24);
});
