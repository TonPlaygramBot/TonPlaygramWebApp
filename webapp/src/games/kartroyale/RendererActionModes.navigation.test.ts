import {afterEach,beforeEach,expect,it,vi} from 'vitest';
import * as T from 'three';
import {createElement} from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {RaceTelemetryHud,RaceDebrief} from './RaceTelemetryHud';
import {KartRenderer} from './renderer';
import {raceGhostKey} from './ghostLap.mjs';
import {ACTION_MISSIONS} from './actionCareer.mjs';

// Exercise the production renderer's session lifecycle and fixed-step dispatch.
// Only GPU drawing and asset-backed presentation are stubbed; driving, combat,
// action mission progression, input and result payloads remain production code.
const fixture = vi.hoisted(() => ({ useArchivedMission: false }));
vi.mock('./simulation.mjs', async (importOriginal) => {
 const sim=await importOriginal<typeof import('./simulation.mjs')>();
 const legacy=await import('../../../../test/fixtures/archivedRacingCatalog.mjs');
 return {...sim,makeTrack:(id: string)=>fixture.useArchivedMission
   ? legacy.makeArchivedTrack(id) : sim.makeTrack(id)};
});
vi.mock('three',async()=>{
 const actual=await vi.importActual<typeof import('three')>('three');
 return {...actual,PMREMGenerator:class {
  fromScene(){return {texture:new actual.Texture(),dispose:vi.fn()};}
  dispose(){}
 }};
});
vi.mock('../tiranastreets/createWebGLRenderer',()=>({createWebGLRenderer:()=>({
 domElement:document.createElement('canvas'),shadowMap:{},capabilities:{getMaxAnisotropy:()=>8},
 getContext:()=>({isContextLost:()=>false}),info:{render:{calls:0}},setPixelRatio:vi.fn(),setSize:vi.fn(),render:vi.fn(),dispose:vi.fn()
})}));
vi.mock('./tiranaScenery',()=>({TiranaScenery:class {}}));
vi.mock('./freeRoam',()=>({freeRoamWorld:()=>({
 mode:'free-roam',bounds:[-100000,-100000,100000,100000],nearestRoad:()=>null,nearbyRoads:()=>[],recover:()=>{},move:()=>null
})}));
vi.mock('./ActionCareerWorld',async()=>{
 const {Group}=await import('three');
 return {ActionCareerWorld:class {
  group=new Group();update=vi.fn();setFirstPerson=vi.fn();
  dispose=vi.fn(()=>this.group.removeFromParent());
 }};
});

let game:any,host:HTMLDivElement,frame:ReturnType<typeof vi.fn>,finish:ReturnType<typeof vi.fn>;
beforeEach(()=>{
 fixture.useArchivedMission=false;
 vi.stubGlobal('matchMedia',()=>({matches:false,addEventListener(){},removeEventListener(){}}));
 vi.stubGlobal('requestAnimationFrame',vi.fn(()=>1));
 vi.stubGlobal('cancelAnimationFrame',vi.fn());
 vi.stubGlobal('ResizeObserver',class {observe(){}disconnect(){}});
 Object.defineProperty(document,'hidden',{configurable:true,value:false});
 host=document.createElement('div');document.body.append(host);
 Object.defineProperties(host,{clientWidth:{value:390},clientHeight:{value:844}});
 frame=vi.fn();finish=vi.fn();game=new KartRenderer(host,frame,finish,()=>{});
 // Asset loading/visual geometry is verified separately by the browser harness.
 // Keep real scene and camera math, without constructing the entire city here.
 game.createWorld=()=>{game.world.clear();game.visuals.clear();};
 game.cloneKart=(_slot:number,_low:boolean,kartId:string)=>{const v=new T.Group();v.userData.kartId=kartId;return v;};
 game.driverModels=[new T.Group()];
 game.last=0;game.fpsAt=0;
});
afterEach(()=>{game.destroy();host.remove();vi.unstubAllGlobals();});
function startArchivedMission(mission: typeof ACTION_MISSIONS[number]) {
 fixture.useArchivedMission=true;
 try { game.startActionCareer(mission.id,mission.track); }
 finally { fixture.useArchivedMission=false; }
}
function advance(seconds=.1){
 const end=game.last+seconds*1000;
 while(game.last<end-.01)game.animate(Math.min(end,game.last+50));
}

it('opens the grid without the obsolete cockpit download and keeps both seated cameras', async () => {
 const [{readFileSync},assets,{KARTS},{cityAssetBytes},{TuriKartDriver},{KartDriver}] = await Promise.all([
  import('node:fs'),import('./loadRacingKartAsset'),import('./simulation.mjs'),
  import('../tiranastreets/cityAssetBytes.mjs'),import('./TuriKartDriver'),import('./KartDriver')
 ]);
 const requests:string[]=[];
 vi.stubGlobal('fetch',async (url:string)=>{
  const path=new URL(url,location.href).pathname;
  requests.push(path);
  if(path.includes('/cockpits/'))return new Response(null,{status:404});
  return new Response(readFileSync('public'+path));
 });
 // Use the shipped skeletons and fitted karts. JSDOM has no image decoder or 2D canvas.
 const loadTuri=assets.loadRacingTuri;
 const textureStub=vi.spyOn(assets,'loadRacingTuri').mockImplementation((loader,signal)=>{
  loader.register(()=>({name:'EXT_texture_webp',loadTexture:async()=>new T.Texture()}));
  return loadTuri(loader,signal);
 });
 const canvas=vi.spyOn(HTMLCanvasElement.prototype,'getContext').mockReturnValue({fillRect:vi.fn()} as unknown as CanvasRenderingContext2D);
 try {
  delete game.cloneKart;
  game.driverModels=[];
  game.quality='performance';
  await game.load('apex');
  expect(game.ready).toBe(true);
  expect(requests.some(path=>path.includes('/cockpits/'))).toBe(false);
  expect([...game.kartLowModels.keys()]).toEqual(KARTS.map(k=>k.id));
  for(const model of game.kartLowModels.values())expect(model.getObjectByName('wheel_fl')).toBeDefined();
  game.startLocal('tirana-gjollesha-lana','normal',false,true);
  game.setCameraMode('driver');
  const seat=()=>game.rigs.get(game.visuals.get(game.me));
  expect(seat().driver).toBeInstanceOf(TuriKartDriver);
  expect(game.camera.near).toBe(.025);
  game.startStreetCareer('tirana-gjollesha-lana','normal',{driver:'helmet'});
  game.setCameraMode('driver');
  expect(seat().driver).toBeInstanceOf(KartDriver);
  expect(game.camera.near).toBe(.04);
 } finally {
  canvas.mockRestore();
  textureStub.mockRestore();
  cityAssetBytes.clear();
 }
},120000);

