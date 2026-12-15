import {act} from 'react';
import {createRoot} from 'react-dom/client';
import {expect,it,vi} from 'vitest';
import {StreetCareerGame} from './StreetCareerGame';
import {StreetInput} from './StreetInput';

// Exercise the live React HUD and input owner without loading the city or GPU.
let publish,input;
const action=vi.fn(),turn=vi.fn();
vi.mock('../shared/engine.mjs',()=>({emptyInput:()=>({}),MISSIONS:[],FREE_ROAM:{id:'free'}}));
vi.mock('../shared/cityLife.mjs',()=>({wantedStars:()=>0}));
vi.mock('./StreetArsenal',()=>({StreetArsenal:()=>null}));
vi.mock('./FlightControls',()=>({FlightControls:()=>null,FlightInstruments:()=>null}));
vi.mock('../../tirana-east/TerrainMap',()=>({TerrainCredit:()=>null}));
vi.mock('./campaignCore.mjs',()=>({MISSION_REQUIREMENTS:{}}));
vi.mock('./streetOpticalView.mjs',()=>({streetOpticalView:()=>({mode:'none',zoom:1,hideHeldProp:false})}));
vi.mock('./StreetCareerRuntime',()=>({
  campaign:{chapters:[]},
  StreetCareerRuntime:class {
    constructor(_root,show){
      publish=show;
      input=this.input=new StreetInput(action,turn);
    }
    simulation={job:{},marketDeliveryTask(){},lanaSkiMapTask(){}};
    action=action;
    cycleCamera(){action('camera');}
    load(){return Promise.resolve();}
    resume(){}
    dispose(){this.input.destroy();}
  }
}));

it('renders the ready Career controls and keeps the stick, camera and holds independent',async()=>{
  globalThis.IS_REACT_ACT_ENVIRONMENT=true;
  const host=document.body.appendChild(document.createElement('div'));
  const root=createRoot(host);
  const show=()=>act(()=>publish({
    ready:true,body:{stamina:100},economy:{},objective:{title:'Explore'},
    state:{elapsed:1,players:{local:{health:100,cash:0,armor:0,inventory:{},x:0,z:0}}},
    settings:{walkingView:'shoulder'},
    actions:['punch','jump'].map(id=>({id,label:id,enabled:true,visible:true}))
  }));
  const press=(selector,id,type='pointerdown',x=50,y=10)=>{
    const target=host.querySelector(selector);
    target.setPointerCapture??=vi.fn();
    const e=new MouseEvent(type,{bubbles:true,cancelable:true,clientX:x,clientY:y});
    Object.defineProperties(e,{pointerId:{value:id},pointerType:{value:'touch'},isPrimary:{value:id===1}});
    act(()=>target.dispatchEvent(e));
  };
  try{
    await act(async()=>{root.render(<StreetCareerGame onExit={()=>{}}/>);});
    show();
    host.querySelector('.tsc-stick').getBoundingClientRect=()=>({left:0,top:0,width:100,height:100});
    press('.tsc-stick',1);
    press('.tsc-look',2);
    press('.tsc-slot-primary',3);
    show();
    press('.tsc-slot-jump',4);
    press('.tsc-tools button',5);
    press('.tsc-look',2,'pointermove',64,6);
    expect(action.mock.calls.map(args=>args[0])).toEqual(['jump','camera']);
    expect(turn.mock.calls).toEqual([[14,-4]]);
    expect(input.touch).toMatchObject({y:1,fire:true});
    press('.tsc-slot-primary',3,'pointercancel');
    expect(input.touch).toMatchObject({y:1,fire:false});
    press('.tsc-stick',1,'lostpointercapture');
    expect(input.touch.y).toBe(0);
  } finally {
    act(()=>root.unmount());
    host.remove();
    delete globalThis.IS_REACT_ACT_ENVIRONMENT;
  }
});
