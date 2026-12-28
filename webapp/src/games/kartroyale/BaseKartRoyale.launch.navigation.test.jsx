import React,{act} from 'react';
import {createRoot} from 'react-dom/client';
import {expect,it,vi} from 'vitest';
const harness=vi.hoisted(()=>({makeTrack:vi.fn(),game:null}));
const atlas=vi.hoisted(()=>({load:vi.fn(),render:vi.fn(()=>null)}));
vi.mock('../tiranastreets/map/CityMap',()=>{
 atlas.load();
 return {CityMap:atlas.render};
});
vi.mock('./simulation.mjs',async importOriginal=>{
 const actual=await importOriginal();harness.makeTrack.mockImplementation(actual.makeTrack);
 return {...actual,makeTrack:harness.makeTrack};
});
vi.mock('./renderer',()=>({KartRenderer:class{
 constructor(_host,onFrame,onFinish){harness.game=this;this.input={};this.combatInput={reload:false};this.onFrame=onFrame;this.onFinish=onFinish;}
 load=vi.fn(async()=>{});setColor=vi.fn();setKart=vi.fn();setQuality=vi.fn();setRoadWeather=vi.fn();setCameraMode=vi.fn();
 setDrivingLine=vi.fn();setRearView=vi.fn();playLocalReplay=vi.fn(()=>true);stopLocalReplay=vi.fn();
 startSectorPractice=vi.fn(()=>true);endSectorPractice=vi.fn();
 networkInput=vi.fn(()=>this.input);networkState=vi.fn();showGarage=vi.fn();startLocal=vi.fn();startTiranaCup=vi.fn();enableGridLaunch=vi.fn();enableRivalRun=vi.fn();followCircuitPace=vi.fn();enableLapGhost=vi.fn();startCaptainDuel=vi.fn();startFirstBattleCareer=vi.fn();startDriftBattleCareer=vi.fn();startCombatRace=vi.fn();queueRecovery=vi.fn();queueCombatReload=vi.fn();queueCombatPulse=vi.fn();pause=vi.fn();clearInput=vi.fn(()=>{this.input={};this.combatInput={reload:false};});destroy=vi.fn();
}}));
vi.mock('./audio',()=>({KartAudio:class{unlock(){}update(){}silence(){}beep(){}destroy(){}setMuted(){}}}));
import BaseKartRoyale from './BaseKartRoyale';
import {TRACKS} from './simulation.mjs';
const firstTrack=TRACKS[0].id;
globalThis.IS_REACT_ACT_ENVIRONMENT=true;

it('imports the garage without eagerly constructing all circuit minimaps',()=>{
 expect(harness.makeTrack).not.toHaveBeenCalled();
});
it('opens the real garage, prepares only the shown circuit and starts an AI race',async()=>{
 localStorage.clear();const host=document.createElement('div');document.body.append(host);const root=createRoot(host);
 try{
  await act(async()=>root.render(<BaseKartRoyale/>));
  expect(host.querySelector('.kr-lobby')).not.toBeNull();
  expect(new Set(harness.makeTrack.mock.calls.map(([id])=>id))).toEqual(new Set([firstTrack]));
  expect(host.textContent).not.toContain('FREE ROAM');
  expect(host.querySelector('#kr-roam-start')).toBeNull();
  expect(host.querySelector('.kr-difficulty')).toBeNull();
  expect(host.textContent).not.toContain('AI LEVEL');
  const launch=host.querySelector('button.kr-start');
  expect(launch).toBeTruthy();expect(launch.disabled).toBe(false);
  await act(async()=>launch.click());
  expect(harness.game.startLocal).toHaveBeenCalledWith(firstTrack,'pro',false);
  expect(harness.game.enableGridLaunch).toHaveBeenCalledOnce();
  expect(harness.game.enableLapGhost).not.toHaveBeenCalled();
  expect(host.querySelector('.kart-item')).not.toBeNull();
 }finally{await act(async()=>root.unmount());host.remove();}
 expect(harness.game.destroy).toHaveBeenCalledOnce();
});

it('opens the selected circuit on demand and keeps the kart and pause menu intact on dismissal',async()=>{
 localStorage.clear();
 const host=document.body.appendChild(document.createElement('div')),root=createRoot(host);
 const prototype=HTMLDialogElement.prototype;
 const original={showModal:prototype.showModal,close:prototype.close};
 prototype.showModal=function(){this.open=true;};
 prototype.close=function(){this.open=false;};
 const click=selector=>act(async()=>host.querySelector(selector).click());
 const dialog=()=>document.querySelector('dialog.kr-atlas-dialog');
 const map=()=>atlas.render.mock.lastCall[0];
 try {
  await act(async()=>root.render(<BaseKartRoyale/>));
  await click('[aria-label="Next circuit"]');
  const track=harness.makeTrack(TRACKS[1].id);
  expect(atlas.load).not.toHaveBeenCalled();
  await click('button.kr-track-mini');
  expect(dialog().open).toBe(true);
  expect(dialog().querySelector('h2').textContent).toBe(track.name);
  expect(map().fitRouteOnOpen).toBe(true);
  expect(map().player).toBeUndefined();
  expect(map().route).toEqual([...track.points,track.points[0]]);
  await act(async()=>dialog().querySelector('header button').click());
  expect(dialog()).toBeNull();
  atlas.render.mockClear();
  await click('button.kr-start');
  expect(harness.game.startLocal).toHaveBeenCalledWith(track.id,'pro',false);
  const me={id:'me',x:22,z:35,index:0,lap:1,nextGate:1,speed:0,yaw:Math.PI};
  const frame={track,playerId:me.id,racers:[{...me,id:'rival',x:0},me],time:1,
    lap:1,position:2,lapTime:1,speed:0,boost:24,slipstream:0,driftCharge:0};
  await act(async()=>harness.game.onFrame(frame));
  await click('[aria-label="Pause menu"]');
  expect(harness.game.pause).toHaveBeenLastCalledWith(true);
  expect(atlas.render).not.toHaveBeenCalled();
  await click('[aria-label="Open city atlas"]');
  expect(map().player).toEqual({x:22,z:35,heading:0});
  const route=map().route;
  await act(async()=>harness.game.onFrame({...frame,racers:[{...me,x:42,yaw:Math.PI/2}]}));
  expect(map().route).toBe(route);
  expect(map().player).toEqual({x:42,z:35,heading:-Math.PI/2});
  await act(async()=>{
    dialog().dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true}));
    dialog().dispatchEvent(new Event('cancel',{cancelable:true}));
  });
  expect(dialog()).toBeNull();
  expect(host.querySelector('[aria-label="Pause menu"][role="dialog"]')).toBeTruthy();
  expect(harness.game.pause).toHaveBeenLastCalledWith(true);
  await click('.kr-modal .kr-start');
  expect(harness.game.pause).toHaveBeenLastCalledWith(false);
  expect(atlas.load).toHaveBeenCalledOnce();
 }finally{
  await act(async()=>root.unmount());host.remove();localStorage.clear();
  Object.assign(prototype,original);
 }
});