it('runs combat only in its local session and pauses both projectiles and held controls',()=>{
 game.startCombatRace('skanderbeg','rookie');
 expect(game.network).toBe(false);expect(game.timeTrial).toBe(false);expect(game.racers).toHaveLength(6);
 const effects=game.combatEffects,dispose=vi.spyOn(effects,'dispose');
 game.countdown=0;game.state='racing';
 const ammo=game.combat.player.ammo;
 Object.assign(game.input,{fire:true,throttle:true});advance(.3);
 expect(game.combat.player.ammo).toBeLessThan(ammo);
 expect(game.time).toBeGreaterThan(0);
 game.queueCombatPulse();advance(.05);expect(game.combat.player.pulseCooldown).toBeGreaterThan(21);
 game.combat.player.pulseCooldown=0;game.queueCombatPulse();
 game.combatInput.reload=true;game.actionInput.fire=true;game.pause(true);
 const time=game.time,combatTime=game.combat.elapsed,shots=JSON.stringify(game.combat.projectiles);
 advance(.3);
 expect(game.time).toBe(time);expect(game.combat.elapsed).toBe(combatTime);expect(JSON.stringify(game.combat.projectiles)).toBe(shots);
 expect(game.input.fire).toBe(false);expect(game.input.throttle).toBe(false);
 expect(game.combatInput.reload).toBe(false);expect(game.actionInput.fire).toBe(false);expect(game.combatEmpPulse).toBe(false);
 game.pause(false);advance(.05);expect(game.combat.player.pulseCooldown).toBe(0);
 game.startLocal('skanderbeg','rookie');
 expect(game.combat).toBeNull();expect(game.actionCareer).toBeNull();expect(dispose).toHaveBeenCalledOnce();
 expect(effects.group.parent).toBeNull();
});

it('moves the on-foot actor while leaving the parked kart unchanged, and publishes its own HUD',()=>{
 const mission=ACTION_MISSIONS[0];startArchivedMission(mission);
 expect(game.freeDriving).not.toBeNull();expect(game.combat).toBeNull();
 game.actionInput.interact=true;advance(.05);
 expect(game.actionCareer.mode).toBe('onfoot');
 expect(game.actionInput.interact).toBe(false);
 const player=game.racers[0],parked={x:player.x,z:player.z,lap:player.lap};
 const actor={...game.actionCareer.actor};
 game.input.throttle=true;game.input.steer=1;
 Object.assign(game.actionInput,{moveZ:1,sprint:true,jump:true});advance(.4);
 expect({x:player.x,z:player.z,lap:player.lap}).toEqual(parked);
 expect(Math.hypot(game.actionCareer.actor.x-actor.x,game.actionCareer.actor.z-actor.z)).toBeGreaterThan(.5);
 expect(game.actionCareer.actor.jumpHeight).toBeGreaterThan(0);
 const hud=frame.mock.lastCall?.[0];expect(hud.actionCareer.mode).toBe('onfoot');expect(hud.combat).toBeUndefined();
 game.pause(true);const elapsed=game.actionCareer.elapsed;advance(.2);
 expect(game.actionCareer.elapsed).toBe(elapsed);expect(game.actionInput.moveZ).toBe(0);expect(game.input.throttle).toBe(false);
});

it('buffers short interaction, jump and reload taps until a fixed step, and cancels them on pause',()=>{
 const mission=ACTION_MISSIONS[0];startArchivedMission(mission);
 game.queueAction('interact');game.actionInput.interact=false;advance(.05);
 expect(game.actionCareer.mode).toBe('onfoot');
 game.queueAction('jump');game.actionInput.jump=false;advance(.05);
 expect(game.actionCareer.actor.jumpHeight).toBeGreaterThan(0);
 advance(1.2);expect(game.actionCareer.actor.jumpHeight).toBe(0);
 game.actionCareer.ammo=8;game.queueAction('reload');game.actionInput.reload=false;advance(.05);
 expect(game.actionCareer.reload).toBeGreaterThan(0);
 startArchivedMission(mission);
 game.queueAction('interact');game.pause(true);game.pause(false);advance(.1);
 expect(game.actionCareer.mode).toBe('driving');
 expect(game.actionPulses).toEqual({jump:false,interact:false,reload:false});
});

