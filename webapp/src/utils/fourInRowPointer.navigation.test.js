import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { bindColumnPointer } from './fourInRowPointer.mjs';

let canvas, dispose, controls, ready;
beforeEach(() => {
  canvas = document.createElement('canvas');
  document.body.append(canvas);
  ready = true;
  controls = {
    pick: event => event.clientX > 0 ? Math.floor(event.clientX / 32) : null,
    hover: vi.fn(), turnReady: () => ready, submit: vi.fn(), rotate: vi.fn()
  };
  dispose = bindColumnPointer(canvas, controls);
});
afterEach(() => { dispose(); canvas.remove(); });

function send(type,x,id=1) {
  const e = new MouseEvent(type,{bubbles:true,cancelable:true,clientX:x,clientY:12,button:0});
  Object.assign(e,{pointerType:'touch',pointerId:id,isPrimary:id===1});
  canvas.dispatchEvent(e);
}

it('submits once only for the same picked column', () => {
  send('pointerdown',30);
  send('pointerup',33);
  send('pointerdown',0);
  send('pointerup',1);
  expect(controls.submit).not.toHaveBeenCalled();
  send('pointerdown',55);
  send('pointerup',52);
  send('pointerup',52);
  expect(controls.submit).toHaveBeenCalledExactlyOnceWith(1);
});

it('rotates while dragging and discards a fast flick with no move event', () => {
  send('pointerdown',12);
  send('pointermove',26);
  send('pointermove',12);
  send('pointerup',12);
  expect(controls.rotate.mock.calls).toEqual([[14,0],[-14,0]]);
  send('pointerdown',11);
  send('pointerup',26);
  expect(controls.submit).not.toHaveBeenCalled();
});

it('does not commit touches across a turn, presentation or board change', () => {
  ready=false;
  send('pointerdown',12);
  ready=true;
  send('pointerup',12);
  send('pointerdown',12);
  ready=false;
  send('pointerup',12);
  ready=true;
  send('pointerdown',12);
  dispose();
  send('pointerup',12);
  expect(controls.submit).not.toHaveBeenCalled();
});

it('cancels multi-finger input, capture loss and blur without submitting late releases', () => {
  for (const cancel of [() => send('pointerdown',12,2), () => send('lostpointercapture',12),
    () => window.dispatchEvent(new Event('blur')), () => send('pointercancel',12)]) {
    send('pointerdown',12);
    cancel();
    send('pointerup',12);
    expect(controls.hover).toHaveBeenLastCalledWith(null);
  }
  expect(controls.submit).not.toHaveBeenCalled();
});

it('never drops a chip when the held column is reprojected by a layout change', () => {
  let bounds = {left:0, top:0, right:390, bottom:844};
  vi.spyOn(canvas,'getBoundingClientRect').mockImplementation(() => bounds);
  send('pointerdown', 55);
  bounds = {left:0, top:0, right:844, bottom:390};
  send('pointerup', 55);
  expect(controls.submit).not.toHaveBeenCalled();
  expect(controls.hover).toHaveBeenLastCalledWith(null);
  send('pointerdown',55);
  send('pointerup',55);
  expect(controls.submit).toHaveBeenCalledExactlyOnceWith(1);
});