async function clickText(host,text) {
 const button=[...host.querySelectorAll('button')].find(b=>b.textContent.trim()===text);
 expect(button).toBeTruthy();
 await act(async()=>button.click());
}
function testSocket() {
 const listeners=new Map();
 const socket={connected:true,on:vi.fn((event,handler)=>listeners.set(event,handler)),off:vi.fn(),timeout:vi.fn(),emit:vi.fn()};
 socket.timeout.mockReturnValue(socket);
 socket.emit.mockImplementation((event,payload,ack)=>{
  if(!ack)return;
  if(event==='kart:create'||event==='kart:quick') {
   const state={code:'ABCDEF',hostId:'you',trackId:payload.trackId,raceFormat:payload.raceFormat,cupIndex:payload.raceFormat==='championship'?payload.cupIndex:null,public:event==='kart:quick',status:'waiting',players:[{id:'you',name:'Racer',ready:false,connected:true}],racers:[],elapsed:0,startsAt:0,serverNow:0,results:[],tableId:null};
   ack(null,{ok:true,code:state.code,playerId:'you',token:'token',state});
  }else ack(null,{ok:true});
 });
 return socket;
}

it('offers only normal racing under AI and multiplayer with no retired entrypoints',async()=>{
 localStorage.clear();const host=document.createElement('div');document.body.append(host);const root=createRoot(host);
 try {
  await act(async()=>root.render(<BaseKartRoyale/>));
  expect([...host.querySelectorAll('.kr-mode b')].map(el=>el.textContent)).toEqual(['VS AI','MULTIPLAYER']);
  expect(host.querySelector('[aria-label="Racing activity"]')).toBeNull();
  expect(host.querySelector('.kr-cups')).toBeNull();
  for(const label of ['Career', 'Combat race', 'Time trial', 'CITY JOBS & ACTION MISSIONS'])expect(host.textContent).not.toContain(label);
  await act(async()=>host.querySelector('.kr-start').click());
  expect(harness.game.startLocal).toHaveBeenCalledWith(firstTrack,'pro',false);
  expect(harness.game.startCombatRace).not.toHaveBeenCalled();
 }finally{await act(async()=>root.unmount());host.remove();}
});

it('creates a standard free room and retains the selected circuit',async()=>{
 sessionStorage.clear();const socket=testSocket();const host=document.createElement('div');document.body.append(host);const root=createRoot(host);
 try {
  await act(async()=>root.render(<BaseKartRoyale getSocket={async()=>socket}/>));
  await act(async()=>[...host.querySelectorAll('.kr-mode')].find(b=>b.textContent.includes('MULTIPLAYER')).click());
  await clickText(host,'Create room');
  expect(socket.emit).toHaveBeenCalledWith('kart:create',expect.objectContaining({raceFormat:'race',trackId:firstTrack}),expect.any(Function));
  expect(host.textContent).toContain('ABCDEF');
  expect(host.querySelector('[aria-label="Racing activity"]')).toBeNull();
 }finally{await act(async()=>root.unmount());host.remove();sessionStorage.clear();}
});

it('lets standard multiplayer select free rooms or the existing TPG lobby',async()=>{
 sessionStorage.clear();const socket=testSocket();const host=document.createElement('div');document.body.append(host);const root=createRoot(host);
 try {
  await act(async()=>root.render(<BaseKartRoyale getSocket={async()=>socket} renderOnlineLobby={()=> <div data-testid="paid-lobby">PAID MATCHMAKING</div>}/>));
  await act(async()=>[...host.querySelectorAll('.kr-mode')].find(b=>b.textContent.includes('MULTIPLAYER')).click());
  await clickText(host,'FREE ROOMS');
  expect(host.querySelector('[data-testid="paid-lobby"]')).toBeNull();
  expect(host.textContent).toContain('Create room');
  await clickText(host,'TPG RACES');
  expect(host.querySelector('[data-testid="paid-lobby"]')).not.toBeNull();
  expect(host.textContent).not.toContain('Create room');
 }finally{await act(async()=>root.unmount());host.remove();sessionStorage.clear();}
});

it('blocks career while room creation is pending or a multiplayer seat is active',async()=>{
 sessionStorage.clear();const socket=testSocket(),onCareer=vi.fn();let completeCreate;
 const original=socket.emit.getMockImplementation();
 socket.emit.mockImplementation((event,payload,ack)=>{
  if(event==='kart:create'){completeCreate=()=>original(event,payload,ack);return;}
  return original(event,payload,ack);
 });
 const host=document.createElement('div');document.body.append(host);const root=createRoot(host);
 const career=()=>[...host.querySelectorAll('button')].find(b=>b.textContent.includes('CAREER ·'));
 try{
  await act(async()=>root.render(<BaseKartRoyale getSocket={async()=>socket} onCareer={onCareer}/>));
  expect(career().disabled).toBe(false);
  await act(async()=>[...host.querySelectorAll('.kr-mode')].find(b=>b.textContent.includes('MULTIPLAYER')).click());
  await clickText(host,'Create room');
  expect(completeCreate).toBeTypeOf('function');expect(career().disabled).toBe(true);
  await act(async()=>career().click());expect(onCareer).not.toHaveBeenCalled();
  await act(async()=>completeCreate());
  expect(host.textContent).toContain('ABCDEF');expect(career().disabled).toBe(true);
  await act(async()=>career().click());expect(onCareer).not.toHaveBeenCalled();
  await clickText(host,'Leave');expect(career().disabled).toBe(false);
  await act(async()=>career().click());expect(onCareer).toHaveBeenCalledOnce();
  expect(sessionStorage.getItem('kartroyale.session')).toBeNull();
 }finally{await act(async()=>root.unmount());host.remove();sessionStorage.clear();}
});


function captainLaunch(host) {
 return [...host.querySelectorAll('.kr-captain-launch')].find(b=>b.textContent.includes('ALI DEMI CAPTAIN DUEL')) ?? null;
}