it('finishes a failed action mission once with no fictitious race/city/combat result',()=>{
 const mission=ACTION_MISSIONS[0];startArchivedMission(mission);
 game.actionCareer.actor.health=0;game.actionInput.fire=true;
 advance(.1);advance(.2);
 expect(game.state).toBe('finished');expect(finish).toHaveBeenCalledOnce();
 const result=finish.mock.calls[0][0];expect(result.actionCareer.status).toBe('failed');
 expect(result.cityJob).toBeUndefined();expect(result.combat).toBeUndefined();expect(game.actionInput.fire).toBe(false);
});

it('drops local mission state and effects before receiving an online race, and cleans up on garage exit',()=>{
 const mission=ACTION_MISSIONS[0];startArchivedMission(mission);
 const world=game.actionWorld;
 game.actionInput.fire=true;
 game.networkState({trackId:mission.track,status:'racing',racers:game.racers.map((r:any)=>({...r})),elapsed:10,startsAt:0,serverNow:10000},'you');
 expect(game.network).toBe(true);expect(game.actionCareer).toBeNull();expect(game.combat).toBeNull();
 expect(world.dispose).toHaveBeenCalledOnce();expect(world.group.parent).toBeNull();expect(game.actionInput.fire).toBe(false);
 game.startCombatRace(mission.track,'rookie');const effects=game.combatEffects,dispose=vi.spyOn(effects,'dispose');
 game.showGarage();expect(game.state).toBe('garage');expect(game.combat).toBeNull();expect(dispose).toHaveBeenCalledOnce();
});

it('renders online combat for the local viewer without predicting damage or losing tap inputs',()=>{
 game.startCombatRace('skanderbeg','rookie');
 const snapshot={
  trackId:'skanderbeg',raceFormat:'combat',status:'racing',
  racers:structuredClone(game.racers),combat:structuredClone(game.combat),
  elapsed:10,startsAt:0,serverNow:10000,results:[]
 };
 const me=snapshot.racers[1].id;
 snapshot.racers[1].ai=false;
 snapshot.combat.weapons[me].ammo=9;
 game.networkState(snapshot,me);
 expect(game.combat.playerId).toBe(me);
 expect(game.combat.player).toBe(game.combat.weapons[me]);
 expect(game.combat.player.ammo).toBe(9);
 expect(snapshot.combat.playerId).toBe('you');
 const effects=game.combatEffects,dispose=vi.spyOn(effects,'dispose');
 const activeTrack=game.track;expect(activeTrack.id).not.toBe(snapshot.trackId);
 const authoritativeCombat=JSON.stringify(game.combat);
 game.input.fire=true;game.queueCombatReload();game.queueCombatPulse();
 advance(.3);
 expect(JSON.stringify(game.combat)).toBe(authoritativeCombat);
 const packet=game.networkInput();
 expect(packet).toMatchObject({fire:true,reload:true,pulse:true});
 expect(game.networkInput()).toMatchObject({fire:true,reload:false,pulse:false});
 game.networkState({...snapshot,elapsed:10.3},me);
 expect(game.track).toBe(activeTrack);expect(game.combatEffects).toBe(effects);expect(dispose).not.toHaveBeenCalled();
 expect(game.input.fire).toBe(true);
 game.queueCombatPulse();game.pause(true);
 expect(game.networkInput()).toMatchObject({fire:false,reload:false,pulse:false});
 game.networkState({...snapshot,raceFormat:'race',combat:null,elapsed:10.4},me);
 expect(game.combat).toBeNull();expect(dispose).toHaveBeenCalledOnce();
});

it('uses online trial rankings without writing a local ghost and finishes once',()=>{
 game.startLocal('skanderbeg','rookie');
 const racers=structuredClone(game.racers.slice(0,2));
 const snapshot={trackId:'skanderbeg',raceFormat:'trial',status:'racing',racers,elapsed:30,startsAt:0,serverNow:30000,results:[]};
 game.networkState(snapshot,'you');
 expect(game.timeTrial).toBe(true);expect(game.ghostRecorder).toBeNull();
 advance(.15);
 expect(frame.mock.lastCall?.[0]).toMatchObject({timeTrial:true,online:true});
 const hudMarkup=renderToStaticMarkup(createElement(RaceTelemetryHud,{frame:frame.mock.lastCall?.[0]}));
 expect(hudMarkup).toContain('Fastest valid lap wins this session');
 expect(hudMarkup).not.toMatch(/ghost/i);
 const localHudMarkup=renderToStaticMarkup(createElement(RaceTelemetryHud,{frame:{...frame.mock.lastCall?.[0],online:false}}));
 expect(localHudMarkup).toContain('Your first valid lap creates a ghost');
 // Server ranks the fastest lap; circuit progress alone may have another order.
 const results=[{...racers[1],finished:true},{...racers[0],finished:true}];
 game.networkState({...snapshot,status:'finished',results},'you');
 game.networkState({...snapshot,status:'finished',results},'you');
 expect(finish).toHaveBeenCalledOnce();
 expect(finish.mock.lastCall?.[0].racers.map((r:any)=>r.id)).toEqual(results.map(r=>r.id));
 expect(finish.mock.lastCall?.[0]).toMatchObject({timeTrial:true,online:true,ghostSaved:undefined,newBest:undefined});
 const debriefMarkup=renderToStaticMarkup(createElement(RaceDebrief,{result:finish.mock.lastCall?.[0]}));
 expect(debriefMarkup).toContain('Ranked by the fastest valid lap');
 expect(debriefMarkup).not.toMatch(/ghost/i);
 game.showGarage();expect(game.timeTrial).toBe(false);expect(game.authoritativeResults).toBeNull();
});

