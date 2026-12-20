import {act} from 'react';
import {createRoot} from 'react-dom/client';
import {expect,it,vi} from 'vitest';
import {StreetInput} from '../street-career/StreetInput';
import RoyaleCityPreview from './RoyaleCityPreview';

let publish,input;
const display=vi.hoisted(()=>({mode:'none',zoom:1,hideHeldProp:false}));
vi.mock('../street-career/streetOpticalView.mjs',()=>({streetOpticalView:()=>display}));
const begin=vi.fn(),action=vi.fn(),turn=vi.fn(),pause=vi.fn(),resume=vi.fn();
// The header and input lifecycle do not need to index the full city.
vi.mock('../shared/engine.mjs',()=>({emptyInput:vi.fn()}));
vi.mock('../shared/world.mjs',()=>({WORLD:{roads:[]}}));
vi.mock('../street-career/StreetCareerRuntime',()=>({
 StreetCareerRuntime:class{
  constructor(_root,show){
   _root.appendChild(document.createElement('canvas'));
   publish=show;
   input=this.input=new StreetInput(action,turn);
   this.action=action;
  }
  beginRoyaleInsertion(...args){begin(...args);return true;}
  pause(){pause();}
  resume(){resume();}
  load(){return Promise.resolve();}
  dispose(){this.input.destroy();}
 }
}));

it('switches between the live walking and driving camera, hiding the touch control on glide and pause',()=>{
 globalThis.IS_REACT_ACT_ENVIRONMENT=true;
 const host=document.body.appendChild(document.createElement('div'));
 const root=createRoot(host);
 try{
  act(()=>root.render(<RoyaleCityPreview onExit={()=>{}}/>));
  const show=(patch={},carId)=>act(()=>publish({
   state:{elapsed:4,players:{local:{carId,health:100,x:0,z:0,inventory:{}}}},actions:[],
   settings:{walkingView:'shoulder',drivingView:'cockpit'},body:{},ready:true,...patch
  }));
  const button=()=>host.querySelector('.tsc-royale-camera');
  show();
  expect(button()).toBeNull();
  act(()=>Array.from(host.querySelectorAll('button')).find(b=>b.textContent==='Start match').click());
  const royale={remaining:30};
  show({royale,royaleGlide:{altitude:100}});
  expect(button()).toBeNull();
  expect(host.querySelector('.tsc-reticle')).toBeNull();
  show({royale});
  const frame=host.querySelector('.tsc-camera-frame');
  const canvas=frame.querySelector('.tsc-world canvas');
  expect(canvas).toBeTruthy();
  expect(frame.querySelector('.tsc-look')).toBeTruthy();
  expect(frame.querySelectorAll('.tsc-reticle')).toHaveLength(1);
  const dot=frame.querySelector('.tsc-reticle');
  expect(dot.getAttribute('aria-hidden')).toBe('true');
  expect(dot.childElementCount).toBe(0);
  expect(button().textContent).toBe('3P');
  show({royale,settings:{walkingView:'eyes'}});
  expect(button().textContent).toBe('1P');
  expect(frame.querySelectorAll('.tsc-reticle')).toHaveLength(1);
  // Display transitions leave the renderer mount and input surface intact.
  Object.assign(display,{mode:'scope',zoom:2,hideHeldProp:false});
  show({royale,settings:{walkingView:'eyes'}});
  expect(frame.querySelector('.optical-sight--scope span').textContent).toBe('2×');
  expect(frame.querySelector('.tsc-reticle')).toBe(dot);
  expect(frame.querySelectorAll('.tsc-reticle')).toHaveLength(1);
  expect(frame.querySelector('.optical-sight-lens').childElementCount).toBe(0);
  Object.assign(display,{mode:'binoculars',zoom:5,hideHeldProp:true});
  show({royale});
  expect(frame.querySelector('.optical-sight--binoculars')).toBeTruthy();
  expect(frame.querySelector('.tsc-reticle')).toBeNull();
  expect(frame.querySelector('.tsc-world canvas')).toBe(canvas);
  Object.assign(display,{mode:'none',zoom:1,hideHeldProp:false});
  show({royale,body:{action:{kind:'reload',start:3,duration:2}}});
  const status=host.querySelector('.tsc-action-status');
  expect(status.getAttribute('aria-valuenow')).toBe('50');
  expect(status.textContent).toBe('Reloading');
  expect(host.querySelectorAll('.tsc-carried-count')).toHaveLength(1);
  expect(frame.querySelectorAll('.tsc-reticle')).toHaveLength(1);
  act(()=>button().click());
  show({royale},'car-1');
  expect(host.querySelector('.tsc-action-status')).toBeNull();
  expect(button().textContent).toBe('COCKPIT');
  expect(frame.querySelector('.tsc-reticle,.optical-sight')).toBeNull();
  act(()=>button().click());
  expect(action.mock.calls).toEqual([['camera'],['camera']]);
  show({royale,paused:true});
  expect(button()).toBeNull();
  expect(host.querySelector('.tsc-look')).toBeNull();
  expect(frame.querySelector('.tsc-reticle,.optical-sight')).toBeNull();
 }finally{
  act(()=>root.unmount());host.remove();delete globalThis.IS_REACT_ACT_ENVIRONMENT;
 }
});