it('launches and rematches an opt-in Captain duel without overwriting existing progress',async()=>{
 localStorage.clear();sessionStorage.clear();
 const host=document.createElement('div');document.body.append(host);const root=createRoot(host);
 try{
  await act(async()=>root.render(<BaseKartRoyale/>));
  expect(host.querySelector('.kr-difficulty')).toBeNull();
  const route=host.querySelector('.kr-track-selector h3').textContent;
  const snapshot=()=>({...localStorage});
  const before=snapshot();
  const duel=captainLaunch(host);
  expect(duel).not.toBeNull();expect(duel.disabled).toBe(false);
  await act(async()=>duel.click());
  expect(harness.game.startCaptainDuel).toHaveBeenCalledWith(firstTrack,'pro');
  expect(host.querySelector('.rr-place small').textContent).toBe('CAPTAIN DUEL');
  expect(host.querySelector('.rr-place span').textContent).toContain('/2');
  await act(async()=>harness.game.onFinish({
    captainDuel:true,online:false,elapsed:95,trackId:firstTrack,playerId:'you',
    racers:[{id:'you',name:'You',finished:true,finishTime:95},{id:'captain-ali-demi',name:'Ali Demi Captain',ai:true,finished:false,lap:3}]
  }));
  expect(host.textContent).toContain('CAPTAIN BEATEN.');
  expect(host.textContent).toContain(route);
  expect(host.textContent).toContain('No credits, stakes or career record.');
  expect(snapshot()).toEqual(before);
  await clickText(host,'REMATCH CAPTAIN');
  expect(harness.game.startCaptainDuel).toHaveBeenCalledTimes(2);
  expect(harness.game.startCaptainDuel).toHaveBeenLastCalledWith(firstTrack,'pro');
  expect(sessionStorage.length).toBe(0);
 }finally{await act(async()=>root.unmount());host.remove();}
});

it('hides Captain practice while the multiplayer garage is selected',async()=>{
 const host=document.createElement('div');document.body.append(host);const root=createRoot(host);
 try{
  await act(async()=>root.render(<BaseKartRoyale getSocket={async()=>testSocket()}/>));
  expect(captainLaunch(host)).not.toBeNull();
  await act(async()=>[...host.querySelectorAll('.kr-mode')].find(b=>b.textContent.includes('MULTIPLAYER')).click());
  expect(captainLaunch(host)).toBeNull();
  await clickText(host,'Create room');
  expect(harness.game.startCaptainDuel).not.toHaveBeenCalled();
 }finally{await act(async()=>root.unmount());host.remove();sessionStorage.clear();}
});

it('opens only the fixed Brryli Battle event and awards local XP once without altering regular or online progress',async()=>{
 localStorage.clear();sessionStorage.clear();
 const host=document.createElement('div');document.body.append(host);const root=createRoot(host);
 const key='tonplaygram.kartroyale.battle-career.v1';
 const result={battleCareerMission:'ali-demi-01',online:false,elapsed:95,trackId:'tirana-brryli',playerId:'you',racers:[
  {id:'you',name:'You',finished:true,finishTime:95,lap:4,lapTimes:[32,31,32]},
  ...Array.from({length:5},(_,i)=>({id:`ai-${i+1}`,name:`Rival ${i+1}`,ai:true,finished:false,lap:3}))
 ]};
 try{
  await act(async()=>root.render(<BaseKartRoyale/>));
  const before={...localStorage};
  await act(async()=>host.querySelector('.kr-battle-launch').click());
  expect(harness.game.startFirstBattleCareer).toHaveBeenCalledWith('pro');
  expect(harness.game.startLocal).not.toHaveBeenCalled();
  expect(host.querySelector('.rr-place small').textContent).toBe('BATTLE CAREER');
  await act(async()=>harness.game.onFinish({...result,trackId:firstTrack}));
  expect({...localStorage}).toEqual(before);
  await clickText(host,'RETRY BATTLE');
  await act(async()=>harness.game.onFinish(result));
  expect(host.textContent).toContain('+350 Battle XP saved on this device.');
  const {[key]:battle,...ordinary}={...localStorage};
  expect(JSON.parse(battle)).toMatchObject({completedMissionIds:['ali-demi-01'],xp:350});
  expect(ordinary).toEqual(before);
  await clickText(host,'RETRY BATTLE');
  await act(async()=>harness.game.onFinish(result));
  expect(host.textContent).toContain('Replays do not award extra XP.');
  expect(localStorage.getItem(key)).toBe(battle);
  expect(sessionStorage.length).toBe(0);
 }finally{await act(async()=>root.unmount());host.remove();}
});

it('locks Kthesa te ura until Vija e parë, persists drift XP once, and replays the same event',async()=>{
 localStorage.clear();sessionStorage.clear();
 const key='tonplaygram.kartroyale.battle-career.v1';
 const host=document.createElement('div');document.body.append(host);let root=createRoot(host);
 try{
  await act(async()=>root.render(<BaseKartRoyale/>));
  expect(host.querySelector('.kr-battle-drift-launch').disabled).toBe(true);
  await act(async()=>root.unmount());
  localStorage.setItem(key,JSON.stringify({version:1,completedMissionIds:['ali-demi-01'],xp:350}));
  root=createRoot(host);
  await act(async()=>root.render(<BaseKartRoyale/>));
  const snapshot={...localStorage};
  const drift=host.querySelector('.kr-battle-drift-launch');
  expect(drift.disabled).toBe(false);
  await act(async()=>drift.click());
  expect(harness.game.startDriftBattleCareer).toHaveBeenCalledWith('pro');
  expect(host.querySelector('.rr-place small').textContent).toContain('DRIFT 0/200');
  const track={id:'tirana-brryli',name:'Brryli',width:10,length:400,x:50,z:50,center:{x:50,z:50},
    points:[{x:0,z:0},{x:0,z:100},{x:100,z:100},{x:100,z:0}]};
  const player={id:'you',x:0,z:81,index:0,lap:1,nextGate:1,speed:7,yaw:0,velocityYaw:0};
  const frame={track,playerId:'you',racers:[player],time:1,speed:7,lap:1,position:1,lapTime:1,boost:0,slipstream:0,driftCharge:0};
  await act(async()=>harness.game.onFrame({...frame,countdown:3}));
  expect(host.querySelector('.rr-countdown').textContent).toContain('29+ km/h');
  for(const [points,hint,expected] of [[0,'29+ KM/H','29+ KM/H'],[182,'SCORING','SCORING'],[200,'SCORING','FINISH LAPS']]){
    await act(async()=>harness.game.onFrame({...frame,time:points+2,battleDriftPoints:points,battleDriftHint:hint}));
    expect(host.querySelector('.rr-drift-hint').textContent).toBe(expected);
    expect(host.querySelector('.rr-place small').textContent).toContain(`DRIFT ${points}/200`);
  }
  expect({...localStorage}).toEqual(snapshot);
  const result={battleCareerMission:'ali-demi-02',battleDriftPoints:240,online:false,elapsed:157,trackId:'tirana-brryli',playerId:'you',
    racers:[{id:'you',name:'You',finished:true,finishTime:156.9,lap:4,lapTimes:[54,52,50.9]}]};
  await act(async()=>harness.game.onFinish({...result,battleDriftPoints:199}));
  expect(localStorage.getItem(key)).toBe(snapshot[key]);
  await clickText(host,'RETRY BATTLE');
  await act(async()=>harness.game.onFinish(result));
  expect(host.textContent).toContain('+375 Battle XP saved on this device.');
  const {[key]:battle,...regular}={...localStorage};
  const {[key]:_old,...oldRegular}=snapshot;
  expect(regular).toEqual(oldRegular);
  expect(JSON.parse(battle)).toMatchObject({completedMissionIds:['ali-demi-01','ali-demi-02'],xp:725});
  await clickText(host,'RETRY BATTLE');
  await act(async()=>harness.game.onFinish(result));
  expect(localStorage.getItem(key)).toBe(battle);
  expect(sessionStorage.length).toBe(0);
 }finally{await act(async()=>root.unmount());host.remove();localStorage.clear();}
});

