import {act} from 'react';
import {createRoot} from 'react-dom/client';
import {expect,it,vi} from 'vitest';
import {StreetInput} from '../street-career/StreetInput';
import RoyaleCityPreview from './RoyaleCityPreview';

let publish;
const display=vi.hoisted(()=>({mode:'none',zoom:1,hideHeldProp:false}));
vi.mock('../street-career/streetOpticalView.mjs',()=>({streetOpticalView:()=>display}));
const action=vi.fn(),turn=vi.fn();
// The header and input lifecycle do not need to index the full city.
vi.mock('../shared/engine.mjs',()=>({emptyInput:vi.fn()}));
vi.mock('../shared/world.mjs',()=>({WORLD:{roads:[]}}));
vi.mock('../street-career/StreetCareerRuntime',()=>({
 StreetCareerRuntime:class{
  constructor(_root,show){
   _root.appendChild(document.createElement('canvas'));
   publish=show;
   this.input=new StreetInput(action,turn);
   this.action=action;
  }
  beginRoyaleInsertion(){return true;}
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
