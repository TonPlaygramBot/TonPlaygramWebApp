import assert from 'node:assert/strict';
import test from 'node:test';
import { getEventListeners } from 'node:events';
import { OrbitControls } from '../webapp/node_modules/three/examples/jsm/controls/OrbitControls.js';
import * as THREE from '../webapp/node_modules/three/build/three.module.js';
import { bindDiceBoardGestures, recenterDiceBoardYaw, zoomDiceBoard } from '../webapp/src/utils/diceBoardGestures.mjs';

function setup(overhead = false, seatedZoom = false) {
  const win = new EventTarget();
  const doc = Object.assign(new EventTarget(), { defaultView: win });
  const captures = new Set();
  const canvas = Object.assign(new EventTarget(), {
    ownerDocument: doc, style: {}, getRootNode: () => doc,
    setPointerCapture(id) { captures.add(id); },
    hasPointerCapture(id) { return captures.has(id); },
    releasePointerCapture(id) { captures.delete(id); },
    getBoundingClientRect: () => ({ left: 0, top: 0, right: 360, bottom: 800 })
  });
  const state = { overhead, context: 0, zoom: 1, actions: [] };
  const gestures = bindDiceBoardGestures(canvas, {
    overhead: () => state.overhead,
    seatedZoom,
    tapContext: () => state.context,
    look: (dx, dy) => state.actions.push(['look', dx, dy]),
    endLook: () => state.actions.push(['end']),
    tap: event => state.actions.push(['tap', event.clientX]),
    zoom: scale => { state.zoom *= scale; }
  });
  const send = (type, x = 100, pointerId = 1, options = {}) => {
    const { timeStamp, ...props } = options;
    const e = Object.assign(new Event(type, { cancelable: true }), {
      clientX: x, clientY: 70, pointerId, pointerType: 'touch',
      isPrimary: pointerId === 1, button: 0, ...props
    });
    if (timeStamp != null) Object.defineProperty(e, "timeStamp", { value: timeStamp });
    const target = type === 'visibilitychange' ? doc :
      ['pointerup', 'pointercancel', 'blur', 'pagehide', 'resize'].includes(type) ? win : canvas;
    target.dispatchEvent(e);
    return e;
  };
  return { state, doc, canvas, captures, send, ...gestures };
}

for (const overhead of [true, false]) {
  test(`a die or token is selected only on a short in-bounds release (overhead=${overhead})`, () => {
    const { send, state, dispose } = setup(overhead);
    send('pointerdown');
    send('pointermove', 104);
    assert.deepEqual(state.actions, []);
    send('pointerup', 106);
    send('pointerup', 106);
    send('click', 106);
    send('pointerdown', 358);
    send('pointerup', 361);
    send('pointerdown', 100, 1, { timeStamp: 0 });
    send('pointerup', 100, 1, { timeStamp: 490 });
    send('pointerdown', 110);
    state.context = 1;
    send('pointerup', 110);
    send('pointerdown');
    state.overhead = !overhead;
    send('pointerup');
    assert.deepEqual(state.actions, [['tap', 106]]);
    dispose();
  });

  test(`a drag back to the starting pixel cannot trigger a roll (overhead=${overhead})`, () => {
    const { send, state, dispose } = setup(overhead);
    send('pointerdown');
    send('pointermove', 130);
    send('pointermove');
    send('pointerup');
    assert.deepEqual(state.actions, overhead ? [] : [['look', 30, 0], ['look', -30, 0], ['end']]);
    dispose();
  });
}

for (const first of [1, 2]) {
  test(`pinch retains both captures and never rolls after finger ${first} lifts`, () => {
    const { send, state, captures, dispose } = setup(true);
    send('pointerdown');
    send('pointerdown', 150, 2);
    assert.deepEqual([...captures], [1, 2]);
    send('pointermove', 200, 2);
    assert.equal(state.zoom, 0.5);
    send('pointerup', 150, first);
    send('pointermove', 100, 3 - first);
    send('pointerup', 100, 3 - first);
    assert.equal(captures.size, 0);
    assert.deepEqual(state.actions, []);
    send('pointerdown');
    send('pointerup');
    assert.deepEqual(state.actions, [['tap', 100]]);
    dispose();
  });
}

for (const reason of ['lostpointercapture', 'pointercancel', 'visibilitychange', 'blur',
  'pagehide', 'webglcontextlost', 'reset', 'dispose']) {
  test(`look is released once on ${reason} and the next touch is independent`, () => {
    const { send, captures, state, doc, dispose, cancel } = setup();
    send('pointerdown');
    send('pointermove', 124);
    doc.hidden = true;
    if (reason === 'reset') cancel();
    else if (reason === 'dispose') dispose();
    else send(reason);
    assert.equal(captures.size, 0);
    send('pointerup');
    assert.deepEqual(state.actions, [['look', 24, 0], ['end']]);
    send('pointerdown');
    send('pointerup');
    assert.equal(state.actions.length, reason === 'dispose' ? 2 : 3);
    dispose();
  });
}