it('filters the local circuits without accents, starts the chosen wet race, and keeps marks off the dry card',async()=>{
 localStorage.clear();
 const host=document.createElement('div');document.body.append(host);const root=createRoot(host);
 try {
  await act(async()=>root.render(<BaseKartRoyale/>));
  const click=selector=>act(async()=>host.querySelector(selector).click());
  await click('[aria-label="Browse circuits"]');
  const search=host.querySelector('[aria-label="Find a circuit"]');
  await act(async()=>{
   Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(search,'rruga e kavajes');
   search.dispatchEvent(new Event('input',{bubbles:true}));
  });
  const matches=host.querySelectorAll('.rr-circuit-list button');
  expect(matches.length).toBeGreaterThan(0);expect(matches.length).toBeLessThan(TRACKS.length);
  await act(async()=>matches[0].click());
  expect(host.querySelector('.kr-modal')).toBeNull();
  await click('[aria-label="Rain on asphalt"]');
  expect(harness.game.setRoadWeather).toHaveBeenLastCalledWith('rain');
  await click('.rr-local-launch');
  expect(harness.game.startLocal).toHaveBeenCalledWith('tirana-kavaja-center','pro',false);
  const lap={valid:true,clean:true,time:40,sectors:[10,10,10,10]};
  const telemetry={completed:3,laps:[lap,lap,lap],bestLap:40,topSpeed:31,driftDistance:4,draftSeconds:0};
  const result={trackId:'tirana-kavaja-center',playerId:'me',elapsed:121,racers:[{id:'me',name:'Me',finishTime:121,finished:true,telemetry}]};
  await act(async()=>harness.game.onFinish(result));
  expect(host.querySelector('.rr-lap-review tbody').rows.length).toBe(3);
  await clickText(host,'BACK TO GARAGE');
  expect(host.querySelector('.rr-circuit-tools [aria-label="3 of 3 marks"]')).not.toBeNull();
  await click('[aria-label="Rain on asphalt"]');
  expect(host.querySelector('.rr-circuit-tools [aria-label="0 of 3 marks"]')).not.toBeNull();
 }finally{await act(async()=>root.unmount());host.remove();localStorage.clear();}
});

it('shows the current kart above rivals, a turn cue and a one-shot recovery control',async()=>{
 localStorage.clear();const host=document.createElement('div');document.body.append(host);const root=createRoot(host);
 try{
  await act(async()=>root.render(<BaseKartRoyale/>));
  await act(async()=>host.querySelector('button.kr-start').click());
  const track={id:firstTrack,name:'Test',width:10,length:400,x:50,z:50,center:{x:50,z:50},
    points:[{x:0,z:0},{x:0,z:100},{x:100,z:100},{x:100,z:0}]};
  const me={id:'me',x:0,z:81,index:0,lap:1,nextGate:1,speed:37,yaw:0,velocityYaw:0,recoveryAt:-10};
  const frame={track,playerId:'me',time:10,racers:[me,{...me,id:'other',color:'#eee'}],speed:37,
    lap:1,position:1,lapTime:11,boost:24,slipstream:0,driftCharge:0};
  await act(async()=>harness.game.onFrame(frame));
  expect(host.querySelector('.rr-map svg').lastElementChild.getAttribute('aria-label')).toBe('Your kart');
  expect(host.querySelector('.rr-map polyline').getAttribute('points').split(' ')).toHaveLength(5);
  const cue=host.querySelector('[aria-label="Route guidance"]');
  expect(cue.textContent).toContain('Sharp left');
  expect(cue.textContent).toContain('19 m');
  const recover=host.querySelector('[aria-label="Recover kart on track"]');
  await act(async()=>recover.click());
  await act(async()=>window.dispatchEvent(new KeyboardEvent('keydown',{key:'t'})));
  await act(async()=>window.dispatchEvent(new KeyboardEvent('keydown',{key:'t',repeat:true})));
  expect(harness.game.queueRecovery).toHaveBeenCalledTimes(2);
  await act(async()=>harness.game.onFrame({...frame,time:11.5,racers:[{...me,recoveryAt:10}]}));
  expect(recover.disabled).toBe(true);
  expect(recover.textContent).toBe('1.5');
  await act(async()=>recover.click());
  expect(harness.game.queueRecovery).toHaveBeenCalledTimes(2);
  await act(async()=>harness.game.onFrame({...frame,time:13,racers:[{...me,recoveryAt:10,velocityYaw:Math.PI}]}));
  expect(recover.disabled).toBe(false);
  expect(cue.textContent).toContain('Wrong way');
  await act(async()=>harness.game.onFrame({...frame,time:14,drivingCue:'brake',
    racers:[{...me,rejoin:{until:15.6,blocked:true}}]}));
  expect(recover.disabled).toBe(false);
  expect(cue.textContent).toBe('Traffic · retry');
  await act(async()=>harness.game.onFrame({...frame,time:14.2,drivingCue:'lift',
    racers:[{...me,recoveryAt:14.1,speed:0,rejoin:{until:15.5,lane:2,back:0}}]}));
  expect(recover.disabled).toBe(true);
  expect(cue.textContent).toBe('Rejoined right');
 }finally{await act(async()=>root.unmount());host.remove();}
});

