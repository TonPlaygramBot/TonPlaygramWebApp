import {test} from 'node:test';
import assert from 'node:assert/strict';
import {StreetWorld} from './spatialCore.mjs';
import {StreetSimulation} from './StreetSimulation.mjs';
import {planVault,vaultSample} from './wallTraversal.mjs';
import {cancelActions} from './playerCore.mjs';
import {createState,FREE_ROAM} from '../shared/engine.mjs';

const start={x:0,y:.08,z:0};
const panel=(options={},x=0,z=0)=>({
  id:'yard-wall:42:0:1',h:1.55,baseY:0,style:'masonry',
  p:[[x-2,z-.97],[x+2,z-.97],[x+2,z-.75],[x-2,z-.75]],...options
});
function testWorld(options,extra=[]){
  return new StreetWorld([panel(options),...extra],false);
}

test('climb clears the real top in both directions with a continuous supported landing',()=>{
  for(const style of ['masonry','stone','metal-rail','wire-mesh']){
    const world=testWorld({style});
    const plan=planVault(world,start,0,1.78);
    assert.ok(plan.climb&&plan.duration>.5);
    assert.deepEqual(vaultSample(plan,0),start);
    assert.ok(vaultSample(plan,.5).y>1.55);
    for(let i=0;i<=100;i++)assert.ok(world.clearance(vaultSample(plan,i/100),1.78));
    const back=world.vault(plan.landing,Math.PI,1.78);
    assert.ok(Math.hypot(back.x,back.z,back.y-start.y)<.001);
  }
});

test('no climb through a canopy, a tall or unrelated wall, a tree, a vehicle, or into a blocked yard',()=>{
  for(const options of [{h:2},{id:'building'},{fixture:true},{style:'hedge'}])
    assert.equal(testWorld(options).vault(start,0,1.78),null);
  const awning=panel({id:'awning',minY:2.55,h:2.78});
  assert.equal(testWorld({},[awning]).vault(start,0,1.78),null);
  assert.equal(testWorld({},[panel({id:'back'},0,-1)]).vault(start,0,1.78),null);
  assert.equal(testWorld({}).vault(start,0,1.23),null);
  assert.equal(planVault(testWorld({}),start,0,1.78,[{x:0,z:-3,heading:0}]),null);
});

test('the motor rechecks a moving car and releases control safely if the climb is interrupted',()=>{
  const state=createState([{id:'local',name:'Turi'}],FREE_ROAM.id,'royale-local-3d');
  const {x,z}=state.players.local;
  const sim=new StreetSimulation(state,new StreetWorld([panel({},x,z)],false),{civicWalk:false});
  sim.body.yaw=sim.intent.yaw=0;
  const fleet=[];
  sim.cars=()=>fleet;
  assert.equal(sim.resolve().find(a=>a.id==='vault')?.label,'CLIMB');
  assert.ok(sim.execute('vault'));
  for(let i=0;i<16;i++)sim.step(1/120);
  assert.ok(sim.body.y>.2);
  fleet.push({id:'arriving',x,z:z-3,heading:0});
  sim.step(1/120);
  assert.equal(sim.body.interaction,'free');
  assert.equal(sim.body.action,null);
  assert.equal(sim.player.z,z);
  fleet.length=0;
  assert.ok(sim.execute('vault'));
  for(let i=0;i<12;i++)sim.step(1/120);
  cancelActions(sim.player,sim.body);
  assert.equal(sim.body.grounded,false);
  for(let i=0;i<60;i++)sim.step(1/120);
  assert.ok(sim.body.grounded);
  assert.equal(sim.player.z,z);
  assert.ok(sim.execute('vault'));
  for(let i=0;i<120;i++)sim.step(1/120);
  assert.ok(sim.body.grounded);
  assert.ok(Math.abs(sim.player.z-z+1.85)<.001);
});
