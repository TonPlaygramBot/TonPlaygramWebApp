import {act} from 'react';
import {createRoot} from 'react-dom/client';
import {afterEach,beforeEach,expect,test,vi} from 'vitest';
import {RoyaleDropPlanner} from './RoyaleDropPlanner';

let root,host,map,select;
beforeEach(()=>{
  globalThis.IS_REACT_ACT_ENVIRONMENT=true;
  host=document.createElement('div');
  document.body.append(host);
  root=createRoot(host);
  select=vi.fn();
  act(()=>root.render(<RoyaleDropPlanner roads="" plane={[.2,.3]} pin={null} roof={false} ready={false} select={select}/>));
  map=host.querySelector('svg');
  map.getBoundingClientRect=()=>({left:10,top:20,width:200,height:144});
  map.setPointerCapture=vi.fn();
});
afterEach(()=>{
  act(()=>root.unmount());
  host.remove();
  delete globalThis.IS_REACT_ACT_ENVIRONMENT;
});
function send(type,pointerId,clientX=10,clientY=20){
  const e=new MouseEvent(type,{bubbles:true,clientX,clientY});
  Object.defineProperty(e,'pointerId',{value:pointerId});
  act(()=>{map.dispatchEvent(e);});
}

test('one finger previews a route across other rooftops and commits only on release',()=>{
  send('pointerdown',7);
  send('pointermove',7,45,110);
  send('pointerdown',9);
  send('pointerup',9);
  expect(map.setPointerCapture).toHaveBeenCalledExactlyOnceWith(7);
  expect(select).not.toHaveBeenCalled();
  send('pointerup',7,160,56);
  send('lostpointercapture',7);
  expect(select).toHaveBeenCalledExactlyOnceWith(.75,.25);
});

test('interruption, release off the map and capture failure preserve a prior pin',()=>{
  for(const cancel of ['pointercancel','lostpointercapture']){
    send('pointerdown',1);
    send(cancel,1);
    send('pointerup',1);
  }
  send('pointerdown',2);
  send('pointerup',2,235,55);
  map.setPointerCapture.mockImplementationOnce(()=>{throw new Error('capture lost');});
  send('pointerdown',3);
  send('pointerup',3);
  expect(select).not.toHaveBeenCalled();
  send('pointerdown',4);
  send('pointerup',4,110,92);
  expect(select).toHaveBeenCalledExactlyOnceWith(.5,.5);
});

test('keyboard can cross the unreachable map centre before placing the first pin',()=>{
  function press(key,shiftKey=false){
    act(()=>{map.dispatchEvent(new KeyboardEvent('keydown',{key,shiftKey,bubbles:true,cancelable:true}));});
  }
  for(let i=0;i<7;i++)press('ArrowLeft');
  press('ArrowUp',true);
  expect(select).not.toHaveBeenCalled();
  press('Enter');
  expect(select).toHaveBeenCalledOnce();
  expect(select.mock.calls[0][0]).toBeCloseTo(.15);
  expect(select.mock.calls[0][1]).toBeCloseTo(.495);
});