it('compares the live race against a measured lap and shows only legal laps in the finish analysis',async()=>{
 localStorage.clear();
 const host=document.createElement('div');document.body.append(host);const root=createRoot(host);
 try{
  await act(async()=>root.render(<BaseKartRoyale/>));
  await act(async()=>host.querySelector('.rr-local-launch').click());
  expect(harness.game.followCircuitPace).toHaveBeenCalledExactlyOnceWith(undefined);
  const lap={time:40,valid:true,clean:true,sectors:[10,10,10,10]};
  const me={id:'me',name:'Driver',x:0,z:70,yaw:0,lap:2,nextGate:2,index:0,speed:15};
  const telemetry={valid:true,sectors:[9.75],laps:[lap],completed:1,bestLap:40,topSpeed:31,draftSeconds:0,driftDistance:4};
  const frame={playerId:me.id,racers:[me],lap:2,position:1,lapTime:12,telemetry,boost:10,driftCharge:0,
    speed:15,slipstream:0,pace:{delta:-.4,referenceLap:1}};
  await act(async()=>harness.game.onFrame(frame));
  expect(host.querySelector('.rr-live-pace')?.textContent).toContain('LIVE · LAP 1−0.40 s');
  expect(host.querySelector('.rr-sector-strip span')?.textContent).toBe('−0.25');
  for(const change of [{online:true},{reversing:true},{telemetry:{...telemetry,valid:false}}]){
    await act(async()=>harness.game.onFrame({...frame,...change}));
    expect(host.querySelector('.rr-live-pace')).toBeNull();
  }
  const laps=[lap,{...lap,time:39.75,sectors:[9.75,10.25,9.75,10]},{...lap,valid:false,time:32,sectors:[8,8,8,8]}];
  const finished={...me,finished:true,finishTime:112,telemetry:{...telemetry,completed:3,laps,bestLap:39.75}};
  await act(async()=>harness.game.onFinish({trackId:firstTrack,playerId:me.id,racers:[finished],elapsed:112}));
  const panel=host.querySelector('[aria-label="Sector gains and losses"]');
  expect(panel.textContent).toContain('Lap 2 vs lap 1');
  expect(panel.textContent).toContain('S2 cost 0.25 s');
  expect(host.querySelector(".rr-sector-plan").textContent).toContain("0:39.50");
  expect(panel.querySelectorAll('li')).toHaveLength(4);
 }finally{await act(async()=>root.unmount());host.remove();localStorage.clear();}
});

it('shows a nearby passing kart on the active driving HUD and respects the saved radar setting',async()=>{
 localStorage.clear();
 const host=document.createElement('div');document.body.append(host);
 let root=createRoot(host);
 const me={id:'me',name:'Driver',x:0,z:70,yaw:0,lap:2,nextGate:2,index:0,speed:15};
 const rival={...me,id:'rival',x:-2};
 const frame={playerId:me.id,racers:[me,rival],lap:2,position:1,lapTime:12,boost:10,driftCharge:0,speed:15,slipstream:0};
 try {
  await act(async()=>root.render(<BaseKartRoyale/>));
  await act(async()=>host.querySelector('.rr-local-launch').click());
  await act(async()=>harness.game.onFrame(frame));
  expect(host.querySelector('.rr-kart-radar').textContent).toContain('ON RIGHT');
  await act(async()=>harness.game.onFrame({...frame,racers:[me]}));
  expect(host.querySelector('.rr-kart-radar')).toBeNull();
  await act(async()=>root.unmount());
  root=createRoot(host);
  await act(async()=>root.render(<BaseKartRoyale/>));
  await act(async()=>host.querySelector('[aria-label="Game settings"]').click());
  const radar=[...host.querySelectorAll('button.kr-setting')].find(b=>b.textContent.includes('Kart proximity radar'));
  await act(async()=>radar.click());
  expect(radar.getAttribute('aria-pressed')).toBe('false');
  expect(localStorage.getItem('racingRoyal.radar')).toBe('off');
  await act(async()=>root.unmount());
  root=createRoot(host);
  await act(async()=>root.render(<BaseKartRoyale/>));
  await act(async()=>host.querySelector('.rr-local-launch').click());
  await act(async()=>harness.game.onFrame(frame));
  expect(host.querySelector('.rr-kart-radar')).toBeNull();
 } finally {await act(async()=>root.unmount());host.remove();localStorage.clear();}
});


it('remembers the optional AI lap ghost and shows its own benchmark without changing the grid',async()=>{
 localStorage.clear();
 const host=document.createElement('div');document.body.append(host);let root=createRoot(host);
 const toggle=()=>host.querySelector('[aria-label="Personal lap ghost"]');
 try{
  await act(async()=>root.render(<BaseKartRoyale getSocket={async()=>testSocket()}/>));
  expect(toggle().getAttribute('aria-pressed')).toBe('false');
  await act(async()=>toggle().click());
  expect(localStorage.getItem('racingRoyal.lapGhost')).toBe('on');
  await act(async()=>host.querySelectorAll('.kr-mode-list .kr-mode')[1].click());
  expect(toggle()).toBeNull();
  await act(async()=>root.unmount());root=createRoot(host);
  await act(async()=>root.render(<BaseKartRoyale/>));
  expect(toggle().getAttribute('aria-pressed')).toBe('true');
  await act(async()=>host.querySelector('.rr-local-launch').click());
  expect(harness.game.startLocal).toHaveBeenCalledWith(firstTrack,'pro',false);
  expect(harness.game.followCircuitPace).toHaveBeenCalledBefore(harness.game.enableLapGhost);
  expect(harness.game.enableLapGhost).toHaveBeenCalledOnce();
  const frame={playerId:'you',racers:[{id:'you',x:0,z:0,yaw:0}],lap:2,position:1,lapTime:7,boost:0,driftCharge:0,
    speed:20,slipstream:0,lapGhost:true,bestLap:66,personalBest:63.25};
  await act(async()=>harness.game.onFrame(frame));
  expect(host.querySelector('.rr-lap-ghost').textContent).toContain('GHOST 1:03.25');
 }finally{await act(async()=>root.unmount());host.remove();localStorage.clear();}
});