test('wheel zoom applies only overhead, even after a camera change without remounting', () => {
  const { send, state, dispose } = setup();
  assert.equal(send('wheel', 0, 1, { deltaY: -60 }).defaultPrevented, false);
  state.overhead = true;
  assert.equal(send('wheel', 0, 1, { deltaY: -60 }).defaultPrevented, true);
  assert.ok(state.zoom < 1);
  send('wheel', 0, 1, { deltaY: 60 });
  assert.ok(Math.abs(state.zoom - 1) < 1e-8);
  dispose();
});

test('zoom keeps the same tabletop target and heading, including clamped distances', () => {
  const camera = new THREE.PerspectiveCamera(78, 390/844, 0.01, 200);
  const target = new THREE.Vector3(1, 0.42, -3);
  const { canvas, dispose } = setup(true);
  const controls = new OrbitControls(camera, canvas);
  controls.enabled = false;
  controls.target.copy(target);
  controls.minDistance = 1;
  controls.maxDistance = 4;
  const direction = new THREE.Vector3(0, 1, 0.02).normalize();
  camera.position.copy(target).addScaledVector(direction, 2);
  for (const [scale, radius] of [[1.3, 2.6], [0.1, 1], [10, 4], [NaN, 4]]) {
    zoomDiceBoard(camera, controls, scale);
    assert.ok(camera.position.distanceTo(target.clone().addScaledVector(direction, radius)) < 1e-8);
    assert.ok(controls.target.equals(target));
  }
  controls.dispose();
  dispose();
});

test('yaw returns at the same rate at 30, 60, 90 and 120 FPS', () => {
  for (const fps of [30, 60, 90, 120]) {
    let yaw = 0.34;
    for (let frame = 0; frame < fps / 2; frame++) yaw = recenterDiceBoardYaw(yaw, 1 / fps);
    assert.ok(Math.abs(yaw - 0.34 * 0.945 ** 30) < 1e-8);
  }
});

test('lost capture during a pinch clears both contacts, including WebViews with no capture support', () => {
  const { state, send, canvas, captures, dispose } = setup(true);
  canvas.setPointerCapture = () => { throw new Error('WebView interrupted'); };
  send('pointerdown');
  send('pointerdown', 270, 2);
  send('lostpointercapture', 270, 2);
  send('pointerup');
  assert.equal(captures.size, 0);
  assert.deepEqual(state.actions, []);
  send('pointerdown');
  send('pointerup');
  assert.deepEqual(state.actions, [['tap', 100]]);
  dispose();
});

test('unmount removes every board, window and visibility listener', () => {
  const { doc, canvas, dispose } = setup();
  dispose();
  for (const [target, events] of [
    [doc, ['visibilitychange']],
    [doc.defaultView, ['pointerup', 'pointercancel', 'blur', 'pagehide', 'resize']],
    [canvas, ['pointerdown', 'pointermove', 'lostpointercapture', 'wheel', 'webglcontextlost']]
  ]) {
    for (const event of events) assert.equal(getEventListeners(target, event).length, 0, event);
  }
});

test('Ludo opts into seated zoom without leaving a pending tap or a captured finger', () => {
  const { state, send, captures, dispose } = setup(false, true);
  send('pointerdown', 70);
  send('pointermove', 102);
  send('pointerdown', 202, 2);
  send('pointermove', 302, 2);
  assert.equal(state.zoom, 0.5);
  send('pointercancel', 302, 2);
  send('pointerup', 102);
  assert.deepEqual(state.actions, [['look', 32, 0], ['end']]);
  assert.equal(captures.size, 0);
  const event = send('wheel', 0, 1, { deltaY: 50 });
  assert.ok(event.defaultPrevented && state.zoom > 0.5);
  dispose();
});

for (const overhead of [true, false]) {
  test(`viewport rotation cancels a pending tap before the die can be activated (overhead=${overhead})`, () => {
    const {canvas, send, state, captures, dispose} = setup(overhead);
    send('pointerdown');
    canvas.getBoundingClientRect = () => ({left: 0, top: 0, right: 800, bottom: 360});
    send('pointerup');
    assert.deepEqual(state.actions, []);
    assert.equal(captures.size, 0);
    send('pointerdown');
    send('pointerup');
    assert.deepEqual(state.actions, [['tap', 100]]);
    dispose();
  });
  test(`resize cancels active look/pinch cleanly (overhead=${overhead})`, () => {
    const {send, state, captures, dispose} = setup(overhead, true);
    send('pointerdown');
    send('pointermove', 130);
    send('pointerdown', 180, 2);
    send('resize');
    assert.equal(captures.size, 0);
    send('pointermove', 220, 2);
    send('pointerup', 220, 2);
    send('pointerup', 130);
    assert.equal(state.zoom, 1);
    assert.equal(state.actions.some(action => action[0] === 'tap'), false);
    dispose();
  });
}