it('rotates offline race styles and preserves the validated Battle Career policy',async()=>{
 const sim=await import('./simulation.mjs');
 const tick=vi.spyOn(sim,'stepRace');
 const runOne=()=>{game.countdown=0;game.state='racing';advance(.05);};
 game.startLocal('tirana-brryli','rookie'); // old local caller cannot choose difficulty
 runOne();
 expect(tick.mock.lastCall?.[4]).toBe('pro');
 expect(tick.mock.lastCall?.[5]).toEqual({localTrackRivals:true,localSteeringPolish:true});
 game.startFirstBattleCareer('street');
 runOne();
 expect(tick.mock.lastCall?.[5]).toEqual({localBattleRivals:true,localSteeringPolish:true});
 game.startDriftBattleCareer('street');
 runOne();
 expect(tick.mock.lastCall?.[5]).toEqual({localBattleRivals:true,localSteeringPolish:true});
 game.startLocal('tirana-zogu-pare','street',false,false,undefined,false,'ali-demi-01');
 runOne();
 expect(tick.mock.lastCall?.[5]).toEqual({localTrackRivals:true,localSteeringPolish:true});
 game.startNightBoulevard('street');
 runOne();
 expect(tick.mock.lastCall?.[5]).toEqual({localTrackRivals:true,localSteeringPolish:true});
 game.startLocal('tirana-brryli','street',false,true);
 runOne();
 expect(tick.mock.lastCall?.[5]).toEqual({localSteeringPolish:true});
 game.startCombatRace('tirana-brryli','street');
 runOne();
 expect(tick.mock.lastCall?.[5]).toEqual({localSteeringPolish:true});
 game.startCaptainDuel('tirana-brryli','street');
 runOne();
 expect(tick.mock.lastCall?.[5]).toEqual({localSteeringPolish:true});
 tick.mockClear();
 game.network=true;
 runOne();
 expect(tick).not.toHaveBeenCalled();
 tick.mockRestore();
});

it('delivers a recovery once at a fixed step, clears pending taps and preserves steering',()=>{
 game.startLocal('skanderbeg','rookie');
 const me=game.racers[0];
 game.queueRecovery();game.countdown=0;game.state='racing';advance(.05);
 expect(me.recoveryAt).toBeLessThan(0);
 game.queueRecovery();game.pause(true);game.pause(false);advance(.05);
 expect(me.recoveryAt).toBeLessThan(0);
 game.input.throttle=true;
 game.queueRecovery();game.queueRecovery();
 Object.assign(game.input,{steer:.24,recover:false});
 advance(.05);
 const at=me.recoveryAt;
 expect(at).toBeGreaterThan(0);
 expect(me.telemetry.valid).toBe(false);
 expect(game.input).toMatchObject({steer:.24,throttle:true,recover:false});
 expect(me.speed).toBeGreaterThan(0);
 game.queueRecovery();advance(3.1);
 expect(me.recoveryAt).toBe(at);
 game.queueRecovery();advance(.05);
 expect(me.recoveryAt).toBeGreaterThan(at+3);
 game.queueRecovery();game.showGarage();
 game.startLocal('skanderbeg','rookie');game.state='racing';advance(.05);
 expect(game.racers[0].recoveryAt).toBeLessThan(0);
});

it('sends a recovery in one online input packet regardless of the prediction frame',()=>{
 game.startLocal('skanderbeg','rookie');
 const racers=structuredClone(game.racers);
 game.networkState({trackId:'skanderbeg',raceFormat:'race',status:'racing',racers,elapsed:8,startsAt:0,serverNow:8000,results:[]},'you');
 game.queueRecovery();advance(.05);
 expect(game.racers[0].recoveryAt).toBeGreaterThanOrEqual(8);
 expect(game.networkInput().recover).toBe(true);
 expect(game.networkInput().recover).toBe(false);
 game.networkState({trackId:'skanderbeg',raceFormat:'race',status:'racing',racers,elapsed:20,startsAt:0,serverNow:20000,results:[]},'you');
 game.queueRecovery();game.clearInput();
 expect(game.networkInput().recover).toBe(false);
});

it('observes fixed steps only during an opted-in circuit race and clears the pace trace on session changes',()=>{
 game.startLocal('tirana-brryli','rookie');
 game.followCircuitPace();
 const sample=vi.spyOn(game.circuitPace,'sample');
 game.countdown=0;game.state='racing';advance(.1);
 expect(sample.mock.calls.length).toBeGreaterThan(2);
 expect(sample.mock.calls[0][0]).toBe(game.racers[0]);
 const count=sample.mock.calls.length;
 game.pause(true);advance(.1);
 expect(sample).toHaveBeenCalledTimes(count);
 game.showGarage();expect(game.circuitPace).toBeUndefined();
 game.startLocal('tirana-brryli','rookie',false,true);
 game.followCircuitPace();expect(game.circuitPace).toBeUndefined();
 game.startLocal('tirana-brryli','rookie');game.followCircuitPace();
 game.networkState({trackId:'tirana-brryli',raceFormat:'race',status:'racing',racers:structuredClone(game.racers),
  elapsed:5,startsAt:0,serverNow:5000,results:[]},'you');
 game.followCircuitPace();expect(game.circuitPace).toBeUndefined();
});