it('opens the recorded local lap comparison, resets both clocks and closes without changing results',async()=>{
 localStorage.clear();
 const host=document.createElement('div');document.body.append(host);const root=createRoot(host);
 const prototype=HTMLDialogElement.prototype;
 const original={showModal:prototype.showModal,close:prototype.close};
 prototype.showModal=function(){this.open=true;};
 prototype.close=function(){this.open=false;};
 try {
  await act(async()=>root.render(<BaseKartRoyale/>));
  const click=selector=>act(async()=>host.querySelector(selector).click());
  await click('.rr-ghost-switch');
  await click('.rr-local-launch');
  const recordedLaps=[12,8].map((time,i)=>({lap:i+1,ghost:{
    version:1,time,sectors:[time/4,time/4,time/4,time/4],samples:[[0,0,0,0,0],[time,0,50,0,0]]
  }}));
  const result={trackId:firstTrack,lapGhost:true,recordedLaps,playerId:'me',elapsed:40,
    racers:[{id:'me',name:'Me',finishTime:40,finished:true}]};
  await act(async()=>harness.game.onFinish(result));
  const saved=JSON.stringify(localStorage);
  await click('.rr-open-replay');
  const dialog=host.querySelector('dialog[open]');
  expect(dialog.querySelector('[aria-label="Selected lap"]').value).toBe('2');
  expect(dialog.querySelector('time').textContent).toContain('0:12.00');
  await click('.rr-trace-splits button:nth-child(3)');
  expect(dialog.querySelector('time').textContent).toContain('0:03.00');
  const select=dialog.querySelector('[aria-label="Comparison lap"]');
  await act(async()=>{select.value='2';select.dispatchEvent(new Event('change',{bubbles:true}));});
  expect(dialog.querySelector('[aria-label="Selected lap"]').value).toBe('1');
  await click('[aria-label="Playback speed"]');
  expect(dialog.querySelector('[aria-label="Playback speed"]').textContent).toBe('2×');
  await click('[aria-label="Play replay"]');
  expect(dialog.querySelector('[aria-label="Pause replay"]')).not.toBeNull();
  await act(async()=>window.dispatchEvent(new Event('blur')));
  expect(dialog.querySelector('[aria-label="Play replay"]')).not.toBeNull();
  await click('[aria-label="Close lap replay"]');
  expect(host.querySelector('dialog')).toBeNull();
  await click('.rr-open-replay');
  await click('.rr-trace-splits button:nth-child(3)');
  harness.game.startSectorPractice.mockReturnValueOnce(false);
  await click('.rr-practice-start');
  expect(host.querySelector('dialog [role=alert]').textContent).toContain('another lap');
  await click('.rr-practice-start');
  expect(harness.game.startSectorPractice).toHaveBeenLastCalledWith(recordedLaps[1],2,expect.any(Function));
  expect(host.querySelector('.kart-item')).toBeNull();
  expect(host.querySelector('.kart-gas')).not.toBeNull();
  expect(host.querySelector('dialog')).toBeNull();
  const practice={sector:2,target:2,elapsed:1,delta:-.25,remaining:30,progress:.5,targetSpeed:20,limit:30,lift:true};
  await act(async()=>harness.game.onFrame({playerId:'me',racers:[{id:'me',x:0,z:0,yaw:0,nextGate:2}],
    speed:23,practice}));
  expect(host.querySelector('.rr-practice-coach').textContent).toContain('LIFT · 72 km/h');
  expect(host.querySelector('.rr-practice-coach').textContent).toContain('−0.25 s');
  expect(host.querySelector('.rr-rival-tower')).toBeNull();
  await act(async()=>harness.game.startSectorPractice.mock.calls.at(-1)[2](
    {...practice,elapsed:1.75,clean:true,outcome:'finished'}));
  expect(host.querySelector('.rr-practice-report').textContent).toContain('Ghost beaten');
  await clickText(host,'Retry S2');
  expect(host.querySelector('.rr-place').textContent).toContain('RUN 2');
  await click('[aria-label="Pause menu"]');
  await clickText(host,'Restart sector');
  expect(host.querySelector('.rr-place').textContent).toContain('RUN 3');
  await act(async()=>harness.game.startSectorPractice.mock.calls.at(-1)[2]({...practice,outcome:'recovery'}));
  expect(host.querySelector('.rr-practice-report').textContent).toContain('Kart recovered');
  expect(host.querySelector('.rr-practice-report').textContent).toContain('0:01.75');
  await clickText(host,'Next sector · S3');
  expect(host.querySelector('.rr-place').textContent).toContain('RUN 1');
  await click('[aria-label="Pause menu"]');
  await clickText(host,'Back to race results');
  expect(harness.game.endSectorPractice).toHaveBeenCalledOnce();
  expect(harness.game.startLocal).toHaveBeenCalledOnce();
  expect(host.querySelector('.rr-open-replay')).not.toBeNull();
  expect(JSON.stringify(localStorage)).toBe(saved);
  await clickText(host,'BACK TO GARAGE');
  expect(host.querySelector('.rr-open-replay')).toBeNull();
 }finally{
  await act(async()=>root.unmount());host.remove();localStorage.clear();
  for(const [key,fn] of Object.entries(original))if(fn)prototype[key]=fn;else delete prototype[key];
 }
});

it('holds rear view alongside the pedals, clears it on pause and keeps the finish replay camera local',async()=>{
 localStorage.clear();
 const host=document.createElement('div');document.body.append(host);const root=createRoot(host);
 const click=selector=>act(async()=>host.querySelector(selector).click());
 const key=(type,key)=>act(async()=>{window.dispatchEvent(new KeyboardEvent(type,{key}));});
 try{
  await act(async()=>root.render(<BaseKartRoyale/>));
  await click('.rr-local-launch');
  const game=harness.game;
  await key('keydown','ArrowUp');await key('keydown','v');
  expect(game.setRearView).toHaveBeenLastCalledWith(true);
  expect(game.input.throttle).toBe(true);
  await click('[aria-label="Pause menu"]');
  expect(game.setRearView).toHaveBeenLastCalledWith(false);
  expect(host.querySelector('.rr-rear')).toBeNull();
  await clickText(host,'BACK TO RACING');
  const replay={duration:5,frames:[],playerId:'me',rivalId:'ai'};
  await act(async()=>game.onFinish({trackId:firstTrack,playerId:'me',elapsed:43,
    racers:[{id:'me',name:'Me',finished:true,finishTime:43}],
    localHighlights:{weekly:{clean:1,target:3},saved:true,replay}}));
  const stored=JSON.stringify(localStorage);
  await click('.kr-local-replay-button');
  expect(game.playLocalReplay).toHaveBeenCalledWith(replay,expect.any(Function));
  await clickText(host,'Driver cam');
  expect(game.setRearView).toHaveBeenLastCalledWith(true);
  await act(async()=>game.playLocalReplay.mock.calls[0][1]());
  expect(host.querySelector('.rr-branch-replay')).toBeNull();
  expect(host.querySelector('.kr-local-replay-button')).not.toBeNull();
  expect(JSON.stringify(localStorage)).toBe(stored);
 }finally{await act(async()=>root.unmount());host.remove();localStorage.clear();}
});

it('persists the local racing line and allows changing it during a paused AI race',async()=>{
 localStorage.clear();
 const host=document.createElement('div');document.body.append(host);const root=createRoot(host);
 const choices=()=>host.querySelectorAll('[aria-label="Racing line"] button');
 try{
  await act(async()=>root.render(<BaseKartRoyale/>));
  expect(choices()[1].getAttribute('aria-pressed')).toBe('true');
  await act(async()=>choices()[2].click());
  expect(localStorage.getItem('racingRoyal.drivingLine')).toBe('full');
  await act(async()=>host.querySelector('.rr-local-launch').click());
  expect(harness.game.setDrivingLine).toHaveBeenCalledWith('full');
  await act(async()=>host.querySelector('[aria-label="Pause menu"]').click());
  await act(async()=>choices()[0].click());
  expect(harness.game.setDrivingLine).toHaveBeenLastCalledWith('off');
  expect(localStorage.getItem('racingRoyal.drivingLine')).toBe('off');
 }finally{await act(async()=>root.unmount());host.remove();localStorage.clear();}
});

