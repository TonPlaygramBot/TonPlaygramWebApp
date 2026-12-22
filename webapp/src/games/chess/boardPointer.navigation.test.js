import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { bindBoardPointer } from '../../utils/boardPointer.mjs';

let canvas, callbacks, dispose;
beforeEach(() => {
  canvas = document.createElement('canvas');
  document.body.append(canvas);
  const captured = new Set();
  canvas.setPointerCapture = id => captured.add(id);
  canvas.hasPointerCapture = id => captured.has(id);
  canvas.releasePointerCapture = id => captured.delete(id);
  callbacks = { start: vi.fn(), move: vi.fn(), end: vi.fn(), tap: vi.fn() };
  dispose = bindBoardPointer(canvas, callbacks);
});

afterEach(() => {
  dispose();
  canvas.remove();
  vi.restoreAllMocks();
});

function send(type, x = 50, pointerId = 1, pointerType = 'touch', button = 0) {
  const e = new MouseEvent(type, { bubbles: true, clientX: x, clientY: 50, button });
  Object.assign(e, { pointerId, pointerType, isPrimary: pointerId === 1 });
  canvas.dispatchEvent(e);
  return e;
}

it('commits a mobile square exactly once despite emulated mouse and touch events', () => {
  send('pointerdown');
  expect(canvas.hasPointerCapture(1)).toBe(true);
  send('pointermove', 53);
  const up = send('pointerup', 54);
  send('touchend', 54);
  send('click', 54);
  expect(callbacks.tap).toHaveBeenCalledOnce();
  expect(callbacks.tap).toHaveBeenCalledWith(up);
  expect(callbacks.move).not.toHaveBeenCalled();
  expect(canvas.hasPointerCapture(1)).toBe(false);
});

it('keeps camera movement separate from taps even after a drag back to the start', () => {
  send('pointermove', 80);
  send('pointerdown');
  send('pointermove', 90);
  send('pointermove');
  send('pointerup');
  send('click');
  expect(callbacks.move).toHaveBeenCalledTimes(2);
  expect(callbacks.tap).not.toHaveBeenCalled();
  send('pointerdown');
  send('pointerup', 82);
  expect(callbacks.tap).not.toHaveBeenCalled();
});

it('ignores a secondary mouse button or unrelated release and leaves pinch capture to the orbit camera', () => {
  send('pointerdown', 50, 1, 'mouse', 2);
  expect(callbacks.start).not.toHaveBeenCalled();
  canvas.setPointerCapture(1);
  send('pointerdown');
  send('pointerup', 50, 2);
  expect(callbacks.end).not.toHaveBeenCalled();
  send('pointerdown', 90, 2);
  send('pointerup', 50, 1);
  send('pointerup', 90, 2);
  expect(callbacks.end).toHaveBeenCalledWith(null);
  expect(canvas.hasPointerCapture(1)).toBe(true);
  expect(callbacks.tap).not.toHaveBeenCalled();
});

it.each(['blur', 'resize', 'webglcontextlost', 'pointercancel', 'lostpointercapture', 'hidden', 'unmount'])(
  'cancels on %s and never activates a tile on a late release', reason => {
    send('pointerdown');
    if (reason === 'blur' || reason === 'resize') window.dispatchEvent(new Event(reason));
    else if (reason === 'hidden') {
      vi.spyOn(document, 'hidden', 'get').mockReturnValue(true);
      document.dispatchEvent(new Event('visibilitychange'));
    } else if (reason === 'unmount') dispose();
    else send(reason);
    send('pointerup');
    send('click');
    expect(callbacks.end).toHaveBeenCalledOnce();
    expect(callbacks.end).toHaveBeenCalledWith(null);
    expect(canvas.hasPointerCapture(1)).toBe(false);
    dispose();
    send('pointerdown');
    send('pointerup');
    expect(callbacks.start).toHaveBeenCalledOnce();
    expect(callbacks.tap).not.toHaveBeenCalled();
  }
);


it('rejects a press spanning an inset or canvas re-layout even before a resize event', () => {
  let bounds = { left: 0, top: 0, right: 390, bottom: 844 };
  vi.spyOn(canvas, 'getBoundingClientRect').mockImplementation(() => bounds);
  send('pointerdown');
  bounds = { ...bounds, left: 12, right: 402 };
  send('pointerup');
  expect(callbacks.tap).not.toHaveBeenCalled();
  expect(callbacks.end).toHaveBeenCalledWith(null);
  expect(canvas.hasPointerCapture(1)).toBe(false);
  send('pointerdown');
  send('pointerup');
  expect(callbacks.tap).toHaveBeenCalledOnce();
});

it('releases a camera drag before it can use deltas from a new viewport', () => {
  let bounds = { left: 0, top: 0, right: 390, bottom: 844 };
  vi.spyOn(canvas, 'getBoundingClientRect').mockImplementation(() => bounds);
  send('pointerdown');
  send('pointermove', 85);
  bounds = { left: 0, top: 0, right: 844, bottom: 390 };
  send('pointermove', 120);
  send('pointerup', 120);
  expect(callbacks.move).toHaveBeenCalledOnce();
  expect(callbacks.end).toHaveBeenCalledWith(null);
  expect(canvas.hasPointerCapture(1)).toBe(false);
  expect(callbacks.tap).not.toHaveBeenCalled();
});
