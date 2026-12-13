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
  vi.unstubAllGlobals();
});

function pointer(type, id, x, y, target = surface, stamp) {
  const event = new MouseEvent(type, { bubbles: true, clientX: x, clientY: y, cancelable: true });
  Object.defineProperty(event, 'pointerId', { value: id });
  if (stamp !== undefined) Object.defineProperty(event,'timeStamp',{value:stamp});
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

test.each([[360,800],[390,844],[430,932]])('first-person thumb turns are consistent at %i × %i with no drift after lift',async(width,height)=>{
  camera.kind='first';
  await act(async()=>root.render(<SessionLook camera={camera}/>));
  const rect=vi.fn(()=>({width,height}));
  surface.getBoundingClientRect=rect;
  const span=width*Math.PI/7.5;
  pointer('pointerdown',1,90,330,surface,1);
  pointer('pointerrawupdate',1,118,330,surface,3);
  expect(camera.yaw).toBeCloseTo(28*3.75/width);
  const before={...camera};
  // A frame-aligned replay of the position and a delayed older sample
  // must not apply a second rotation.
  pointer('pointermove',1,118,330,surface,3);
  pointer('pointermove',1,92,320,surface,2);
  expect(camera).toEqual(before);
  pointer('pointerup',1,90+span,330,surface,5);
  expect(camera.yaw).toBeCloseTo(Math.PI/2,2);
  const stopped={...camera};
  pointer('pointerrawupdate',1,160,400,surface,6);
  expect(camera).toEqual(stopped);
  expect(rect).toHaveBeenCalledTimes(1);
});

test('reduced motion keeps the standard drag sensitivity and navigation drops the previous capture',async()=>{
  vi.stubGlobal('matchMedia',vi.fn(()=>({matches:true})));
  surface.getBoundingClientRect=()=>({width:390,height:844});
  pointer('pointerdown',1,100,200);
  camera.kind='first';
  await act(async()=>root.render(<SessionLook camera={camera}/>));
  expect(surface.releasePointerCapture).toHaveBeenCalledWith(1);
  pointer('pointermove',1,250,100);
  expect(camera.yaw).toBe(0);
  pointer('pointerdown',2,55,240);
  pointer('pointermove',2,133,210);
  expect(camera.yaw).toBeCloseTo(.5);
  const moved={...camera};
  pointer('pointercancel',2,0,0);
  expect(camera).toEqual(moved);
  pointer('pointerdown',3,55,240);
  window.dispatchEvent(new Event('pagehide'));
  pointer('pointerrawupdate',3,200,150);
  expect(camera).toEqual(moved);
});

test('a rotation midway through a pinch needs two fresh positions before zoom resumes',()=>{
  let width=390,height=844;
  surface.getBoundingClientRect=()=>({width,height});
  pointer('pointerdown',1,80,470);
  pointer('pointerdown',2,210,470);
  [width,height]=[height,width];
  window.dispatchEvent(new Event('resize'));
  pointer('pointerrawupdate',1,400,170);
  pointer('pointermove',2,500,170);
  expect(camera).toEqual(startCamera());
  pointer('pointerrawupdate',2,570,170);
  expect(camera.zoom).toBeCloseTo(1.7);
  pointer('pointerup',2,570,170);
  pointer('pointermove',1,420,170);
  expect(camera.yaw).toBeCloseTo(20*2.5/390/1.7);
});

test('fast stick skips repeated layout reads while looking and refreshes its centre on resize',async()=>{
  const move=vi.fn(), release=vi.fn();
  await act(async()=>root.render(<>
    <SessionLook camera={camera}/>
    <MovementStick fastInput className="stick" label="Move Turi" disabled={false} deadzone={.08}
      claim={()=>true} release={release} move={move}/>
  </>));
  const stick=host.querySelector('.stick');
  const rect={left:10,top:660,width:100,height:100};
  stick.getBoundingClientRect=vi.fn(()=>rect);
  stick.setPointerCapture=vi.fn();
  pointer('pointerdown',1,60,710,stick);
  pointer('pointerdown',2,170,330);
  for(let i=1;i<=120;i++) {
    pointer('pointerrawupdate',1,60,710-i,stick);
    pointer('pointermove',1,60,710-i,stick);
    pointer('pointerrawupdate',2,170+i,330);
  }
  expect(move).toHaveBeenCalledTimes(121);
  expect(move).toHaveBeenLastCalledWith(0,1);
  expect(stick.getBoundingClientRect).toHaveBeenCalledTimes(1);
  expect(camera.yaw).toBeGreaterThan(0);
  Object.assign(rect,{left:60,top:245,width:110,height:110});
  window.dispatchEvent(new Event('resize'));
  pointer('pointerrawupdate',1,160,300,stick);
  expect(stick.getBoundingClientRect).toHaveBeenCalledTimes(2);
  expect(move.mock.lastCall[0]).toBe(1);
  expect(Math.abs(move.mock.lastCall[1])).toBe(0);
  window.dispatchEvent(new Event('pagehide'));
  pointer('pointerrawupdate',1,100,300,stick);
  expect(release).toHaveBeenCalledWith(1);
  expect(move).toHaveBeenLastCalledWith(0,0);
});

test.each(['Movement joystick','Move or steer'])('%s retains its standard move channel and child-button ownership',async label=>{
  const move=vi.fn(),release=vi.fn(),claim=vi.fn(()=>true);
  await act(async()=>root.render(<MovementStick label={label} className="tsc-stick" disabled={false}
    claim={claim} release={release} move={move} deadzone={.08}><button>Sprint</button></MovementStick>));
  const stick=host.querySelector('.tsc-stick');
  stick.setPointerCapture=vi.fn();
  stick.getBoundingClientRect=vi.fn(()=>({left:10,top:10,width:100,height:100}));
  pointer('pointerdown',5,20,20,stick.querySelector('button'));
  expect(claim).not.toHaveBeenCalled();
  pointer('pointerdown',3,60,60,stick);
  pointer('pointerrawupdate',3,80,20,stick);
  pointer('pointermove',4,20,20,stick);
  expect(move).toHaveBeenCalledTimes(1);
  pointer('pointermove',3,60,20,stick);
  expect(move).toHaveBeenLastCalledWith(0,1);
  expect(stick.getBoundingClientRect).toHaveBeenCalledTimes(2);
  pointer('lostpointercapture',3,60,20,stick);
  expect(release.mock.calls).toEqual([[3]]);
  expect(move).toHaveBeenLastCalledWith(0,0);
});
