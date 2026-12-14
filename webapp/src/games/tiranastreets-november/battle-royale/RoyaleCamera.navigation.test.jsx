import {act} from 'react';
import {createRoot} from 'react-dom/client';
import {expect,it,vi} from 'vitest';
import {StreetInput} from '../street-career/StreetInput';
import RoyaleCityPreview from './RoyaleCityPreview';

let publish;
const action=vi.fn(),turn=vi.fn();
// The header and input lifecycle do not need to index the full city.
vi.mock('../shared/engine.mjs',()=>({emptyInput:vi.fn()}));
vi.mock('../shared/world.mjs',()=>({WORLD:{roads:[]}}));
vi.mock('../street-career/StreetCareerRuntime',()=>({
 StreetCareerRuntime:class{
  constructor(_root,show){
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
   state:{players:{local:{carId,health:100,x:0,z:0,inventory:{}}}},actions:[],
   settings:{walkingView:'shoulder',drivingView:'cockpit'},body:{},ready:true,...patch
  }));
  const button=()=>host.querySelector('.tsc-royale-camera');
  show();
  expect(button()).toBeNull();
  act(()=>Array.from(host.querySelectorAll('button')).find(b=>b.textContent==='Start match').click());
  const royale={remaining:30};
  show({royale,royaleGlide:{altitude:100}});
  expect(button()).toBeNull();
  show({royale});
  expect(button().textContent).toBe('3P');
  act(()=>button().click());
  show({royale},'car-1');
  expect(button().textContent).toBe('COCKPIT');
  act(()=>button().click());
  expect(action.mock.calls).toEqual([['camera'],['camera']]);
  show({royale,paused:true});
  expect(button()).toBeNull();
  expect(host.querySelector('.tsc-look')).toBeNull();
 }finally{
  act(()=>root.unmount());host.remove();delete globalThis.IS_REACT_ACT_ENVIRONMENT;
 }
});
