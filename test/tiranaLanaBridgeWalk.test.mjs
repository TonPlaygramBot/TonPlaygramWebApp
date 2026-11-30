import assert from 'node:assert/strict';
import {test} from 'node:test';
import {BRIDGE,tabakeveBridgeHeight} from '../webapp/src/games/tirana-tabakeve/quarterCore.mjs';
import {StreetSimulation} from '../webapp/src/games/tiranastreets-november/street-career/StreetSimulation.mjs';
import {LANA_WALK_STOPS,LanaBridgeWalk} from '../webapp/src/games/tiranastreets-november/street-career/lanaBridgeWalk.mjs';
import {createState,FREE_ROAM} from '../webapp/src/games/tiranastreets-november/shared/engine.mjs';
import {WORLD} from '../webapp/src/games/tiranastreets-november/shared/world.mjs';
import {buildMapGraph,findMapRoute} from '../webapp/src/games/tiranastreets-november/map/mapCore.mjs';
const newState=()=>createState([{id:'local',name:'You'}],FREE_ROAM.id,'solo');
const poseAt=(sim,point,sign,yOverride)=>{
  const x=point.x+sign*Math.cos(BRIDGE.yaw),z=point.z+sign*Math.sin(BRIDGE.yaw),yaw=Math.atan2(x-point.x,z-point.z);
  Object.assign(sim.player,{x,z});const y=yOverride??sim.world.surface(x,z)+.08;
  Object.assign(sim.body,{grounded:true,y,yaw,pitch:0,aim:false});Object.assign(sim.intent,{yaw,pitch:0});
};
const runInteraction=sim=>{for(let i=0;i<30;i++)sim.step(1/60);};
const active=sim=>sim.resolve().find(a=>a.kind==='civic-lana');
test('both observation points lie on the authored deck and connect to the actual walk graph',()=>{
  for(const p of LANA_WALK_STOPS)assert.ok(Math.abs(tabakeveBridgeHeight(p.x,p.z)-p.y)<1e-9);
  const map=buildMapGraph(WORLD),spawn=newState().players.local;
  assert.equal(findMapRoute(map,spawn,LANA_WALK_STOPS[0]).reachable,true);
  const r=findMapRoute(map,...LANA_WALK_STOPS);assert.equal(r.reachable,true);assert.ok(r.distance<30);
});
test('stage state is ordered, idempotent, and private per run',()=>{
  const [a,b]=LANA_WALK_STOPS,one=new LanaBridgeWalk(),two=new LanaBridgeWalk();
  assert.equal(one.visit(b.id),null);
  assert.match(one.visit(a.id),/^1\/2/);
  assert.equal(one.visit(a.id),null);
  assert.equal(two.stop,a);
  assert.match(one.visit(b.id),/^2\/2/);
  assert.equal(one.visit(b.id),null);
  assert.ok(!one.mapTask().point);
});
test('the real free-roam simulation completes both contextual actions without a mission or economy change',()=>{
  const [a,b]=LANA_WALK_STOPS,sim=new StreetSimulation(newState());
  const snapshot=JSON.stringify({cash:sim.player.cash,inventory:sim.player.inventory,missionId:sim.state.missionId,index:sim.player.index});
  assert.equal(sim.civicWalkTask()?.point,a);
  poseAt(sim,a,-1);
  assert.equal(active(sim)?.targetId,a.id);
  assert.equal(sim.execute('interact',a.id),true);
  runInteraction(sim);assert.match(sim.body.notice,/^1\/2/);assert.equal(sim.civicWalkTask()?.point,b);
  poseAt(sim,b,1);
  assert.equal(sim.execute('interact',a.id),false);
  assert.equal(sim.execute('interact',b.id),true);
  runInteraction(sim);assert.match(sim.body.notice,/^2\/2/);assert.equal(active(sim),undefined);assert.ok(!sim.civicWalkTask()?.point);
  assert.equal(JSON.stringify({cash:sim.player.cash,inventory:sim.player.inventory,missionId:sim.state.missionId,index:sim.player.index}),snapshot);
  assert.equal(sim.state.lanaBridgeWalk,undefined);
});
test('the prompt is gated by deck height, aim, pause, mode and story-preview opt-out; moving invalidates an action',()=>{
  const [a,b]=LANA_WALK_STOPS,sim=new StreetSimulation(newState());
  poseAt(sim,a,-1,-1);assert.equal(active(sim),undefined);
  poseAt(sim,a,-1);sim.body.aim=true;assert.equal(active(sim),undefined);
  sim.body.aim=false;sim.pause();assert.equal(active(sim)?.enabled,false);sim.resume();
  const preview=new StreetSimulation(newState(),sim.world,{civicWalk:false});
  poseAt(preview,a,-1);assert.equal(preview.civicWalkTask(),undefined);assert.equal(active(preview),undefined);
  assert.equal(sim.execute('interact',a.id),true);
  poseAt(sim,b,1);runInteraction(sim);assert.equal(sim.civicWalkTask()?.point,a);
  assert.equal(sim.beginMission('first-shift'),true);assert.equal(sim.civicWalkTask(),undefined);
  poseAt(sim,a,-1);assert.equal(active(sim),undefined);
});