it('plays a six-kart AI ghost on the lap clock, keeps it out of results and clears it on exit',()=>{
 game.startLocal('skanderbeg','pro');
 const me=game.racers[0],track=game.track;
 const key=raceGhostKey(track,game.kartId,false);
 const samples=[[0,me.x+10,me.z,0,1],[40,me.x+50,me.z,.5,3]];
 localStorage.setItem(key,JSON.stringify({version:1,time:40,sectors:[10,10,10,10],samples}));
 try {
  game.enableLapGhost();
  expect(game.ghostRecorder).toBeNull();
  game.followCircuitPace();
  const clone=game.cloneKart;
  game.cloneKart=(...args:unknown[])=>{
    const mesh=clone(...args);
    mesh.add(new T.Mesh(new T.BoxGeometry(),new T.MeshBasicMaterial()));return mesh;
  };
  game.enableLapGhost();
  const ghost=game.ghostVisual,dispose=vi.spyOn(game.ghostMaterial,'dispose');
  game.enableLapGhost();
  expect(game.ghostVisual).toBe(ghost);
  expect(game.racers).toHaveLength(6);expect(game.visuals.size).toBe(6);
  expect(ghost.visible).toBe(false);
  game.countdown=0;game.state='racing';game.time=3;
  me.lap=1;me.lapStartedAt=1;
  advance(.2);
  expect(ghost.visible).toBe(true);
  expect(ghost.position.x).toBeCloseTo(samples[0][1]+game.time-1,4);
  expect(frame.mock.lastCall?.[0]).toMatchObject({lapGhost:true,personalBest:40,timeTrial:false,splitDelta:undefined});
  game.pause(true);
  const pausedX=ghost.position.x;
  advance(.15);expect(ghost.position.x).toBe(pausedX);
  game.pause(false);
  me.finished=true;
  advance(.1);
  expect(ghost.visible).toBe(false);
  const result=finish.mock.lastCall?.[0];
  expect(result).toMatchObject({lapGhost:true,personalBest:40,timeTrial:false,online:false});
  expect(result.racers).toHaveLength(6);
  const report=renderToStaticMarkup(createElement(RaceDebrief,{result}));
  expect(report).toContain('LAP GHOST · 0:40.00');
  game.showGarage();
  expect(ghost.parent).toBeNull();expect(dispose).toHaveBeenCalledOnce();expect(game.ghostRecorder).toBeNull();
  game.startLocal('skanderbeg','pro');game.followCircuitPace();
  expect(game.ghostVisual).toBeNull();
  game.networkState({trackId:track.id,status:'countdown',racers:structuredClone(game.racers),elapsed:0,startsAt:3000,serverNow:0},'you');
  game.followCircuitPace();game.enableLapGhost();expect(game.ghostRecorder).toBeNull();
 } finally { localStorage.removeItem(key); }
});

it('shows one bounded racing line ahead of the local kart and releases it on change of session',()=>{
 game.startLocal('tirana-brryli','rookie');
 game.followCircuitPace();game.setDrivingLine('full');
 const mesh=game.drivingLine.mesh,dispose=vi.spyOn(mesh,'dispose');
 game.countdown=0;game.state='racing';advance(.1);
 expect(mesh.count).toBeGreaterThan(0);
 expect(mesh.count).toBeLessThanOrEqual(48);
 expect(mesh.parent).toBe(game.world);
 game.setRearView(true);advance(.1);
 expect(mesh.visible).toBe(false);
 game.setRearView(false);advance(.1);
 expect(mesh.visible).toBe(true);
 game.pause(true);game.setDrivingLine('off');
 expect(dispose).toHaveBeenCalledOnce();
 expect(mesh.parent).toBeNull();
 game.setDrivingLine('corners');
 const replacement=game.drivingLine.mesh;
 game.showGarage();
 expect(replacement.parent).toBeNull();
 expect(game.drivingLine).toBeUndefined();
 game.startLocal('tirana-brryli','rookie',false,true);
 game.followCircuitPace();game.setDrivingLine('full');
 expect(game.drivingLine).toBeUndefined();
});

it('routes independent Career events through the full local rival policy and releases the racing line',async()=>{
 const sim=await import('./simulation.mjs');
 const tick=vi.spyOn(sim,'stepRace');
 const loadout={driver:'turi',ammo:'single',shield:'single'};
 for(const id of ['cup-llagami','return-tirana-brryli']){
  game.startStreetCareer(id,'pro',loadout);
  expect(game.track.id).toBe(id);
  game.setDrivingLine('corners');
  expect(game.drivingLine.mesh.parent).toBe(game.world);
  expect(game.circuitPace).toBeFalsy();
  game.state='racing';game.countdown=0;advance(.2);
  expect(tick.mock.lastCall?.[5]).toEqual({localTrackRivals:true,localSteeringPolish:true});
  expect(game.racers.filter((r:any)=>r.ai)).toHaveLength(5);
  game.racers[0].finished=true;advance(.1);
  expect(finish.mock.lastCall?.[0]).toMatchObject({trackId:id,online:false});
  expect(game.drivingLine).toBeUndefined();
  game.showGarage();
 }
 expect(sim.TRACKS).toHaveLength(20);
 tick.mockRestore();
});