it('retains independent contacts during HUD updates and releases removed controls on mode changes',()=>{
 globalThis.IS_REACT_ACT_ENVIRONMENT=true;
 const host=document.body.appendChild(document.createElement('div'));
 const root=createRoot(host);
 const hit=(selector,type,id,x=10,y=20)=>{
  const button=host.querySelector(selector);
  button.setPointerCapture??=vi.fn();
  const event=new MouseEvent(type,{bubbles:true,cancelable:true,clientX:x,clientY:y});
  Object.defineProperties(event,{pointerId:{value:id},isPrimary:{value:id===1},pointerType:{value:'touch'}});
  act(()=>button.dispatchEvent(event));
 };
 const show=(patch={},carId)=>act(()=>publish({
  state:{elapsed:4,players:{local:{carId,health:100,x:0,z:0,inventory:{}}}},
  actions:['punch','jump','vault'].map(id=>({id,enabled:true,visible:true,label:id})),
  settings:{walkingView:'shoulder',drivingView:'cockpit'},body:{},ready:true,...patch
 }));
 const primary='.tsc-slot-primary',look='.tsc-look',stick='.tsc-stick';
 const royale={remaining:30};
 action.mockClear();turn.mockClear();
 try{
  act(()=>root.render(<RoyaleCityPreview onExit={()=>{}}/>));
  show();
  act(()=>Array.from(host.querySelectorAll('button')).find(b=>b.textContent==='Start match').click());
  show({royaleGlide:{altitude:100}});
  hit('.tsc-chute-hands button:first-child','pointerdown',1);
  hit('.tsc-chute-hands button:last-child','pointerdown',2);
  expect(input.readStreet(0,0,false,true).y).toBe(-1);
  show({royale});
  expect(input.readStreet(0,0,false,true).y).toBe(0);
  host.querySelector(stick).getBoundingClientRect=()=>({width:100,height:100,left:0,top:0});
  hit(stick,'pointerdown',1,50,10);
  hit(look,'pointerdown',2);
  hit(primary,'pointerdown',3);
  show({royale});
  hit('.tsc-slot-jump','pointerdown',4);
  hit('.tsc-context-action button','pointerdown',5);
  hit('.tsc-royale-camera','pointerdown',6);
  hit(look,'pointermove',2,23,12);
  hit(primary,'pointermove',3,45,78);
  expect(action.mock.calls).toEqual([['jump'],['vault'],['camera']]);
  expect(turn.mock.calls).toEqual([[13,-8]]);
  expect(input.readStreet(0,0,false)).toMatchObject({y:1,fire:true});
  hit(primary,'lostpointercapture',3);
  expect(input.readStreet(0,0,false)).toMatchObject({y:1,fire:false});
  hit(primary,'pointerdown',3);
  show({royale},'car-1');
  expect(input.touch).toMatchObject({y:1,fire:false});
  hit(primary,'pointerdown',7);
  hit('.tsc-slot-jump','pointerdown',8);
  show({royale},'car-1');
  expect(input.touch).toMatchObject({gas:1,brake:true});
  hit('.tsc-slot-jump','pointercancel',8);
  expect(input.touch).toMatchObject({gas:1,brake:false});
  show({royale,paused:true},'car-1');
  expect(input.touch).toMatchObject({gas:0,x:0,y:0,brake:false});
 }finally{
  act(()=>root.unmount());host.remove();delete globalThis.IS_REACT_ACT_ENVIRONMENT;
 }
});

