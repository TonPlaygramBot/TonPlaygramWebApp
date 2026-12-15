import assert from 'node:assert/strict';
import {test} from 'node:test';
import {createRequire} from 'node:module';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import * as royaleSupply from '../webapp/src/games/tiranastreets-november/battle-royale/royaleSupply.mjs';
import * as royaleReplay from '../webapp/src/games/tiranastreets-november/battle-royale/royaleReplay.mjs';
import * as royaleStarter from '../webapp/src/games/tiranastreets-november/battle-royale/royaleStarter.mjs';
import * as startingLoadout from '../webapp/src/games/tiranastreets-november/startingLoadout.mjs';
import * as engine from '../webapp/src/games/tiranastreets-november/shared/engine.mjs';
import * as simulation from '../webapp/src/games/tiranastreets-november/street-career/StreetSimulation.mjs';
import * as careerStorage from '../webapp/src/games/tiranastreets-november/street-career/careerStorage.mjs';
import {LANA_WALK_STOPS} from '../webapp/src/games/tiranastreets-november/street-career/lanaBridgeWalk.mjs';
import * as mapCore from '../webapp/src/games/tiranastreets-november/map/mapCore.mjs';
import {navigationGuidance} from '../webapp/src/games/tiranastreets-november/map/navigationGuidance.mjs';
import {DISPATCH_STOPS} from '../webapp/src/games/tiranastreets-november/street-career/dispatchStops.mjs';
import {STREET_LIFE} from '../webapp/src/games/tirana-street-life/registry.mjs';
import * as world from '../webapp/src/games/tiranastreets-november/shared/world.mjs';
import * as refresh from '../webapp/src/games/tiranastreets-november/street-career/streetRouteRefresh.mjs';
import * as operation from '../webapp/src/games/tiranastreets-november/street-career/operationRoute.mjs';
import {BRIDGE} from '../webapp/src/games/tirana-tabakeve/quarterCore.mjs';