it('records a private Career benchmark and split clock without writing an abandoned lap to disk', async()=>{
 const {careerArchive,careerGhostKey}=await import('./careerTiming.mjs');
 const loadout={driver:'turi',ammo:'single',shield:'single'};
 game.startLocal('tirana-brryli','pro');
 game.enableCareerGhost();expect(game.ghostRecorder).toBeNull();
 game.startStreetCareer('cup-llagami','pro',loadout);
 const me=game.racers[0],key=careerGhostKey(game.track,game.kartId);
 const ghost={version:1,time:40,sectors:[10,10,10,10],samples:[[0,me.x+10,me.z,0,1],[40,me.x+50,me.z,.5,3]]};
 const original=JSON.stringify([{key,ghost}]);
 localStorage.setItem(careerArchive,original);
 try {
  game.enableCareerGhost();const kart=game.ghostVisual;
  game.enableCareerGhost();expect(game.ghostVisual).toBe(kart);
  expect(game.ghostRecorder.key).toBe(key);
  expect(game.racers).toHaveLength(6);
  game.countdown=0;game.state='racing';game.time=21;
  me.lap=1;me.lapStartedAt=1;me.telemetry.sectors=[9,10.5];
  advance(.2);
  expect(frame.mock.lastCall?.[0]).toMatchObject({lapGhost:true,personalBest:40,splitDelta:-.5});
  expect(kart.visible).toBe(true);
  me.telemetry.valid=false;advance(.2);
  expect(frame.mock.lastCall?.[0].splitDelta).toBeNull();
  game.showGarage();
  expect(kart.parent).toBeNull();
  expect(game.ghostRecorder).toBeNull();
  expect(game.ghostMemory.size).toBe(0);
  game.startStreetCareer('return-tirana-brryli','pro',loadout);
  game.enableCareerGhost();expect(game.ghostRecorder.best).toBeNull();
  expect(localStorage.getItem(careerArchive)).toBe(original);
 } finally {localStorage.removeItem(careerArchive);}
});

it('upgrades a live kart without replaying an old impact or resetting the suspension and driver', () => {
 // Use the production cloning and swapping path with lightweight rig sources.
 delete game.cloneKart;
 game.driverModels=[new T.Group(),new T.Group()];
 const chassis=new T.Group(),body=new T.Group();
 body.name='body';chassis.add(body);
 game.kartLowModels.set('apex',chassis);
 game.startStreetCareer('cup-llagami','pro',{driver:'helmet'});
 const me=game.racers[0],old=game.visuals.get(me.id),before=game.rigs.get(old);
 const crash=vi.fn();
 game.effects={crash,update:vi.fn(),dispose:vi.fn()};
 me.impactId=7;
 before.lastImpact=7;before.crashAge=.21;before.kickSize=.53;
 before.motion.steering=.41;before.motion.wheelAngles[2]=1.25;
 const release=vi.fn();before.driver.root.userData.releaseKartDriver=release;
 game.kartModels.set('apex',chassis.clone());
 advance(.05);
 const current=game.visuals.get(me.id),after=game.rigs.get(current);
 expect(current).not.toBe(old);
 expect(after.motion).toBe(before.motion);
 expect(after.motion.steering).toBe(.41);
 expect(after.motion.wheelAngles[2]).toBe(1.25);
 expect(after.driver).toBe(before.driver);
 expect(after.driver.root.parent).toBe(after.body);
 expect(after.exhaust).toBe(before.exhaust);
 expect(release).not.toHaveBeenCalled();
 expect(after.crashAge).toBe(.21);
 expect(after.kickSize).toBe(.53);
 expect(crash).not.toHaveBeenCalled();
 me.impactId++;
 advance(.10);
 expect(crash).toHaveBeenCalledTimes(1);
});

it('mounts the optional line on the live city sprint and hides it on a missed gate, rear view and exit',async()=>{
 const {loadAliDemiAstirSprint}=await import('./aliDemiAstirSprint.mjs');
 const {planCityBranchSprint}=await import('./cityBranchSprint.mjs');
 const routes=loadAliDemiAstirSprint()!.routes,plan=planCityBranchSprint(routes)!;
 // Skip the asset-heavy city collision bake. Keep the real mapped route,
 // six drivers, HUD frame, step dispatch and instanced arrows.
 game.branchCache={routes,plan,collisions:{move(){},recover(){}}};
 game.decorateForkGate=()=>{};
 game.startBranchSprint(routes);
 game.setDrivingLine('full');
 game.state='racing';game.countdown=0;
 advance(.2);
 const mesh=game.drivingLine.mesh;
 expect(mesh.visible).toBe(true);
 expect(mesh.count).toBeGreaterThan(0);
 expect(mesh.count).toBeLessThanOrEqual(48);
 expect(frame.mock.lastCall?.[0].openSprint.guide).toBeTruthy();
 game.setRearView(true);advance(.15);
 expect(mesh.visible).toBe(false);
 game.setRearView(false);
 const gate=plan.commonGates[0];
 Object.assign(game.racers[0],{x:gate.x+gate.dx*3,z:gate.z+gate.dz*3});
 advance(.2);
 expect(mesh.visible).toBe(false);
 expect(frame.mock.lastCall?.[0].openSprint.guide.label).toBe('Missed gate');
 // Step the real driver through every common timing plane. Only physically
 // crossing a branch gate can select that road, including after a miss.
 const driver=game.branchSprint.drivers[0],me=driver.racer;
 const cross=(g:typeof gate,offset=0)=>{
  const yaw=Math.atan2(g.dx,g.dz);
  Object.assign(me,{x:g.x-g.dx*.05-g.dz*offset,z:g.z-g.dz*.05+g.dx*offset,
    yaw,velocityYaw:yaw,speed:10});
  driver.step({throttle:true});
 };
 for(const g of plan.commonGates)cross(g);
 advance(.15);
 expect(frame.mock.lastCall?.[0].openSprint.choices).toHaveLength(2);
 const choice=plan.variant.alternate.choice;
 cross(choice,choice.halfWidth+.4);
 advance(.15);
 const missed=frame.mock.lastCall?.[0].openSprint;
 expect(missed.guide.label).toBe('Missed gate');
 expect(missed.route).toBeNull();
 expect(missed.choices).toBeUndefined();
 cross(choice);
 advance(.15);
 expect(frame.mock.lastCall?.[0].openSprint.route).toBe('alternate');
 expect(frame.mock.lastCall?.[0].openSprint.choices).toBeUndefined();
 game.showGarage();
 expect(game.drivingLine).toBeUndefined();
 expect(mesh.parent).toBeNull();
},60000);

