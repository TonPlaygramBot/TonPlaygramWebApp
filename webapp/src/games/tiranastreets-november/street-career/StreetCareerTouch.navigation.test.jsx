import {act} from 'react';
import {createRoot} from 'react-dom/client';
import {expect,it,vi} from 'vitest';
import {StreetCareerGame} from './StreetCareerGame';
import {StreetInput} from './StreetInput';
import {CityAppBoundary, retryableApp} from './city/CityAppBoundary';
import {toWorld} from '../revolucion/cityWalk.mjs';
import {openCityEvents} from './city/events.mjs';
import {CITY_VENUES, careerReturnRoute, clubDestination} from './city/venues.mjs';

let localPlayer, game;
vi.mock('./city/ClubVisit',()=>({default:({place,initialStation,onClose})=>
  <button data-table={place.games[initialStation].slug} onClick={onClose}>{place.name}</button>}));

// Exercise the live React HUD and input owner without loading the city or GPU.
let publish,input,openPanel;
const retry=vi.fn(),explore=vi.fn();
const chapter=vi.hoisted(()=>({id:"city-route",title:"City Route",time:120,stops:[{x:0,z:0}]}));
const action=vi.fn(),turn=vi.fn();
vi.mock('../shared/engine.mjs',()=>({emptyInput:()=>({}),missionElapsed:(state)=>state.elapsed,MISSIONS:[],FREE_ROAM:{id:'free'}}));
vi.mock('../shared/cityLife.mjs',()=>({wantedStars:()=>0}));
vi.mock('./StreetArsenal',()=>({StreetArsenal:()=>null}));
vi.mock('./FlightControls',()=>({FlightControls:()=>null,FlightInstruments:()=>null}));
vi.mock('../../tirana-east/TerrainMap',()=>({TerrainCredit:()=>null}));
vi.mock('./campaignCore.mjs',()=>({MISSION_REQUIREMENTS:{}}));
vi.mock('./streetOpticalView.mjs',()=>({streetOpticalView:()=>({mode:'none',zoom:1,hideHeldProp:false})}));
vi.mock('./StreetCareerRuntime',()=>({
  campaign:{chapters:[chapter], available:()=>true},
  StreetCareerRuntime:class {
    constructor(_root,show,_storage,showPanel){
      game=this;
      publish=show;
      openPanel=showPanel;
      input=this.input=new StreetInput(action,turn);
    }
    simulation={job:{},marketDeliveryTask(){return {phase:"pickup",point:{x:2,z:4},followStopId:"market"};},lanaSkiMapTask(){}};
    action=action;
    retry=retry;
    explore=explore;
    cycleCamera(){action('camera');}
    load(){return Promise.resolve();}
    ready=true;
    paused=false;
    canVisit=true;
    state={phase:'active',players:{local:localPlayer}};
    pause(){this.paused=true;}
    resume(){this.paused=false;}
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
    expect(action).not.toHaveBeenCalledWith('camera');
    press('.tsc-tools button',5,'pointerup');
    press('.tsc-tools button',5,'click');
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

it.each([chapter.id,null,'stale-mission'])('shows direct mission recovery with active checkpoint %s',async(checkpointId)=>{
  const hasCheckpoint=checkpointId===chapter.id;
  globalThis.IS_REACT_ACT_ENVIRONMENT=true;
  retry.mockReset().mockReturnValue(false);
  explore.mockReset();
  const host=document.body.appendChild(document.createElement('div'));
  const root=createRoot(host);
  try {
    await act(async()=>{root.render(<StreetCareerGame onExit={()=>{}}/>);});
    const dialogPrototype=HTMLDialogElement.prototype;
    const methods={showModal:dialogPrototype.showModal,close:dialogPrototype.close};
    dialogPrototype.showModal=function(){this.open=true;};
    dialogPrototype.close=function(){this.open=false;};
    try {
      act(()=>{
        publish({
          ready:true,paused:true,assetErrors:[],body:{stamina:100},economy:{},objective:{title:'Stale objective'},
          state:{missionId:chapter.id,phase:'finished',message:'Time expired.',difficulty:'normal',elapsed:120,
            players:{local:{health:100,cash:0,armor:0,inventory:{},x:0,z:0,index:0,failed:true}}},
          profile:{active:checkpointId?{id:checkpointId}:null,completed:[]},
          settings:{walkingView:'shoulder'},actions:[]
        });
        openPanel('journal');
      });
      const result=host.querySelector('[aria-label="Mission result"]');
      expect(result).not.toBeNull();
      expect(result.textContent).toContain('Time expired.');
      expect(host.textContent).not.toContain('Stale objective');
      expect(host.querySelector('[aria-label="Career menu"]')).toBeNull();
      const checkpoints=[...result.querySelectorAll('button')].filter(button=>button.textContent.includes('RETRY CHECKPOINT'));
      expect(checkpoints).toHaveLength(hasCheckpoint?1:0);
      if(hasCheckpoint){
        act(()=>checkpoints[0].click());
        expect(retry).toHaveBeenCalledTimes(1);
        expect(result.isConnected).toBe(true);
        retry.mockReturnValue(true);
        act(()=>checkpoints[0].click());
        expect(host.querySelector('[aria-label="Mission result"]')).toBeNull();
        expect(explore).not.toHaveBeenCalled();
      } else {
        const free=[...result.querySelectorAll('button')].find(button=>button.textContent.includes('RETURN TO FREE ROAM'));
        act(()=>free.click());
        expect(explore).toHaveBeenCalledTimes(1);
        expect(retry).not.toHaveBeenCalled();
        expect(host.querySelector('[aria-label="Mission result"]')).toBeNull();
      }
    } finally {
      act(()=>root.unmount());
      for (const [name,method] of Object.entries(methods)) {
        if (method) dialogPrototype[name]=method;
        else delete dialogPrototype[name];
      }
    }
  } finally {
    act(()=>root.unmount());
    host.remove();
    delete globalThis.IS_REACT_ACT_ENVIRONMENT;
  }
});

it.each([false,true])('enters a hall on foot, preserving the right table on return (%s)',async(returning)=>{
  globalThis.IS_REACT_ACT_ENVIRONMENT=true;
  const place=CITY_VENUES.find(v=>v.id==='blloku');
  const index=returning?1:0;
  const entrance=returning ? place : clubDestination(place);
  const before=window.location.href;
  if(returning)window.history.replaceState(null,'',careerReturnRoute(place.id,place.games[index].slug));
  const host=document.body.appendChild(document.createElement('div'));
  const root=createRoot(host);
  localPlayer={x:entrance.x,z:entrance.z,speed:0,health:100,cash:0,armor:0,inventory:{}};
  const show=()=>act(()=>publish({
    ready:true,body:{stamina:100},economy:{},objective:{title:'Explore'},
    state:{elapsed:1,players:{local:localPlayer}},settings:{walkingView:'shoulder',drivingView:'chase'},
    radio:{station:'top-albania',status:'off',volume:.5},actions:[]
  }));
  try {
    await act(async()=>{root.render(<StreetCareerGame onExit={()=>{}}/>);});
    show();
    if(!returning){
      localPlayer.carId='sedan';show();
      expect(host.querySelector('.tsc-club-entry')).toBeNull();
      delete localPlayer.carId;show();
      const button=host.querySelector('.tsc-club-entry');
      expect(button.textContent).toContain(place.name);
      localPlayer.x+=100;
      await act(async()=>button.click());
      expect(host.querySelector('[data-table]')).toBeNull();
      localPlayer.x=entrance.x;
      await act(async()=>button.click());
    }
    const table=host.querySelector('[data-table]');
    expect(table?.dataset.table).toBe(place.games[index].slug);
    act(()=>table.click());
    expect(host.querySelector('[data-table]')).toBeNull();
    expect(host.querySelector('.tsc-phone-dialog')).toBeNull();
  } finally {
    act(()=>root.unmount());
    window.history.replaceState(null,'',before);
    localPlayer=undefined;
    host.remove();
    delete globalThis.IS_REACT_ACT_ENVIRONMENT;
  }
});

const marchNow = 7*720000;
const march = {
  serial:openCityEvents(marchNow,{}).find(e=>e.district===1).serial,name:'Piramida',phase:'riot',distance:14,canJoin:true,joined:false,
  kit:'chalk',health:78,stamina:32,rounds:0,progress:.45,near:false,
  ammo:{chalk:12,ink:16,nova:3,flare:6,bloom:5},
  target:{name:'Rally',id:'march-target-1',x:89,z:511},targetDistance:11
};

async function cityHud(run) {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT',true);
  const host=document.body.appendChild(document.createElement('div'));
  const root=createRoot(host);
  localPlayer={x:89,z:500,health:100,cash:0,armor:0,inventory:{}};
  const show=value=>act(()=>publish({
    ready:true,paused:game.paused,kitAvailable:true,playerWeaponsBlocked:value?.phase==='riot' && value.distance<=40,assetErrors:[],body:{stamina:100},economy:{},objective:{title:'Explore'},
    state:game.state,settings:{walkingView:'shoulder'},actions:[{id:'punch',label:'Punch',enabled:true,visible:true}],
    march:value
  }));
  const dialog=HTMLDialogElement.prototype;
  const original={showModal:dialog.showModal,close:dialog.close};
  dialog.showModal=function(){this.open=true;};
  dialog.close=function(){this.open=false;};
  try {
    await act(async()=>{root.render(<StreetCareerGame onExit={vi.fn()}/>);});
    Object.assign(game,{
      joinDistrict:vi.fn(()=>true),leaveDistrict:vi.fn(),marchInput:vi.fn(),
      selectMarchKit:vi.fn(),setDestination:vi.fn(),canSaveCity:true,
      profile:{city:{last:null,news:[],xp:0}}
    });
    await run(host,show,game);
  } finally {
    act(()=>root.unmount());
    host.remove();
    localPlayer=undefined;
    for(const [name,method] of Object.entries(original)){
      if(method)dialog[name]=method;
      else delete dialog[name];
    }
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  }
}

it('joins and leaves on the street with the same camera, joystick, inventory and active runtime',()=>cityHud(async(host,show,runtime)=>{
  const byLabel=label=>host.querySelector('[aria-label="'+label+'"]');
  const button=label=>act(()=>byLabel(label).click());
  const key=(code,type='keydown')=>act(()=>window.dispatchEvent(new KeyboardEvent(type,{code,bubbles:true})));
  const press=(el,id,type='pointerdown')=>{
    el.setPointerCapture??=vi.fn();
    const e=new MouseEvent(type,{bubbles:true,cancelable:true,clientX:50,clientY:10});
    Object.defineProperties(e,{pointerId:{value:id},pointerType:{value:'touch'}});
    act(()=>el.dispatchEvent(e));
  };
  show(march);
  const stick=host.querySelector('.tsc-stick'),camera=host.querySelector('.tsc-world');
  stick.getBoundingClientRect=()=>({left:0,top:0,width:100,height:100});
  press(stick,1);
  expect(byLabel('Punch')).toBeTruthy();
  button('Join Revolucion');
  expect(runtime.joinDistrict).toHaveBeenCalledWith(march.serial);
  const joined={...march,joined:true,canJoin:false};
  show(joined);
  expect(game).toBe(runtime);
  expect(host.querySelector('.tsc-world')).toBe(camera);
  expect(host.querySelectorAll('.tsc-reticle')).toHaveLength(1);
  expect(host.querySelector('.tsc-stick')).toBe(stick);
  expect(byLabel('Punch')).toBeNull();
  expect(byLabel('Manage carried gear')).toBeNull();
  expect(byLabel('Stamina').value).toBe(32);
  expect(byLabel('Health').value).toBe(78);
  expect(byLabel('Rally progress').value).toBe(.45);
  expect(host.querySelectorAll('[data-kit]')).toHaveLength(8);
  button('Route to rally point');
  expect(game.setDestination).toHaveBeenCalledWith(march.target);
  button('Llastiqe · 16');
  key('Digit3');
  expect(game.selectMarchKit.mock.calls).toEqual([['ink'],['nova']]);
  const guard=byLabel('Guard'),push=byLabel('Push');
  press(guard,2);
  key('KeyG');
  press(guard,2,'pointercancel');
  press(push,3);
  show({...joined,near:true});
  expect(byLabel('Rally')).toBe(push);
  press(push,3,'lostpointercapture');
  key('KeyG','keyup');
  expect(game.marchInput.mock.calls).toEqual([['guard',true],['action',true],['action',false],['guard',false]]);
  press(host.querySelector('[data-action="march-fire"]'),4);
  expect(input.touch).toMatchObject({y:1,fire:true});
  key('KeyT');
  button('Leave Revolucion');
  expect(game.leaveDistrict).toHaveBeenCalledOnce();
  show(march);
  expect(game.marchInput).toHaveBeenLastCalledWith('action',false);
  expect(input.touch).toMatchObject({y:1,fire:false});
  expect(byLabel('Punch')).toBeTruthy();
  expect(byLabel('Manage carried gear')).toBeNull();
  expect(byLabel('Use Revolucion gear')).toBeTruthy();
  expect(host.querySelector('.tsc-world')).toBe(camera);
  expect(game).toBe(runtime);
  key('KeyT');
  expect(game.marchInput).toHaveBeenCalledTimes(6);
}));


it('switches both rails with a second thumb during pursuit and Shift+sprint',()=>cityHud(async(host,show,runtime)=>{
  const touch=(selector,id,type='pointerdown',x=50)=>{
    const el=host.querySelector(selector);
    el.setPointerCapture??=vi.fn();
    const event=new MouseEvent(type,{bubbles:true,cancelable:true,detail:1,clientX:x,clientY:10});
    Object.defineProperties(event,{pointerId:{value:id},pointerType:{value:'touch'},isPrimary:{value:id===1}});
    act(()=>el.dispatchEvent(event));
  };
  const sprintKey=(code,key)=>act(()=>window.dispatchEvent(new KeyboardEvent('keydown',{
    code,key,bubbles:true,cancelable:true,shiftKey:true
  })));
  const player=runtime.state.players.local;
  player.arrest={phase:'pursuit'};
  player.inventory.ak47VolleyAttack={ammo:1,reserve:5};
  player.carriedSlots=['ak47VolleyAttack',null,null];
  runtime.carryWeapon=vi.fn(()=>true);
  runtime.action=vi.fn(()=>true);
  runtime.toggleStreetKit=vi.fn();
  show();
  host.querySelector('.tsc-stick').getBoundingClientRect=()=>({left:0,top:0,width:100,height:100});
  touch('.tsc-stick',1);
  touch('[aria-keyshortcuts="1"]',2);
  touch('[aria-keyshortcuts="1"]',2,'click');
  expect(runtime.action.mock.calls).toEqual([['equip:ak47VolleyAttack']]);
  touch('[aria-keyshortcuts="2"]',3);
  const item='[aria-label^="Assign "]';
  touch(item,4);
  touch(item,4,'pointerup',81);
  expect(runtime.carryWeapon).not.toHaveBeenCalled();
  touch(item,5);
  touch(item,5,'pointerup');
  expect(runtime.carryWeapon).toHaveBeenCalledWith(1,'ak47VolleyAttack');
  sprintKey('Digit1','!');
  expect(runtime.action).toHaveBeenCalledTimes(2);
  touch('[aria-label="Use Revolucion gear"]',6);
  expect(runtime.toggleStreetKit).toHaveBeenCalledOnce();
  show({...march,joined:true,ammo:{...march.ammo,staff:0,bat:0}});
  touch('[data-kit="ink"]',7);
  touch('[data-kit="ink"]',7,'click');
  touch('[aria-label="Bisht lopate · Merr"]',8);
  touch('[aria-label="Shkop bejsbolli · Merr"]',9);
  expect(input.touch.y).toBe(1);
  show({...march,joined:true,ammo:{...march.ammo,staff:1,bat:1}});
  expect(host.querySelector('[aria-label="Bisht lopate · ∞"]')).toBeTruthy();
  touch('.tsc-stick',1,'pointerup');
  sprintKey('ShiftLeft','Shift');
  sprintKey('KeyW','W');
  sprintKey('Digit7','&');
  sprintKey('Digit8','*');
  expect(runtime.selectMarchKit.mock.calls).toEqual([['ink'],['staff'],['bat'],['staff'],['bat']]);
  expect(input.readStreet(0,0,false)).toMatchObject({y:1,fast:true});
}));

it('routes to the approaching end of a march and displays the same distance',()=>cityHud(async(host,show,runtime)=>{
  vi.spyOn(Date,'now').mockReturnValue(marchNow);
  const arrival=toWorld(1,{x:0,z:-72});
  Object.assign(runtime.state.players.local,toWorld(1,{x:0,z:-94.5}));
  show(undefined);
  act(()=>host.querySelector('[aria-label="Open game phone"]').click());
  act(()=>host.querySelector('.tl-launch').click());
  const route=host.querySelector('[aria-label="Route to Revolucion"]');
  expect(route.textContent).toContain('23 m');
  act(()=>route.click());
  const [goal]=runtime.setDestination.mock.calls.at(-1);
  expect(goal).toMatchObject({id:'march-1',name:'Piramida'});
  expect(goal.x).toBeCloseTo(arrival.x);
  expect(goal.z).toBeCloseTo(arrival.z);
  expect(runtime.paused).toBe(false);
}));

it('routes via Tirana Live and resumes the same Career after joining, without reopening on an expired event',()=>cityHud(async(host,show,runtime)=>{
  vi.spyOn(Date,'now').mockReturnValue(marchNow);
  const byLabel=label=>host.querySelector('[aria-label="'+label+'"]');
  const phone=()=>{
    act(()=>byLabel('Open game phone').click());
    act(()=>host.querySelector('.tl-launch').click());
    expect(host.querySelector('.tl')).toBeTruthy();
    expect(runtime.paused).toBe(true);
  };
  show(undefined);
  phone();
  for(const site of openCityEvents(marchNow,{})) expect(host.querySelector('.tl').textContent).toContain(site.name);
  act(()=>byLabel('Route to Revolucion').click());
  expect(game.setDestination).toHaveBeenCalledWith({id:'march-1',x:89,z:500,name:'Piramida'});
  expect(runtime.paused).toBe(false);
  show(march);
  phone();
  runtime.joinDistrict.mockReturnValueOnce(false);
  act(()=>byLabel('Join Revolucion').click());
  expect(runtime.paused).toBe(true);
  expect(host.querySelector('.tl [role="alert"]')).toBeTruthy();
  act(()=>byLabel('Join Revolucion').click());
  expect(runtime.joinDistrict).toHaveBeenCalledWith(march.serial);
  expect(runtime.paused).toBe(false);
  expect(host.querySelector('.tsc-phone-dialog')).toBeNull();
  expect(game).toBe(runtime);
  show({...march,joined:true,canJoin:false});
  phone();
  act(()=>byLabel('Leave Revolucion').click());
  expect(runtime.leaveDistrict).toHaveBeenCalledOnce();
  expect(runtime.paused).toBe(false);
  expect(game).toBe(runtime);
}));

it('isolates a broken Tirana Live panel, retries and returns to the still-mounted street',()=>cityHud(async(host,show,runtime)=>{
  vi.spyOn(console,'error').mockImplementation(()=>{});
  vi.spyOn(Date,'now').mockReturnValue(marchNow);
  const dispose=vi.spyOn(runtime,'dispose');
  show(march);
  let fail=true;
  Object.defineProperty(runtime.profile.city,'news',{get(){
    if(fail)throw new Error('Unable to preload CSS for /assets/VenuePanel-2b92aebb.css');
    return [];
  }});
  const open=()=>{
    act(()=>host.querySelector('[aria-label="Open game phone"]').click());
    act(()=>host.querySelector('.tl-launch').click());
    expect(host.querySelector('.tsc-app-recovery').textContent).toContain('Tirana Live');
    expect(runtime.paused).toBe(true);
  };
  const button=label=>act(()=>[...host.querySelectorAll('.tsc-app-recovery button')].find(b=>b.textContent===label).click());
  open();
  fail=false;
  button('Retry');
  expect(host.querySelector('.tl')).toBeTruthy();
  act(()=>host.querySelector('[aria-label="Close game phone"]').click());
  expect(runtime.paused).toBe(false);
  fail=true;
  open();
  button('Back to city');
  expect(host.querySelector('.tsc-phone-dialog')).toBeNull();
  expect(runtime.paused).toBe(false);
  expect(game).toBe(runtime);
  expect(dispose).not.toHaveBeenCalled();
}));

it('retries a rejected lazy city module once per user request and keeps the loaded panel on updates',async()=>{
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT',true);
  vi.spyOn(console,'error').mockImplementation(()=>{});
  const host=document.body.appendChild(document.createElement('div'));
  const root=createRoot(host);
  const load=vi.fn().mockRejectedValueOnce(new Error('Failed to fetch dynamically imported module'))
    .mockResolvedValue({default:({name})=><p>{name}</p>});
  const Panel=retryableApp(load);
  const render=name=>act(async()=>{root.render(<CityAppBoundary name="Game hall" onBack={vi.fn()}>
    <Panel name={name} pending="Loading"/>
  </CityAppBoundary>);});
  try {
    await render('Blloku');
    expect(load).toHaveBeenCalledOnce();
    expect(host.querySelector('[role="alert"]')).toBeTruthy();
    await act(async()=>host.querySelector('button').click());
    expect(host.textContent).toBe('Blloku');
    await render('Piramida');
    expect(load).toHaveBeenCalledTimes(2);
    expect(host.textContent).toBe('Piramida');
  } finally {
    act(()=>root.unmount());
    host.remove();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  }
});

it('ends a held guard on WebView backgrounding even without a pointer release',()=>cityHud(async(host,show,runtime)=>{
  show({...march,joined:true,canJoin:false});
  const guard=host.querySelector('[aria-label="Guard"]');
  act(()=>guard.click());
  expect(guard.getAttribute('aria-pressed')).toBe('true');
  act(()=>window.dispatchEvent(new Event('pagehide')));
  expect(guard.getAttribute('aria-pressed')).toBe('false');
  expect(runtime.marchInput.mock.calls).toEqual([['guard',true],['guard',false]]);
}));

it('keeps a nearby hall accessible to passers-by during a march',()=>cityHud(async(host,show,runtime)=>{
  const place=CITY_VENUES.find(v=>v.id==='blloku');
  const {x,z}=clubDestination(place);
  Object.assign(runtime.state.players.local,{x,z});
  show(march);
  const hall=()=>host.querySelector('[aria-label="Enter '+place.name+'"]');
  expect(hall()).toBeTruthy();
  expect(host.querySelector('[aria-label="Join Revolucion"]')).toBeTruthy();
  show({...march,joined:true});
  expect(hall()).toBeNull();
  show(march);
  await act(async()=>hall().click());
  expect(host.querySelector('[data-table]')?.dataset.table).toBe(place.games[0].slug);
  expect(runtime.joinDistrict).not.toHaveBeenCalled();
}));

it('swaps the free-roam bag and Revolucion rail without opening a mission, pausing or hiding movement',async()=>{
  globalThis.IS_REACT_ACT_ENVIRONMENT=true;
  const host=document.body.appendChild(document.createElement('div'));
  const root=createRoot(host);
  localPlayer={x:1800,z:600,speed:0,index:0,health:100,cash:0,armor:0,inventory:{}};
  const show=(streetBag,missionId)=>act(()=>publish({
    ready:true,body:{stamina:100},economy:{},objective:{title:'Explore'},kitAvailable:true,streetBag,
    state:{missionId,elapsed:1,players:{local:localPlayer}},settings:{walkingView:'shoulder'},actions:[]
  }));
  try {
    await act(async()=>{root.render(<StreetCareerGame onExit={()=>{}}/>);});
    game.toggleStreetKit=vi.fn();
    game.carryWeapon=vi.fn(()=>true);
    game.selectMarchKit=vi.fn();
    show();
    const stick=host.querySelector('.tsc-stick');
    expect(stick).toBeTruthy();
    act(()=>host.querySelector('[aria-label="Use Revolucion gear"]').click());
    expect(game.toggleStreetKit).toHaveBeenCalledTimes(1);
    show({kit:'chalk',ammo:{chalk:6,ink:5,flare:2,nova:3,bloom:1},busy:false});
    expect(host.querySelector('.tsc-stick')).toBe(stick);
    expect(host.querySelectorAll('button[data-kit]')).toHaveLength(8);
    expect(host.querySelector('[data-action="march-fire"]')).toBeTruthy();
    expect(host.querySelector('[aria-label="Leave Revolucion"]')).toBeNull();
    act(()=>host.querySelector('[data-kit="nova"]').click());
    expect(game.selectMarchKit).toHaveBeenCalledWith('nova');
    act(()=>window.dispatchEvent(new KeyboardEvent('keydown',{code:'Digit4'})));
    expect(game.selectMarchKit).toHaveBeenLastCalledWith('flare');
    act(()=>host.querySelector('[aria-label="Return to Career gear"]').click());
    expect(game.toggleStreetKit).toHaveBeenCalledTimes(2);
    localPlayer.inventory.ak47VolleyAttack={ammo:17,reserve:30};
    localPlayer.carriedSlots=['ak47VolleyAttack',null,null];
    show();
    const bag=host.querySelector('[aria-label="Manage carried gear"]');
    expect(bag).toBeTruthy();
    expect(host.querySelector('[aria-label="Use Revolucion gear"]')).toBeTruthy();
    act(()=>window.dispatchEvent(new KeyboardEvent('keydown',{code:'Digit1'})));
    expect(action).toHaveBeenLastCalledWith('equip:ak47VolleyAttack');
    act(()=>bag.click());
    act(()=>host.querySelector('[aria-label="Slot to replace"] button:nth-child(2)').click());
    act(()=>host.querySelector('[aria-label^="Assign Adaptive Combat Rifle"]').click());
    expect(game.carryWeapon).toHaveBeenCalledWith(1,'adaptiveCombatRifleAttack');
    show({kit:'ink',ammo:{chalk:6,ink:5,flare:2,nova:3,bloom:1},busy:false},chapter.id);
    expect(host.querySelectorAll('button[data-kit]')).toHaveLength(8);
    expect(host.querySelector('[data-action="march-fire"]')).toBeTruthy();
    expect(game.paused).toBe(false);
  } finally {
    act(()=>root.unmount());
    host.remove();
    delete globalThis.IS_REACT_ACT_ENVIRONMENT;
  }
});

it('hides item controls only for the duration of an escort without removing Leave',()=>cityHud(async(host,show)=>{
  show({...march,joined:true,escorted:true,canJoin:false,hint:'Escorted to the van'});
  expect(host.textContent).toContain('Escorted to the van');
  expect(host.querySelector('[aria-label="Leave Revolucion"]')).toBeTruthy();
  expect(host.querySelector('[data-action="march-fire"],[data-kit]')).toBeNull();
  show({...march,joined:true,escorted:false,canJoin:false});
  expect(host.querySelector('[data-action="march-fire"]')).toBeTruthy();
  expect(host.querySelectorAll('[data-kit]')).toHaveLength(8);
}));


it('presents contextual subtitles without restoring the manual FOL control',async()=>{
  globalThis.IS_REACT_ACT_ENVIRONMENT=true;
  const host=document.body.appendChild(document.createElement('div')),root=createRoot(host);
  const show=(caption,notice)=>act(()=>publish({ready:true,paused:false,body:{stamina:100},economy:{},objective:{title:'Explore'},
    state:{elapsed:1,players:{local:{health:100,cash:0,armor:0,inventory:{},x:0,z:0}}},settings:{walkingView:'shoulder'},actions:[],
    civicDialogue:caption,officerNotice:notice}));
  try{
    await act(async()=>root.render(<StreetCareerGame onExit={()=>{}}/>));
    show({speaker:'Turi',text:'Mirëmëngjes!',voiced:true});
    expect(host.querySelector('[aria-label="Turi: say hello"]')).toBeNull();
    expect(host.querySelector('[aria-label="Fictional character dialogue"]').textContent).toContain('Mirëmëngjes!');
    show({speaker:'Turi',text:'Mirëmëngjes!',voiced:true},{speaker:'Efektivi · megafon',text:'Ju lutem, largohuni.',voiced:true});
    expect(host.querySelector('[aria-label="Fictional character dialogue"]')).toBeNull();
    expect(host.querySelector('[aria-label="Fictional officer announcement"]').textContent).toContain('largohuni');
    show(undefined,undefined);expect(host.querySelector('[aria-label="Fictional officer announcement"]')).toBeNull();
  }finally{act(()=>root.unmount());host.remove();delete globalThis.IS_REACT_ACT_ENVIRONMENT;}
});