it('launches City Sprint with a driving-only touch panel and checkpoint controls',async()=>{
 localStorage.clear();
 const host=document.createElement('div');document.body.append(host);
 const root=createRoot(host),routes={direct:{},alternate:{}};
 // This checks the live launch and HUD. Geometry is covered by racingCityBranchSprint.
 vi.doMock('./aliDemiAstirSprint.mjs',()=>({loadAliDemiAstirSprint:()=>({routes})}));
 try{
  await act(async()=>root.render(<BaseKartRoyale/>));
  harness.game.startBranchSprint=vi.fn();
  const start=[...host.querySelectorAll('button')].find(button=>button.textContent.includes('START CITY SPRINT'));
  await act(async()=>{start.click();await import('./aliDemiAstirSprint.mjs');});
  expect(harness.game.startBranchSprint).toHaveBeenCalledWith(routes);
  expect(host.querySelector('.kart-item')).toBeNull();
  expect(host.querySelector('.kart-gas')).not.toBeNull();
  expect(host.querySelector('.kart-brake')).not.toBeNull();
  expect(host.querySelector('.rr-key-hint').textContent).not.toContain('PICKUP');
  expect(host.querySelector('.rr-recover').title).toContain('last checkpoint');
  const frame={track:{points:[]},playerId:'you',time:100,speed:22,position:1,lapTime:0,
   racers:[{id:'you',x:0,z:0,yaw:0,speed:22}],boost:30,slipstream:0,driftCharge:0};
  const openSprint={route:null,branched:true,target:{x:2,z:18},targetAlternates:[{x:-5,z:17}],current:23,total:43};
  const choices=[
   {route:'direct',label:'Dritan Hoxha',rotation:15,metres:18},
   {route:'alternate',label:'Rruga e Kavajës',rotation:-28,metres:19}
  ];
  await act(async()=>harness.game.onFrame({...frame,openSprint:{...openSprint,forkDistance:0,choices}}));
  const split=host.querySelector('.rr-city-fork');
  expect(split.textContent).toContain('Cross a gate');
  expect(split.querySelector('[data-route="direct"] svg').style.transform).toBe('rotate(15deg)');
  expect(split.querySelector('[data-route="alternate"] svg').style.transform).toBe('rotate(-28deg)');
  expect(split.querySelector('[data-route="alternate"] b').textContent).toBe('19 m');
  await act(async()=>harness.game.onFrame({...frame,time:101,
    openSprint:{...openSprint,guide:{kind:'off',label:'Missed gate',rotation:170}}}));
  expect(host.querySelector('.rr-city-fork')).toBeNull();
  expect(host.querySelector('[aria-label="Route guidance"]').textContent).toBe('Missed gate');
 }finally{
  vi.doUnmock('./aliDemiAstirSprint.mjs');
  await act(async()=>root.unmount());host.remove();localStorage.clear();
 }
});

it('saves the touch-steering preset and curates actual mapped race routes without changing the default',async()=>{
 localStorage.clear();
 localStorage.setItem('racingRoyal.steeringProfile','invalid');
 const host=document.createElement('div');document.body.append(host);let root=createRoot(host);
 const click=selector=>act(async()=>host.querySelector(selector).click());
 try{
  await act(async()=>root.render(<BaseKartRoyale/>));
  await click('[aria-label="Game settings"]');
  const select=host.querySelector('.kr-setting:has(option[value="precision"]) select');
  expect(select.value).toBe('balanced');
  await act(async()=>{
   select.value='precision';select.dispatchEvent(new Event('change',{bubbles:true}));
  });
  expect(localStorage.getItem('racingRoyal.steeringProfile')).toBe('precision');
  await act(async()=>root.unmount());
  root=createRoot(host);
  await act(async()=>root.render(<BaseKartRoyale/>));
  await click('[aria-label="Game settings"]');
  expect(host.querySelector('.kr-setting:has(option[value="precision"]) select').value).toBe('precision');
  await click('[aria-label="Close menu"]');
  await click('[aria-label="Browse circuits"]');
  expect(host.querySelector('[aria-label="Recommended circuits"]')).not.toBeNull();
  const rows=[...host.querySelectorAll('.rr-circuit-list button')];
  expect(rows.slice(0,3).map(row=>row.querySelector('em')?.textContent)).toEqual([
    expect.stringContaining('River sprint'),expect.stringContaining('City technical'),expect.stringContaining('Boulevard speed')
  ]);
  expect(rows).toHaveLength(TRACKS.length);
  await click('[aria-label="Close menu"]');
  await click('.rr-local-launch');
  expect(harness.game.startLocal).toHaveBeenLastCalledWith(firstTrack,'pro',false);
 }finally{await act(async()=>root.unmount());host.remove();localStorage.clear();}
});


it('launches the local Rival Run, isolates it from records, and retries without exposing it online',async()=>{
 localStorage.clear();
 const host=document.createElement('div');document.body.append(host);const root=createRoot(host);
 const driver={id:'me',name:'Me',x:0,z:70,yaw:0,lap:1,nextGate:1,index:0,speed:12};
 try{
  await act(async()=>root.render(<BaseKartRoyale getSocket={async()=>testSocket()}/>));
  const event=()=>[...host.querySelectorAll('button')].find(b=>b.textContent.includes('TIRANA · RIVAL RUN'));
  await act(async()=>host.querySelectorAll('.kr-mode-list .kr-mode')[1].click());
  expect(event()).toBeUndefined();
  await act(async()=>host.querySelectorAll('.kr-mode-list .kr-mode')[0].click());
  await act(async()=>event().click());
  expect(harness.game.startLocal).toHaveBeenCalledWith(firstTrack,'pro',false);
  expect(harness.game.enableRivalRun).toHaveBeenCalledOnce();
  expect(harness.game.enableGridLaunch).not.toHaveBeenCalled();
  await act(async()=>harness.game.onFrame({playerId:'me',racers:[driver],position:1,lap:1,lapTime:7,boost:12,
   speed:12,slipstream:.6,rivalRun:{passes:1,target:'Rival 2',secured:.3,cue:'Rival 1'}}));
  expect(host.querySelector('.kart-item')).toBeNull();
  const before={...localStorage};
  await act(async()=>harness.game.onFinish({trackId:firstTrack,playerId:'me',racers:[{...driver,finished:true,finishTime:90}],
   elapsed:90,rivalRun:{passes:3,medal:'gold'}}));
  expect(host.textContent).toContain('GOLD MEDAL');
  expect({...localStorage}).toEqual(before);
  await clickText(host,'RACE AGAIN');
  expect(harness.game.enableRivalRun).toHaveBeenCalledTimes(2);
 }finally{await act(async()=>root.unmount());host.remove();localStorage.clear();}
});


it('keeps the racing garage mounted when the optional external font stylesheet fails',async()=>{
 const host=document.createElement('div');document.body.append(host);const root=createRoot(host);
 document.getElementById('tpg-racing-optional-fonts')?.remove();
 try{
  await act(async()=>root.render(<BaseKartRoyale/>));
  const css=document.getElementById('tpg-racing-optional-fonts');
  expect(css.media).toBe('print');
  await act(async()=>css.dispatchEvent(new Event('error')));
  expect(host.querySelector('.kr-lobby')).not.toBeNull();
  expect(host.querySelector('.kr-fatal')).toBeNull();
  await act(async()=>root.render(<BaseKartRoyale/>));
  expect(document.querySelectorAll('#tpg-racing-optional-fonts')).toHaveLength(1);
 }finally{await act(async()=>root.unmount());host.remove();document.getElementById('tpg-racing-optional-fonts')?.remove();}
});