it('shares the capped lens across cuts and live frames and freezes the paused camera',()=>{
 game.startLocal(game.track.id,'pro');
 const r=game.racers[0],v=game.visuals.get(r.id);
 Object.assign(r,{speed:48,yawRate:1,velocityYaw:r.yaw+.35});
 game.rigs.set(v,{motion:{boost:1,height:0}});
 game.snapCamera();
 expect(game.camera.fov).toBe(64.25);
 game.placeKartCamera(v,r,1/60);
 expect(game.camera.fov).toBe(64.25);
 const pose=game.camera.position.clone(),rotation=game.camera.quaternion.clone();
 game.rigs.delete(v);
 game.pause(true);
 advance(.5);
 expect(game.camera.position).toEqual(pose);
 expect(game.camera.quaternion.equals(rotation)).toBe(true);
 expect(game.camera.fov).toBe(64.25);
 game.pause(false);
 expect([game.chase.bank,game.chase.fovExtra]).toEqual([0,0]);
 game.reducedMotion=true;
 game.snapCamera();
 expect([game.camera.fov,game.chase.bank]).toEqual([60,0]);
});

it('rides actual suspension once in either eye mount and keeps cockpit pitch fixed',()=>{
 game.startLocal(game.track.id,'pro');
 const r=game.racers[0],v=game.visuals.get(r.id);
 const body=new T.Group(),eyeMount=new T.Group(),motion={height:0,boost:1};
 v.add(body);body.add(eyeMount);eyeMount.position.y=1;
 game.rigs.set(v,{motion,body,eyeMount,driverEye:new T.Vector3(0,1,0)});
 Object.assign(r,{speed:48,suspension:{height:0}});
 game.setCameraMode('driver');
 const level=game.camera.getWorldDirection(new T.Vector3()),baseY=game.camera.position.y;
 game.motionTime+=.35;
 game.placeKartCamera(v,r,1/30);
 expect(game.camera.position.y).toBe(baseY);
 body.position.y=motion.height=.08;
 game.placeKartCamera(v,r,1/60);
 const lifted=game.camera.position.y;
 expect(lifted).toBeGreaterThan(baseY);
 expect(lifted).toBeLessThan(baseY+motion.height);
 expect(game.camera.getWorldDirection(new T.Vector3()).distanceTo(level)).toBeLessThan(1e-8);
 v.add(eyeMount);
 game.placeKartCamera(v,r,1/120);
 expect(game.camera.position.y).toBeCloseTo(lifted);
 game.reducedMotion=true;
 game.placeKartCamera(v,r,1/60);
 expect(game.camera.position.y).toBe(baseY);
 expect(game.camera.fov).toBe(96);
 game.rigs.delete(v);
});

it('presents a recovered kart and its chase camera at the new pose on the very first rendered frame',()=>{
 game.startLocal('tirana-prokop-mima','pro');
 game.countdown=0;game.state='racing';
 const me=game.racers[0],v=game.visuals.get(me.id);
 // Simulate a spun kart whose old display pose is well off the landing line.
 v.position.set(me.x+14,0,me.z+10);v.rotation.y=me.yaw+Math.PI;
 const reset=vi.spyOn(game.chase,'reset');
 game.queueRecovery();
 advance(.05);
 expect(me.recoveryAt).toBeGreaterThan(0);
 expect(v.position.x).toBeCloseTo(me.x,5);
 expect(v.position.z).toBeCloseTo(me.z,5);
 expect(Math.cos(v.rotation.y-me.yaw)).toBeCloseTo(1,5);
 expect(game.camera.position.distanceTo(v.position)).toBeLessThan(10);
 expect(reset).toHaveBeenCalledOnce();
 advance(.1);
 expect(reset).toHaveBeenCalledOnce();
});

it('sets up each Cup leg, preserves driver identity on a reversed grid and restores normal races',async()=>{
 const {CUP_GRID,CUP_STAGES}=await import('./tiranaCup.mjs');
 const rounds:{trackId:string;order:string[]}[]=[];
 let initial:unknown;
 for(const [index,stage] of CUP_STAGES.entries()){
  game.startTiranaCup(rounds);
  expect(game.track.id).toEqual(stage.id);
  expect(game.track.lapLimit).toBe(1);
  expect(game.network).toBe(false);
  expect(game.gridLaunch).toBeDefined();
  expect(!!game.rivalRun).toBe(index===1);
  expect(!!game.corners).toBe(index!==1);
  const roster=game.racers.map((r:any)=>[r.id,r.kartId,r.color]);
  if(!index)initial=roster;
  else expect(roster).toEqual(initial);
  expect(game.racers[0].slot).toBe(index?5:0);
  game.setDrivingLine('corners');
  expect(game.drivingLine).toBeTruthy();
  game.pause(true);advance(.2);
  expect(game.countdown).toBe(3);
  game.pause(false);advance(3.4);
  expect(game.racers.some((r:any)=>r.ai&&r.speed>0)).toBe(true);
  rounds.push({trackId:stage.id,order:CUP_GRID.slice()});
 }
 expect(()=>game.startTiranaCup(rounds)).toThrow();
 game.showGarage();
 game.startLocal('tirana-brryli','pro');
 expect(game.track.lapLimit).toBeUndefined();
 expect(game.racers[0].slot).toBe(0);
 expect(game.rivalRun).toBeUndefined();
 expect(game.drivingLine).toBeUndefined();
});

