import {act} from 'react';
import {createRoot} from 'react-dom/client';
import {expect,it,vi} from 'vitest';
import {StreetCareerGame} from './StreetCareerGame';
import {StreetInput} from './StreetInput';
import {ALBANIAN_STATIONS} from '../radio/stations';
import {RoadTrials} from './roadTrials.mjs';

// Exercise the live React HUD and input owner without loading the city or GPU.
let publish,input,marketTask,runtime;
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
      runtime=this;
      publish=show;
      input=this.input=new StreetInput(action,turn);
    }
    simulation={job:{},marketDeliveryTask(){return marketTask;},lanaSkiMapTask(){}};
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

it('shows delivery parking cues only while following the delivery and waits for a clear exit',async()=>{
  globalThis.IS_REACT_ACT_ENVIRONMENT=true;
  const host=document.body.appendChild(document.createElement('div'));
  const root=createRoot(host);
  const park={id:'civic:market:park',name:'Parko pranë Lanës',x:596,z:95};
  const show=(enabled,destination=park)=>act(()=>publish({
    ready:true,body:{stamina:100},economy:{},objective:{title:'Explore'},destination,route:[],
    state:{elapsed:1,players:{local:{health:100,cash:0,armor:0,inventory:{},x:596,z:95,carId:'car',speed:0}}},
    settings:{drivingView:'chase'},radio:{station:ALBANIAN_STATIONS[0].id,status:'off'},
    actions:[{id:'interact',kind:'exit',label:'DIL',enabled,visible:true}]
  }));
  const cue=()=>host.querySelector('[aria-label="Dërgesë te Lana"] strong')?.textContent;
  try{
    await act(async()=>{root.render(<StreetCareerGame onExit={()=>{}}/>);});
    marketTask={point:park,followStopId:park.id,phase:'park',hint:'Freno te shenja'};
    show(false);
    expect(cue()).toBe('Freno te shenja');
    marketTask={...marketTask,readyToExit:true,hint:undefined};
    show(false);
    expect(cue()).toBe('Lër vend për të dalë nga makina');
    show(true);
    expect(cue()).toBe('Dil nga makina');
    show(true,{...park,id:'manual'});
    expect(cue()).toBeUndefined();
  } finally {
    marketTask=undefined;
    act(()=>root.unmount());
    host.remove();
    delete globalThis.IS_REACT_ACT_ENVIRONMENT;
  }
});

it('starts a time trial from Jobs & Progress and keeps its strip clear of unrelated routes',async()=>{
  globalThis.IS_REACT_ACT_ENVIRONMENT=true;
  const host=document.body.appendChild(document.createElement('div'));
  const root=createRoot(host),trials=new RoadTrials();
  const show=(destination=null)=>act(()=>publish({
    ready:true,body:{stamina:100},economy:{},objective:{title:'Explore'},destination,route:[],
    state:{phase:'active',elapsed:10,players:{local:{health:100,cash:0,armor:0,inventory:{},x:0,z:0}}},
    profile:{completed:[]},settings:{walkingView:'shoulder'},storageOK:true,assetErrors:[],actions:[]
  }));
  const dialog=HTMLDialogElement.prototype;
  const previous=[dialog.showModal,dialog.close];
  try{
    dialog.showModal=function(){this.open=true;};
    dialog.close=function(){this.open=false;};
    await act(async()=>{root.render(<StreetCareerGame onExit={()=>{}}/>);});
    runtime.simulation.roadTrials=trials;
    runtime.pause=vi.fn();
    runtime.trialAction=vi.fn(choice=>trials.start(choice));
    show();
    act(()=>host.querySelector('.tsc-menu-button').click());
    expect(runtime.pause).toHaveBeenCalledOnce();
    act(()=>host.querySelector('.tsc-trials summary').click());
    act(()=>[...host.querySelectorAll('.tsc-trials button')].find(b=>b.textContent.includes('Route to start')).click());
    expect(runtime.trialAction).toHaveBeenCalledWith('pyramid');
    expect(host.querySelector('dialog')).toBeNull();
    show(trials.task().point);
    expect(host.querySelector('[aria-label="Road time trial"]').textContent).toContain('Find a vehicle');
    show({...trials.task().point,id:'manual'});
    expect(host.querySelector('[aria-label="Road time trial"]')).toBeNull();
  } finally {
    act(()=>root.unmount());
    [dialog.showModal,dialog.close]=previous;
    host.remove();
    delete globalThis.IS_REACT_ACT_ENVIRONMENT;
  }
});