it('reports clean corners in the existing HUD only for a local AI circuit',async()=>{
  localStorage.clear();
  const host=document.createElement('div');document.body.append(host);const root=createRoot(host);
  try{
    await act(async()=>root.render(<BaseKartRoyale/>));
    await act(async()=>host.querySelector('.rr-local-launch').click());
    const me={id:'me',name:'Driver',x:0,z:70,yaw:0,lap:2,nextGate:2,index:0,speed:15};
    const frame={playerId:me.id,racers:[me],lap:2,position:1,lapTime:12,boost:10,driftCharge:0,
      speed:15,slipstream:0,cornerCue:{count:2,bonus:9}};
    const cue=()=>host.querySelector('.rr-corner-cue');
    await act(async()=>harness.game.onFrame({...frame,cornerCue:{count:1,bonus:0}}));
    expect(cue()?.textContent).toBe('HOLD THE INSIDE LINE');
    await act(async()=>harness.game.onFrame(frame));
    expect(cue()?.textContent).toBe('CLEAN ×2 · +9 BOOST');
    expect(host.querySelectorAll('.rr-corner-cue')).toHaveLength(1);
    for(const change of [{online:true},{rivalRun:{passes:1}},{cornerCue:undefined},{timeTrial:true}]){
      await act(async()=>harness.game.onFrame({...frame,...change}));
      expect(cue()).toBeNull();
    }
  }finally{await act(async()=>root.unmount());host.remove();localStorage.clear();}
});

it('resumes only completed Cup rounds, preserves the selected circuit and isolates career records',async()=>{
 const {CUP_GRID,CUP_STAGES,CUP_KEY}=await import('./tiranaCup.mjs');
 localStorage.clear();
 const host=document.createElement('div');document.body.append(host);
 const root=createRoot(host);
 const tap=async selector=>{const el=host.querySelector(selector);expect(el).toBeTruthy();await act(async()=>el.click());};
 const play=async()=>{await tap('.rr-cup-entry');await tap('.rr-cup-go');};
 const finish=async i=>{
  const result={trackId:CUP_STAGES[i].id,online:false,playerId:'you',elapsed:33+i,
    racers:CUP_GRID.map((id,index)=>({id,finished:!index,finishTime:33}))};
  await act(async()=>{harness.game.onFinish(result);harness.game.onFinish(result);});
  expect(host.querySelectorAll('.rr-points tbody tr')).toHaveLength(6);
  expect(JSON.parse(localStorage.getItem(CUP_KEY))).toHaveLength(i+1);
 };
 try{
  await act(async()=>root.render(<BaseKartRoyale/>));
  const initial=new Map(Object.entries(localStorage));
  const circuit=host.querySelector('.kr-track-selector h3').textContent;
  await play();
  expect(harness.game.startTiranaCup).toHaveBeenCalledWith([]);
  expect(host.querySelector('.rr-lap').textContent).toContain('CUP 1 / 3');
  await finish(0);
  await tap('.rr-cup-go');
  expect(host.querySelector('.rr-lap').textContent).toContain('CUP 2 / 3');
  expect(host.querySelector('.kart-item')).toBeNull();
  await tap('[aria-label="Pause menu"]');
  await clickText(host,'RETURN TO GARAGE');
  expect(host.querySelector('.rr-cup-entry').textContent).toContain('Resume');
  await play();
  expect(harness.game.startTiranaCup.mock.calls.at(-1)[0]).toHaveLength(1);
  await finish(1);
  await tap('.rr-cup-go');
  expect(host.querySelector('.rr-lap').textContent).toContain('CUP 3 / 3');
  await finish(2);
  expect(host.querySelector('.rr-cup-finish').textContent).toContain('Cup winner!');
  await clickText(host,'BACK TO GARAGE');
  expect(host.querySelector('.kr-track-selector h3').textContent).toEqual(circuit);
  expect(new Map(Object.entries(localStorage).filter(([k])=>k!==CUP_KEY))).toEqual(initial);
  await play();
  expect(harness.game.startTiranaCup.mock.calls.at(-1)[0]).toEqual([]);
 }finally{await act(async()=>root.unmount());host.remove();localStorage.clear();}
});

it('offers Rocket Rush locally, supports both controls and restarts without writing records',async()=>{
 const host=document.createElement('div');document.body.append(host);const root=createRoot(host);
 const driver={id:'me',name:'Me',x:0,z:70,yaw:0,lap:1,nextGate:1,index:0,speed:12};
 const rush={ready:true,hits:3,shots:6,rearHits:1,rearShots:2,passes:1,blocks:2,perfects:1,reload:0,recharge:0,cue:''};
 try {
  await act(async()=>root.render(<BaseKartRoyale getSocket={async()=>testSocket()}/>));
  const game=harness.game;
  game.startRocketRush=vi.fn(()=>{game.inRocketRush=true;});
  game.queueRushTap=vi.fn();
  await act(async()=>host.querySelectorAll('.kr-mode-list .kr-mode')[1].click());
  expect(host.querySelector('.rr-rush-launch')).toBeNull();
  await act(async()=>host.querySelectorAll('.kr-mode-list .kr-mode')[0].click());
  await act(async()=>host.querySelector('.rr-rush-launch').click());
  expect(game.startRocketRush).toHaveBeenCalledWith(firstTrack);
  expect(game.enableLapGhost).not.toHaveBeenCalled();
  await act(async()=>game.onFrame({playerId:'me',racers:[driver],position:1,lap:1,lapTime:7,boost:12,
   speed:12,slipstream:.6,rush}));
  expect(host.querySelector('.kart-item')).toBeNull();
  expect(host.querySelector('.kart-rush').textContent).toContain('3 / 3 HITS');
  await act(async()=>host.querySelector('[aria-label="Shoot rocket"]').click());
  await act(async()=>host.querySelector('[aria-label="Raise shield"]').click());
  await act(async()=>host.querySelector('[aria-label="Shoot rear rocket"]').click());
  expect(game.queueRushTap.mock.calls).toEqual([['useItem'],['shield'],['shootBack']]);
  const before={...localStorage};
  await act(async()=>game.onFinish({trackId:firstTrack,playerId:'me',racers:[{...driver,finished:true,finishTime:90}],
    elapsed:90,rush,online:false}));
  expect(host.textContent).toContain('CHALLENGE COMPLETE');
  expect(host.textContent).toContain('Rear hits · 1 / 2 · Turbo passes · 1');
  expect({...localStorage}).toEqual(before);
  await clickText(host,'RACE AGAIN');
  expect(game.startRocketRush).toHaveBeenCalledTimes(2);
 }finally{await act(async()=>root.unmount());host.remove();localStorage.clear();}
});