it('runs Rocket Rush on the selected circuit, latches taps, clears them on pause and leaves no equipment behind',()=>{
 game.startRocketRush('tirana-prokop-mima');
 expect(game.inRocketRush).toBe(true);
 expect(game.racers.map((r:any)=>r.slot)).toEqual([5,0,1,2,3,4]);
 expect(game.racers.every((r:any)=>r.raceItem==='rocket')).toBe(true);
 game.countdown=0;game.state='racing';
 const me=game.racers[0];
 game.queueRushTap('shield');game.queueRushTap('useItem');
 game.pause(true);advance(.2);game.pause(false);advance(.1);
 expect(me.itemShield).toBe(0);
 expect(me.rush.shots).toBe(0);
 game.queueRushTap('shield');game.queueRushTap('useItem');
 game.queueRushTap('useItem');
 game.input.throttle=true;
 advance(.15);
 expect(me.rush.shots).toBe(1);
 expect(me.itemShield).toBeGreaterThan(.85);
 const snapshot=frame.mock.lastCall?.[0].rush;
 expect(snapshot.shots).toBe(1);
 const reload=me.rush.reload;
 game.pause(true);advance(.35);
 expect(me.rush.reload).toBe(reload);
 game.pause(false);advance(.1);
 expect(snapshot.reload).toBeGreaterThan(me.rush.reload);
 game.finish();
 expect(finish.mock.lastCall?.[0].rush.shots).toBe(1);
 game.startLocal('tirana-prokop-mima','pro');
 expect(game.inRocketRush).toBe(false);
 expect(game.racers.every((r:any)=>!r.rush&&!r.itemShield&&!r.raceItem)).toBe(true);
});

it('Rush frames the road behind and latches the first firing direction independently from camera and shield',()=>{
 game.startRocketRush('tirana-prokop-mima');
 game.countdown=0;game.state='racing';
 const me=game.racers[0];
 game.setRearView(true);
 advance(.1);
 const gaze=game.camera.getWorldDirection(new T.Vector3());
 expect(gaze.x*Math.sin(me.yaw)+gaze.z*Math.cos(me.yaw)).toBeLessThan(-.95);
 game.queueRushTap('shootBack');
 game.setRearView(false);
 game.queueRushTap('useItem');
 game.queueRushTap('shield');
 advance(.1);
 expect(me.rush.rearShots).toBe(1);
 expect(me.rush.shots).toBe(1);
 expect(me.itemShield).toBeGreaterThan(0);
 expect(me.itemRocket.vx*Math.sin(me.yaw)+me.itemRocket.vz*Math.cos(me.yaw)).toBeLessThan(-50);
 game.finish();
 expect(finish.mock.lastCall?.[0].rush.rearShots).toBe(1);
 game.startRocketRush('tirana-brryli');
 expect(game.racers[0].rush.rearShots).toBe(0);
});

it('fits one local guest to the closest AI kart and leaves the player and online grid alone', async () => {
 const [{KartDriver},{TuriKartDriver},rivals,{GLTFLoader},{readFileSync},{ARENA_CIVILIAN_CHARACTERS}] = await Promise.all([
  import('./KartDriver'), import('./TuriKartDriver'), import('../shared/localRivals.mjs'),
  import('three/examples/jsm/loaders/GLTFLoader.js'), import('node:fs'), import('../../config/arenaCivilianCharacters.mjs')
 ]);
 const profile=ARENA_CIVILIAN_CHARACTERS[0];
 const loader=new GLTFLoader();
 loader.register(()=>({ name:'NO_TEXTURES',loadTexture:async()=>new T.Texture() }));
 const root=(await loader.parseAsync(Uint8Array.from(readFileSync('public'+profile.url)).buffer,'')).scene;
 root.userData.arenaDetail=true;
 root.userData.playerCharacterId=profile.id;
 const lease={ready:Promise.resolve(),take:vi.fn(()=>({root,profile})),dispose:vi.fn()};
 const request=vi.spyOn(rivals,'loadLocalRivals').mockReturnValue(lease);
 try {
  game.me='self';
  game.racers=['self','far','near'].map((id,slot)=>({
    id,slot,x:[1,20,2][slot],z:0,yaw:0,kartId:'oopi',color:'#fa3322',
    steering:0,acceleration:0,speed:0,yawRate:0,braking:false,throttle:0
  }));
  game.cloneKart=()=>{
   const kart=new T.Group();
   const driver=new KartDriver(new T.Group(),'#fa3322');
   kart.add(driver.root);
   game.rigs.set(kart,{body:kart,driver});
   return kart;
  };
  game.addRacers();
  await lease.ready;
  expect(request).toHaveBeenCalledWith('kartroyale',['near']);
  const driver=(id:string)=>game.rigs.get(game.visuals.get(id)).driver;
  expect(driver('near')).toBeInstanceOf(TuriKartDriver);
  expect(driver('near').root.parent).toBe(game.visuals.get('near'));
  expect(driver('near').root.userData.characterId).toBe(profile.id);
  expect(driver('self')).toBeInstanceOf(KartDriver);
  expect(driver('far')).toBeInstanceOf(KartDriver);
  game.network=true;
  game.addRacers();
  expect(request).toHaveBeenCalledTimes(1);
 } finally { request.mockRestore(); }
},120000);