const noop=()=>{};
const ts=createRequire(new URL('../webapp/package.json',import.meta.url))('typescript');
const src=new URL('../webapp/src/games/tiranastreets-november/street-career/StreetCareerRuntime.ts',import.meta.url);
const js=ts.transpileModule(readFileSync(src,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
function loadRuntime(){
  // Exercise the actual TS runtime construction/replacement and simulation,
  // with only browser, renderer and storage plumbing mocked.
  const imports={
    '../battle-royale/royaleSupply.mjs':royaleSupply,
    '../battle-royale/royaleReplay.mjs':royaleReplay,
    '../battle-royale/royaleStarter.mjs':royaleStarter,
    '../shared/engine.mjs':engine,
    './StreetSimulation.mjs':simulation,
    './careerStorage.mjs':careerStorage,
    './campaignCore.mjs':{createCampaign:()=>({
      load:()=>({completed:[],loadout:{inventory:{}}}),apply:noop,abandon:p=>p,saveExplore:p=>p
    })},
    '../shared/weapons.mjs':{ensureStarterWeapons:noop},
    '../startingLoadout.mjs':startingLoadout,
    './settings':{loadSettings:()=>({})},
    './checkpointCore.mjs':{restoreCheckpoint:noop,restorePickupState:noop,rollbackPickupState:noop},
    './StreetInput':{StreetInput:class{setEnabled(){} releaseAll(){}}},
    './StreetRenderer':{StreetRenderer:class{
      renderer={domElement:{addEventListener:noop}};
      setQuality(){} setRoute(){}
    }},
    '../audio':{CityAudio:class{}},
    '../radio/VehicleRadio':{VehicleRadio:class{}},
    '../renderSettings':{FramePacer:class{}},
    './pausedRenderBudget.mjs':{PausedRenderBudget:class{}},
    './streetRouteRefresh.mjs':refresh,
    './operationRoute.mjs':operation,
    '../map/mapCore.mjs':mapCore,
    '../shared/world.mjs':world
  };
  const exports={};
  runInNewContext(js,{
    exports,require:id=>imports[id]||{},requestAnimationFrame:noop,performance,
    document:{addEventListener:noop},window:{addEventListener:noop}
  },{filename:src.pathname});
  const {StreetCareerRuntime}=exports;
  Object.assign(StreetCareerRuntime.prototype,{emit:noop,persist:noop,snapshot:noop,resume:noop});
  return StreetCareerRuntime;
}
function atObservation(runtime,point){
  const sim=runtime.simulation;
  const x=point.x-Math.cos(BRIDGE.yaw),z=point.z-Math.sin(BRIDGE.yaw);
  Object.assign(sim.player,{x,z});
  Object.assign(sim.body,{grounded:true,y:sim.world.surface(x,z)+.08,
    yaw:Math.atan2(x-point.x,z-point.z),pitch:0,aim:false});
  return sim.candidates().find(a=>a.kind==='civic-lana');
}

const atFirstObservation=runtime=>atObservation(runtime,LANA_WALK_STOPS[0]);

test('a saved Vila Sass pin keeps counting down after walking beyond the mapped road',()=>{
  const runtime=new (loadRuntime())({},noop);
  const player=runtime.state.players.local;
  const square=DISPATCH_STOPS.find(stop=>stop.id==='square');
  player.x=square.x;
  player.z=square.z;
  const site=STREET_LIFE.storefronts.find(site=>site.id==='node/3836112219');
  assert.equal(site.name,'Vila Sass');
  const storage=new Map();
  const port={setItem:storage.set.bind(storage),getItem:storage.get.bind(storage)};
  assert.ok(mapCore.writeFavorites(port,[{...site,id:'retail:'+site.id}],world.WORLD));
  const [saved]=mapCore.readFavorites(port,world.WORLD);
  runtime.setDestination(saved);
  const curb=runtime.route.at(-1);
  const gap=Math.hypot(curb.x-saved.x,curb.z-saved.z);
  assert.ok(runtime.route.length>2&&gap>23);
  const guide=()=>navigationGuidance(runtime.route,player,runtime.destination);
  assert.ok(guide().remaining>gap);
  for(const metres of [20,15,10,7.5,5]){
    player.x=saved.x+(curb.x-saved.x)*metres/gap;
    player.z=saved.z+(curb.z-saved.z)*metres/gap;
    runtime.updateNavigation();
    const hint=guide();
    assert.equal(hint.direction,metres>6?'destination':'arrive');
    assert.ok(Math.abs(hint.remaining-metres)<.001);
    assert.equal(hint.offRoute,false);
    // Directions must not append a fictitious segment through the building.
    const end=runtime.route.at(-1);
    assert.ok(Math.hypot(end.x-saved.x,end.z-saved.z)>23);
  }
  runtime.setDestination(null);
  assert.equal(guide(),null);
});

test('a framing reset keeps the current heading and only applies to a running city',()=>{
  const runtime=new (loadRuntime())({},noop);
  const renderer=runtime.renderer;
  renderer.yaw=1.42;
  renderer.pitch=-.8;
  runtime.ready=true;
  for(const flag of ['paused','graphicsError','disposed']){
    runtime[flag]=true;
    runtime.levelCamera();
    assert.equal(renderer.pitch,-.8);
    runtime[flag]=false;
  }
  runtime.levelCamera();
  assert.equal(renderer.pitch,0);
  assert.equal(renderer.yaw,1.42);
});

test('the actual runtime never enables the Lana prompt on preview mount or full-world replacement',()=>{
  const Runtime=loadRuntime();
  const preview=new Runtime({},noop,undefined,undefined,true);
  assert.equal(preview.simulation.civicWalkTask(),undefined);
  assert.equal(atFirstObservation(preview),undefined);
  const initial=preview.simulation;
  // explore() can still take the replacement path when the explorer is down.
  preview.ready=true;preview.state.players.local.health=0;
  preview.explore();
  assert.notEqual(preview.simulation,initial);
  assert.equal(preview.simulation.civicWalkTask(),undefined);
  assert.equal(atFirstObservation(preview),undefined);
});
test('normal same-world mode switching hides rather than destroys progress; replacement starts fresh',()=>{
  const Runtime=loadRuntime();
  const normal=new Runtime({},noop);
  const first=atFirstObservation(normal);
  assert.equal(first?.targetId,LANA_WALK_STOPS[0].id);
  assert.equal(normal.simulation.execute('interact',first.targetId),false,'constructor leaves the sim paused');
  normal.simulation.resume();
  assert.equal(normal.simulation.execute('interact',first.targetId),true);
  const current=normal.simulation;
  current.finishInteract(current.body.action);
  current.body.action=null;
  assert.equal(current.civicWalkTask()?.point,LANA_WALK_STOPS[1]);
  assert.equal(current.beginMission('first-shift'),true);
  assert.equal(current.civicWalkTask(),undefined);
  normal.ready=true;normal.explore();
  assert.equal(normal.simulation,current);
  assert.equal(normal.simulation.civicWalkTask()?.point,LANA_WALK_STOPS[1]);
  normal.state.players.local.health=0;normal.explore();
  assert.notEqual(normal.simulation,current);
  assert.equal(normal.simulation.civicWalkTask()?.point,LANA_WALK_STOPS[0]);
});

function visit(runtime,point){
  runtime.simulation.resume();
  const action=atObservation(runtime,point);
  Object.assign(runtime.simulation.intent,{yaw:runtime.simulation.body.yaw,pitch:0});
  assert.equal(action?.targetId,point.id);
  assert.equal(runtime.simulation.execute('interact',action.targetId),true);
  for(let i=0;i<30;i++)runtime.simulation.step(1/60);
  runtime.updateNavigation();
}

test('a task-owned route advances automatically and clears after the second observation',()=>{
  const runtime=new (loadRuntime())({},noop);
  const [first,second]=LANA_WALK_STOPS;
  const task=runtime.simulation.civicWalkTask();
  runtime.setDestination({...first},task.followStopId);
  assert.equal(runtime.destination.id,first.id);
  visit(runtime,first);
  assert.equal(runtime.destination.id,second.id);
  assert.ok(runtime.route.length>1);
  const end=runtime.route.at(-1);
  assert.ok(Math.hypot(end.x-second.x,end.z-second.z)<2);
  visit(runtime,second);
  assert.equal(runtime.destination,null);
  assert.equal(runtime.routeNotice,'');
  assert.equal(runtime.route.length,0);
});

test('same-ID manual/favorite routes stay put, even after both stops',()=>{
  const [first,second]=LANA_WALK_STOPS;
  const store=new Map();
  const storage={getItem:key=>store.get(key)??null,setItem:(key,value)=>store.set(key,value)};
  const currentFavorite={...first,name:'Pamja nga ura'};
  assert.equal(mapCore.writeFavorites(storage,[currentFavorite],world.WORLD),true);
  const [restoredFavorite]=mapCore.readFavorites(storage,world.WORLD);
  assert.equal(restoredFavorite.id,first.id);
  for(const favorite of [currentFavorite,restoredFavorite]){
    const runtime=new (loadRuntime())({},noop);
    runtime.setDestination({...first},first.id);
    runtime.setDestination(favorite);
    visit(runtime,first);
    assert.equal(runtime.simulation.civicWalkTask()?.point?.id,second.id);
    assert.equal(runtime.destination,favorite);
    visit(runtime,second);
    assert.equal(runtime.destination,favorite);
  }
});

test('clearing a task route or detouring into First Shift never restores it',()=>{
  const [first,second]=LANA_WALK_STOPS;
  const runtime=new (loadRuntime())({},noop);
  runtime.setDestination(first,first.id);
  runtime.setDestination(null);
  visit(runtime,first);
  assert.equal(runtime.destination,null);
  runtime.setDestination(second,second.id);
  assert.equal(runtime.switchMission('first-shift'),true);
  assert.equal(runtime.destination,null);
  runtime.updateNavigation();
  assert.equal(runtime.simulation.civicWalkTask(),undefined);
  runtime.ready=true;runtime.explore();
  runtime.updateNavigation();
  assert.equal(runtime.destination,null);
  assert.equal(runtime.simulation.civicWalkTask()?.point?.id,second.id);
});

test('following Market navigates its stages without advancing Lana or overriding manual destination',()=>{
  const runtime=new (loadRuntime())({},noop), sim=runtime.simulation;
  const pickup=sim.marketDeliveryTask().point;
  runtime.setDestination({...pickup},pickup.id);
  assert.equal(runtime.destination.id,pickup.id);
  sim.marketDelivery.visit(pickup.id);
  runtime.updateNavigation();
  assert.match(runtime.destination.id,/^civic:market:vehicle:/);
  const marked=sim.state.cars.find(c=>'civic:market:vehicle:'+c.id===runtime.destination.id);
  const previousId=runtime.destination.id;
  marked.x+=1;
  sim.player.x+=1;
  runtime.updateNavigation();
  assert.equal(runtime.destination.id,previousId);
  assert.equal(runtime.destination.x,marked.x,'refresh position if the same parked car has moved');
  assert.equal(sim.civicWalkTask().point.id,LANA_WALK_STOPS[0].id);
  const car=sim.state.cars.find(c=>c.id==='car-local');
  sim.marketDelivery.enter(car);
  sim.player.carId=car.id;
  runtime.updateNavigation();
  assert.equal(runtime.destination.id,'civic:market:park');
  assert.deepEqual([...Object.values(runtime.route.at(-1))],[596,95]);
  sim.marketDelivery.exit({...car,x:596,z:95,speed:0});
  sim.player.carId=null;
  runtime.updateNavigation();
  assert.equal(runtime.destination.id,'civic:market:handoff');
  const manual={...runtime.destination,name:'Ruajtur'};
  runtime.setDestination(manual);
  sim.marketDelivery.visit('civic:market:handoff');
  runtime.updateNavigation();
  assert.equal(runtime.destination,manual);
});

test('time trials own only followed pins, release them on cancellation and leave courier jobs alone',()=>{
  const Runtime=loadRuntime(),runtime=new Runtime({},noop);
  const sim=runtime.simulation,trials=sim.roadTrials;
  const cross=()=>trials.tick(20,{...trials.target,carId:'car-local',speed:6,health:100},50);
  assert.equal(runtime.trialAction('pyramid'),false,'loading');
  runtime.ready=true;
  assert.ok(runtime.trialAction('pyramid'));
  assert.equal(runtime.destination.id,'trial:pyramid:0');
  assert.equal(runtime.dispatchAction('local'),false);
  cross();
  runtime.updateNavigation();
  assert.equal(runtime.destination.id,'trial:pyramid:1');
  const manual={...runtime.destination,name:'Saved favourite'};
  runtime.setDestination(manual);
  cross();
  runtime.updateNavigation();
  assert.equal(runtime.destination,manual);
  assert.ok(runtime.trialAction('track'));
  assert.equal(runtime.destination.id,'trial:pyramid:2');
  assert.ok(runtime.trialAction('cancel'));
  assert.equal(runtime.destination,null);
  assert.ok(runtime.trialAction('toptani'));
  for(let i=0;i<5;i++){
    cross();
    runtime.updateNavigation();
  }
  assert.equal(runtime.destination,null);
  assert.equal(runtime.route.length,0);
  assert.ok(sim.dispatch.start('local',sim.player));
  assert.equal(runtime.trialAction('toptani'),false);
  assert.equal(sim.dispatch.active.kind,'local');
  const preview=new Runtime({},noop,undefined,undefined,true);
  preview.ready=true;
  assert.equal(preview.trialAction('toptani'),false);
});
