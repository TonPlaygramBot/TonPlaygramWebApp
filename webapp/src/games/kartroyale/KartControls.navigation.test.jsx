import React, {act} from 'react';
import {createRoot} from 'react-dom/client';
import {afterEach,beforeEach,expect,it,vi} from 'vitest';
import {KartControls} from './KartControls';
import {createHeldRaceInput} from './heldRaceInput.mjs';

let host,root,input;
beforeEach(()=>{
  globalThis.IS_REACT_ACT_ENVIRONMENT=true;
  host=document.createElement('div');
  document.body.appendChild(host);
  root=createRoot(host);
  input=createHeldRaceInput();
});
afterEach(()=>{
  act(()=>root.unmount());
  host.remove();
  vi.restoreAllMocks();
  delete globalThis.IS_REACT_ACT_ENVIRONMENT;
});
function mount(props={}){
  act(()=>root.render(<KartControls hold={input.hold} release={input.release} boost={75} {...props}/>));
}
function evt(el,type,id,clientX=75,clientY=50){
  const event=new MouseEvent(type,{bubbles:true,cancelable:true,clientX,clientY});
  Object.defineProperties(event,{pointerId:{value:id},pointerType:{value:'touch'}});
  act(()=>el.dispatchEvent(event));
}
it('keeps the original thumb controls and moves only the center brake',()=>{
  mount({raceItem:'rocket',raceItemCues:{incoming:'rocket'}});
  expect([...host.querySelectorAll('.kart-pedal-controls button')].map(b=>b.textContent)).toEqual(['DRIFT','GAS']);
  expect(host.querySelector('.kart-brake').parentElement.classList).toContain('kart-controls');
  expect(host.querySelector('.kart-brake').classList).toContain('kart-center-control');
  expect(host.querySelector('.kart-boost').parentElement.classList).toContain('kart-right-controls');
  expect(host.querySelector('.kart-item b').textContent).toBe('SHOOT');
  expect(host.querySelector('.kart-item-warning').textContent).toContain('INCOMING ROCKET');
  mount({reversing:true});
  expect(host.querySelector('.kart-brake').textContent).toBe('REV');
});
it('holds steering, throttle and drift independently, and clears pedals on cancel or disable',()=>{
  mount();
  const pick=name=>host.querySelector('.kart-'+name);
  for(const name of ['steering-stick','gas','drift','brake'])pick(name).setPointerCapture=vi.fn();
  vi.spyOn(pick('steering-stick'),'getBoundingClientRect').mockReturnValue({left:0,top:0,width:100,height:100});
  evt(pick('steering-stick'),'pointerdown',1);
  evt(pick('gas'),'pointerdown',2);
  evt(pick('drift'),'pointerdown',3);
  expect(input.read()).toMatchObject({throttle:true,drift:true});
  expect(input.read().steer).toBeGreaterThan(.2);
  evt(pick('drift'),'pointercancel',3);
  expect(input.read()).toMatchObject({throttle:true,drift:false});
  evt(pick('gas'),'pointerup',2);
  expect(input.read().throttle).toBe(false);
  evt(pick('brake'),'pointerdown',4);
  expect(input.read().brake).toBe(true);
  mount({disabled:true});
  expect(input.read()).toMatchObject({steer:0,brake:false,throttle:false,drift:false});
});

it('preserves full steering through a two-thumb drift and boost without flickering at release',()=>{
  mount();
  const stick=host.querySelector('.kart-steering-stick'),gas=host.querySelector('.kart-gas');
  for(const el of [stick,gas])el.setPointerCapture=vi.fn();
  vi.spyOn(stick,'getBoundingClientRect').mockReturnValue({left:0,top:0,width:100,height:100});
  evt(stick,'pointerdown',1,95,50);
  evt(gas,'pointerdown',2);
  evt(stick,'pointermove',1,95,-12);
  evt(gas,'pointermove',2,75,14);
  expect(input.read()).toMatchObject({steer:1,drift:true,throttle:true,boost:true});
  evt(stick,'pointermove',1,5,30);
  evt(gas,'pointermove',2,75,28);
  expect(input.read()).toMatchObject({steer:-1,drift:true,throttle:true,boost:true});
  evt(stick,'pointermove',1,5,43);
  evt(gas,'pointermove',2,75,42);
  expect(input.read()).toMatchObject({steer:-1,drift:false,throttle:true,boost:false});
  evt(stick,'lostpointercapture',1);
  evt(gas,'pointercancel',2);
  expect(input.read()).toMatchObject({steer:0,drift:false,throttle:false,boost:false});
});
