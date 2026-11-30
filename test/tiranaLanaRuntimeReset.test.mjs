import assert from 'node:assert/strict';
import {test} from 'node:test';
import {createRequire} from 'node:module';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import * as engine from '../webapp/src/games/tiranastreets-november/shared/engine.mjs';
import * as simulation from '../webapp/src/games/tiranastreets-november/street-career/StreetSimulation.mjs';
import {LANA_WALK_STOPS} from '../webapp/src/games/tiranastreets-november/street-career/lanaBridgeWalk.mjs';
import {BRIDGE} from '../webapp/src/games/tirana-tabakeve/quarterCore.mjs';

const noop=()=>{};
const ts=createRequire(new URL('../webapp/package.json',import.meta.url))('typescript');
const src=new URL('../webapp/src/games/tiranastreets-november/street-career/StreetCareerRuntime.ts',import.meta.url);
const js=ts.transpileModule(readFileSync(src,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
function loadRuntime(){
  // Exercise the actual TS runtime construction/replacement and simulation,
  // with only browser, renderer and storage plumbing mocked.
  const imports={
    '../shared/engine.mjs':engine,
    './StreetSimulation.mjs':simulation,
    './campaignCore.mjs':{createCampaign:()=>({
      load:()=>({completed:[],loadout:{inventory:{}}}),apply:noop,abandon:p=>p
    })},
    '../shared/weapons.mjs':{ensureStarterWeapons:noop},
    '../startingLoadout.mjs':{applyStartingLoadout:noop},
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
    './streetRouteRefresh.mjs':{StreetRouteRefresh:class{clear(){}}}
  };
  const exports={};
  runInNewContext(js,{
    exports,require:id=>imports[id]||{},requestAnimationFrame:noop,
    document:{addEventListener:noop},window:{addEventListener:noop}
  },{filename:src.pathname});
  const {StreetCareerRuntime}=exports;
  Object.assign(StreetCareerRuntime.prototype,{emit:noop,persist:noop,snapshot:noop,resume:noop});
  return StreetCareerRuntime;
}
function atFirstObservation(runtime){
  const sim=runtime.simulation,point=LANA_WALK_STOPS[0];
  const x=point.x-Math.cos(BRIDGE.yaw),z=point.z-Math.sin(BRIDGE.yaw);
  Object.assign(sim.player,{x,z});
  Object.assign(sim.body,{grounded:true,y:sim.world.surface(x,z)+.08,
    yaw:Math.atan2(x-point.x,z-point.z),pitch:0,aim:false});
  return sim.candidates().find(a=>a.kind==='civic-lana');
}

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
