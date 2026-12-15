import {act} from 'react';
import {createRoot} from 'react-dom/client';
import {beforeEach,afterEach,expect,it,vi} from 'vitest';
import {StreetLook} from './CameraSurface';
import {StreetInput} from './street-career/StreetInput';
import {SessionLook} from './revolucion/SessionLook';
import {startCamera} from './revolucion/sessionCamera.mjs';

// Pointer ownership does not read a simulation frame or require the city graph.
vi.mock('./shared/engine.mjs',()=>({emptyInput:vi.fn()}));
let host,root,input,turn,level;
beforeEach(()=>{
 globalThis.IS_REACT_ACT_ENVIRONMENT=true;
 host=document.body.appendChild(document.createElement('div'));
 root=createRoot(host);
 turn=vi.fn();level=vi.fn();
 input=new StreetInput(vi.fn(),turn);
});
afterEach(()=>{
 act(()=>root.unmount());
 input.destroy();host.remove();
 delete globalThis.IS_REACT_ACT_ENVIRONMENT;
});

function render(view=<StreetLook input={input} mode="shoulder" reset={level}/>){
 act(()=>root.render(view));
 const el=host.firstElementChild;
 el.setPointerCapture=vi.fn();
 el.releasePointerCapture=vi.fn();
 el.hasPointerCapture=()=>true;
 return (type,id,x,y,timeStamp)=>{
  const e=new MouseEvent('pointer'+type,{bubbles:true,cancelable:true,clientX:x,clientY:y});
  Object.defineProperties(e,{pointerId:{value:id},timeStamp:{value:timeStamp+10}});
  el.dispatchEvent(e);
 };
}
function tap(event,time,x=60){
 event('down',time,x,200,time);
 event('up',time,x,200,time+27);
}
it('Career and Royale process each position once, including the last fast swipe before release',()=>{
 const event=render();
 input.pointerDown(1,'move',0,0);input.touch.y=.8;
 event('down',2,200,315,10);
 event('rawupdate',2,255,308,12);
 event('move',2,225,314,11);
 event('move',2,255,308,12);
 event('move',2,256,308,12);
 event('up',2,276,297,16);
 event('rawupdate',2,275,310,17);
 expect(turn.mock.calls).toEqual([[55,-7],[1,0],[20,-11]]);
 expect(input.touch.y).toBe(.8);
 expect(input.pointerDown(3,'look',0,0)).toBe(true);
});

it('rebases after rotation, never orbits on cancellation, and drops the old contact on changing views',()=>{
 const event=render();
 event('down',1,152,340,0);
 window.dispatchEvent(new Event('resize'));
 event('move',1,430,131,1);
 event('rawupdate',1,412,133,2);
 event('cancel',1,0,0,4);
 event('down',2,138,318,8);
 const old=host.firstElementChild.releasePointerCapture;
 render(<StreetLook input={input} mode="wide" reset={level}/>);
 expect(old).toHaveBeenCalledWith(2);
 event('move',2,10,10,10);
 expect(turn.mock.calls).toEqual([[-18,2]]);
 expect(input.pointerDown(3,'look',10,10)).toBe(true);
});

it('requires two short local taps without intervening drags, a pause or a failed capture',()=>{
 const event=render();
 tap(event,0);
 tap(event,400);
 tap(event,520,130);
 event('down',7,131,200,580);
 event('rawupdate',7,165,201,595);
 event('up',7,131,200,610);
 tap(event,660);
 window.dispatchEvent(new Event('pagehide'));
 tap(event,700);
 host.firstElementChild.setPointerCapture.mockImplementationOnce(()=>{throw new Error('inactive');});
 tap(event,760);
 tap(event,830);
 expect(level).not.toHaveBeenCalled();
 tap(event,935,65);
 expect(level).toHaveBeenCalledOnce();
});

it.each([['first',-.1],['follow',-.45],['overview',-1.36],['spectator',-.62]])(
 'Revolucion restores %s framing without rotating or moving the camera', (kind,pitch)=>{
  const camera={...startCamera(),kind,yaw:1.4,x:5,z:-15,detached:true,pitch:-1,zoom:1.9};
  const event=render(<SessionLook camera={camera}/>);
  tap(event,0);
  event('down',1,60,200,51);event('down',2,180,200,60);
  event('move',2,110,200,72);
  event('up',1,60,200,80);event('up',2,110,200,89);
  tap(event,120);
  expect(camera.zoom).not.toBe(1);
  tap(event,243);
  expect(camera).toMatchObject({kind,yaw:1.4,x:5,z:-15,detached:true,pitch,zoom:1});
 });

it('rebases on an embedded viewport resize but ignores the initial observer notification',()=>{
 let notify;
 const observe=vi.fn(),disconnect=vi.fn();
 vi.stubGlobal('ResizeObserver',class{
  constructor(callback){notify=callback;}
  observe=observe;
  disconnect=disconnect;
 });
 try{
  const send=render();
  const el=host.firstElementChild;
  let box={width:390,height:844};
  el.getBoundingClientRect=()=>box;
  expect(observe).toHaveBeenCalledWith(el);
  send('down',4,140,300,10);
  notify();
  send('move',4,155,290,12);
  box={width:780,height:360};
  notify();
  send('rawupdate',4,460,118,14);
  send('move',4,461,120,16);
  send('up',4,462,120,17);
  expect(turn.mock.calls).toEqual([[15,-10],[1,2],[1,0]]);
  tap(send,100);
  box={width:480,height:360};notify();
  tap(send,180);
  expect(level).not.toHaveBeenCalled();
  act(()=>root.render(null));
  expect(disconnect).toHaveBeenCalledOnce();
 }finally{vi.unstubAllGlobals();}
});

it('resets the touch origin as soon as orientation changes, before window resize',()=>{
 const send=render();
 send('down',1,20,210,1);
 if(window.screen.orientation?.dispatchEvent)window.screen.orientation.dispatchEvent(new Event('change'));
 else window.dispatchEvent(new Event('orientationchange'));
 send('move',1,480,90,2);
 send('move',1,475,96,3);
 expect(turn.mock.calls).toEqual([[-5,6]]);
 host.firstElementChild.releasePointerCapture.mockImplementationOnce(()=>{throw new DOMException('contact was lost');});
 window.dispatchEvent(new Event('blur'));
 send('up',1,480,180,4);
 expect(turn).toHaveBeenCalledOnce();
 expect(input.pointerDown(2,'look',0,0)).toBe(true);
});