it('offers explicit resume without an actionable jump or editable pin when the flight is paused',()=>{
 globalThis.IS_REACT_ACT_ENVIRONMENT=true;
 const host=document.body.appendChild(document.createElement('div'));
 const root=createRoot(host);
 const button=text=>Array.from(host.querySelectorAll('button')).find(b=>b.textContent===text);
 const flight={x:0,y:120,z:0,secondsLeft:22,progress:.35,canJump:true,
  target:{x:12,y:0,z:8},dropSeconds:4};
 const show=(patch={})=>act(()=>publish({
   state:{players:{local:{health:100,x:0,z:0,inventory:{}}}},actions:[],
   settings:{},body:{},ready:true,paused:true,...patch
 }));
 pause.mockClear();resume.mockClear();
 try{
  act(()=>root.render(<RoyaleCityPreview onExit={()=>{}}/>));
  show();
  act(()=>button('Start match').click());
  show({insertion:flight});
  expect(button('Jump').disabled).toBe(false);
  expect(host.querySelector('.tsc-drop-planner')).toBeTruthy();
  act(()=>button('Pause flight').click());
  expect(pause).toHaveBeenCalledTimes(1);
  show({insertion:{...flight,suspended:true,canJump:false}});
  expect(host.querySelector('.tsc-drop-planner')).toBeNull();
  expect(button('Jump')).toBeUndefined();
  expect(button('Clear pin')).toBeUndefined();
  expect(host.textContent).toContain('Landing pin and jump time saved.');
  act(()=>button('Resume flight').click());
  expect(resume).toHaveBeenCalledTimes(1);
  show({insertion:flight});
  expect(host.textContent).toContain('Auto in 4s');
  expect(button('Clear pin')).toBeTruthy();
  expect(button('Jump').disabled).toBe(false);
 }finally{
  act(()=>root.unmount());host.remove();delete globalThis.IS_REACT_ACT_ENVIRONMENT;
 }
});

it('keeps central Tirana as default and forwards the chosen staircase to the local flight',()=>{
 globalThis.IS_REACT_ACT_ENVIRONMENT=true;
 const host=document.body.appendChild(document.createElement('div'));
 const root=createRoot(host);
 try{
  act(()=>root.render(<RoyaleCityPreview onExit={()=>{}}/>));
  act(()=>publish({state:{elapsed:0,players:{local:{health:100,x:0,z:0}}},actions:[],settings:{},body:{},ready:true}));
  const selector=Array.from(host.querySelectorAll('select')).find(n=>n.labels[0].textContent.includes('Drop area'));
  expect(selector.value).toBe('');
  expect(selector.options).toHaveLength(6);
  act(()=>{
   selector.value='548698890';
   selector.dispatchEvent(new Event('change',{bubbles:true}));
  });
  act(()=>Array.from(host.querySelectorAll('button')).find(b=>b.textContent==='Start match').click());
  expect(begin.mock.lastCall.slice(1)).toEqual([0,'solo','548698890']);
  const show=target=>act(()=>publish({state:{players:{local:{health:100,x:0,z:0}}},settings:{},actions:[],body:{},ready:true,
   insertion:{x:0,z:0,y:120,secondsLeft:30,progress:.1,canJump:true,target}}));
  show({x:12,y:0,z:8,terraceId:'548698890'});
  expect(host.querySelector('.tsc-royale-flight').textContent).toContain('Todi Shkurti · stairs');
  show({x:15,y:0,z:11});
  expect(host.querySelector('.tsc-royale-flight').textContent).not.toContain('Todi Shkurti');
 }finally{act(()=>root.unmount());host.remove();}
});
