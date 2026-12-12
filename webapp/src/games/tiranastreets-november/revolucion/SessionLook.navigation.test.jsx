import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { beforeEach, afterEach, test, expect, vi } from 'vitest';
import { MovementStick } from '../MovementStick';
import { startCamera } from './sessionCamera.mjs';
import { SessionLook } from './SessionLook';

globalThis.IS_REACT_ACT_ENVIRONMENT = true;
let root, host, camera, surface;

beforeEach(async () => {
  host = document.createElement('div');
  document.body.append(host);
  root = createRoot(host);
  camera = startCamera();
  await act(async () => root.render(<SessionLook camera={camera} />));
  surface = host.querySelector('.rv-view-drag');
  surface.setPointerCapture = vi.fn();
  surface.hasPointerCapture = () => true;
  surface.releasePointerCapture = vi.fn();
});

afterEach(async () => {
  await act(async () => root.unmount());
  host.remove();
});

function pointer(type, id, x, y, target = surface) {
  const event = new MouseEvent(type, { bubbles: true, clientX: x, clientY: y, cancelable: true });
  Object.defineProperty(event, 'pointerId', { value: id });
  target.dispatchEvent(event);
}

test('drag, pinch and return to one finger without stealing a third contact', () => {
  pointer('pointerdown', 4, 100, 300);
  const before = camera.pitch;
  pointer('pointermove', 4, 135, 260);
  expect(camera.pitch).toBeGreaterThan(before);
  expect(camera.yaw).toBeGreaterThan(0);
  const yaw = camera.yaw;
  pointer('pointerdown', 8, 235, 260);
  pointer('pointerdown', 9, 250, 275);
  pointer('pointermove', 9, 234, 290);
  expect(surface.setPointerCapture.mock.calls).toEqual([[4], [8]]);
  pointer('pointermove', 8, 285, 260);
  expect(camera.zoom).toBe(1.5);
  expect(camera.yaw).toBe(yaw);
  pointer('pointercancel', 4, 135, 260);
  pointer('pointermove', 8, 284, 260);
  expect(camera.yaw).toBeLessThan(yaw);
  expect(camera.yaw).toBeGreaterThan(yaw - .01);
  pointer('lostpointercapture', 8, 284, 260);
  const saved = { ...camera };
  pointer('pointermove', 8, 100, 100);
  expect(camera).toEqual(saved);
});

test('failed capture, blur and unmount discard input and wheel handlers', async () => {
  surface.setPointerCapture.mockImplementationOnce(() => { throw new Error('cancelled'); });
  pointer('pointerdown', 1, 100, 100);
  pointer('pointermove', 1, 120, 115);
  expect(camera).toEqual(startCamera());
  pointer('pointerdown', 2, 130, 100);
  window.dispatchEvent(new Event('blur'));
  expect(surface.releasePointerCapture).toHaveBeenCalledWith(2);
  pointer('pointermove', 2, 140, 125);
  expect(camera).toEqual(startCamera());
  surface.dispatchEvent(new WheelEvent('wheel', { deltaY: -100 }));
  expect(camera.zoom).toBeGreaterThan(1);
  const saved = { ...camera };
  pointer('pointerdown', 3, 150, 140);
  await act(async () => root.render(null));
  expect(surface.releasePointerCapture).toHaveBeenCalledWith(3);
  surface.dispatchEvent(new WheelEvent('wheel', { deltaY: -100 }));
  expect(camera).toEqual(saved);
});

test('the movement stick remains held through simultaneous camera drag and pinch', async () => {
  const move = vi.fn(), release = vi.fn();
  await act(async () => root.render(<>
    <SessionLook camera={camera} />
    <MovementStick label="Move" className="stick" disabled={false} move={move}
      claim={() => true} release={release} />
  </>));
  const stick = host.querySelector('.stick');
  stick.setPointerCapture = vi.fn();
  stick.getBoundingClientRect = () => ({ left: 20, top: 600, width: 100, height: 100 });
  pointer('pointerdown', 1, 70, 600, stick);
  expect(stick.setPointerCapture).toHaveBeenCalledWith(1);
  pointer('pointerdown', 2, 170, 350);
  pointer('pointermove', 2, 190, 340);
  expect(camera.yaw).toBeGreaterThan(0);
  pointer('pointerdown', 3, 290, 340);
  pointer('pointermove', 3, 310, 340);
  expect(camera.zoom).toBeCloseTo(1.2);
  pointer('pointerup', 2, 190, 340);
  pointer('pointerup', 3, 310, 340);
  expect(move).toHaveBeenLastCalledWith(0, 1);
  expect(release).not.toHaveBeenCalled();
  pointer('pointerup', 1, 70, 600, stick);
  expect(move).toHaveBeenLastCalledWith(0, 0);
  expect(release).toHaveBeenCalledWith(1);
});

test('zoom reduces drag sensitivity without changing screen directions', () => {
  pointer('pointerdown', 1, 25, 200);
  pointer('pointermove', 1, 45, 180);
  const { pitch, yaw } = camera;
  camera.zoom = 2;
  pointer('pointermove', 1, 65, 160);
  expect(camera.yaw - yaw).toBeCloseTo(yaw / 2);
  expect(camera.pitch - pitch).toBeCloseTo((pitch - startCamera().pitch) / 2);
  pointer('pointerup', 1, 65, 160);
});
