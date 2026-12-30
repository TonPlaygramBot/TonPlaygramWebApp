import test from 'node:test';
import assert from 'node:assert/strict';
import {CareerMarch} from '../webapp/src/games/tiranastreets-november/street-career/city/careerMarch.mjs';
import {openCityEvents,enterPyramid} from '../webapp/src/games/tiranastreets-november/street-career/city/events.mjs';
import {toLocal,toWorld,districts} from '../webapp/src/games/tiranastreets-november/revolucion/cityWalk.mjs';

const events=openCityEvents(0), pyramid=events.find(e=>e.district===1);
const player=toWorld(1,{x:0,z:4.6});

test('only fresh Career on foot spawns facing the opening and checks static and traffic clearance',()=>{
  const sim={player:{x:42,z:6},body:{},intent:{},world:{clearance:()=>false},state:{cars:[]}};
  const ground=()=>7;
  assert.equal(enterPyramid(sim,{},0,ground),false);
  sim.world.clearance=()=>true;
  for (const profile of [{active:{}},{explore:{}},{city:{results:{1:{serial:pyramid.serial}}}}])
    assert.equal(enterPyramid(sim,profile,0,ground),false);
  assert.equal(sim.player.x,42);
  sim.state.cars.push(player);
  assert.equal(enterPyramid(sim,{},0,ground),false);
  sim.state.cars.length=0;
  assert.ok(enterPyramid(sim,{},0,ground));
  assert.ok(Math.abs(toLocal(1,sim.player).z-4.6)<.001);
  assert.equal(sim.body.y,7.08);
  assert.equal(sim.body.yaw,districts[1].yaw);
  assert.equal(sim.intent.yaw,sim.player.heading);
});

test('no changes to ordinary sessions and no second opening on recovery',()=>{
  for (const m of [new CareerMarch(pyramid),new CareerMarch(events.find(e=>e.district===4),30,true)]) {
    assert.equal(m.state.session.pyramidOpening,undefined);
    assert.equal(m.state.session.crowd.agents.filter(a=>a.mounted).length,4);
  }
  const m=new CareerMarch(pyramid,30,true);
  const u=m.state.session;
  u.crowd.line.recallPatrols=true;
  m.observe(.1,player,false);
  assert.equal(u.pyramidOpening.phase,'districts');
  assert.ok(u.crowd.agents.every(a=>!a.pyramidMove && !a.pyramidRunning));
  m.observe(.1,player,false);
  assert.equal(u.pyramidOpening.phase,'districts');
});

for (const count of [30,60]) test('Career roster and live street transition · '+count,()=>{
  const m=new CareerMarch(pyramid,count,true), u=m.state.session, agents=u.crowd.agents;
  const flow=m.createFlow();
  flow.events=events;
  const front=agents.filter(a=>a.pyramidHood);
  assert.equal(front.length,10);
  assert.equal(agents.filter(a=>a.mounted).length,8);
  assert.equal(agents.filter(a=>a.unit==='fnsh'&&!a.mounted).length,5*count/30);
  assert.equal(agents.filter(a=>a.unit==='shqiponjat').length,4*count/30);
  assert.equal(m.state.trucks.length,4);
  assert.ok(front.every(a=>!a.plainClothes && a.side>0 && a.z< -7.8));
  assert.ok(agents.every(a=>a.pyramidHood || a.side<0 || a.z> -7.1));
  for(let i=0;i<40;i++)m.observe(.2,toWorld(1,{x:0,z:45}),false,true);
  assert.equal(u.pyramidOpening.age,0);
  let fleeing=0,contacts=0;
  const pursuit=new Set();
  const joined=count===30;
  if(joined)assert.ok(m.join(player,districts[1].yaw,0));
  const motion={x:0,y:0,yaw:districts[1].yaw,pitch:0,fast:false};
  const dt=joined?1/30:1/15;
  for(let i=0;i<22/dt;i++) {
    if(joined)m.play(dt,player,motion,false);
    else m.observe(dt,player,false);
    flow.step({player},dt,m,[]);
    if(i*dt<5.8)assert.equal(u.pyramidOpening.phase,'line');
    for(const a of agents){
      if(a.pyramidRunning && a.vz>2 && a.side<0)pursuit.add(a.unit);
      if(a.duel?.batonContact)contacts++;
    }
    fleeing=Math.max(fleeing,front.filter(a=>a.pyramidRunning && a.vz>1).length);
  }
  assert.equal(u.pyramidOpening.phase,'districts');
  assert.equal(m.joined,joined);
  assert.equal(pursuit.size,2);
  assert.ok(fleeing>=4,'multiple marchers turn and run');
  assert.ok(contacts>0,'committed contact actually reaches a nearby NPC');
  assert.equal(flow.pyramidSent,count===30?6:12);
  assert.equal(new Set(flow.walkers.map(w=>w.dest)).size,6);
  assert.ok(flow.walkers.every(w=>agents[w.pose.id].inTransit && agents[w.pose.id].hidden));
  assert.ok(agents.every(a=>!a.pyramidMove && !a.pyramidRunning));
});

test('real Career world clears the entrance and keeps the new player on the boulevard after stepping',async()=>{
  const {createState,FREE_ROAM}=await import('../webapp/src/games/tiranastreets-november/shared/engine.mjs');
  const {StreetSimulation}=await import('../webapp/src/games/tiranastreets-november/street-career/StreetSimulation.mjs');
  const {groundHeight}=await import('../webapp/src/games/tirana-east/terrainCore.mjs');
  const state=createState([{id:'local',name:'You'}],FREE_ROAM.id,'solo',false,'normal',27);
  const sim=new StreetSimulation(state,undefined,{civicWalk:true,streetKitOnly:true});
  assert.ok(enterPyramid(sim,{},0,groundHeight));
  const m=new CareerMarch(pyramid,60,true);
  m.fitStreet(sim.world);
  const hood=m.state.session.crowd.agents.filter(a=>a.pyramidHood);
  assert.ok(hood.every(a=>a.z<-7.1 && a.pyramidMove.x===a.x && a.pyramidMove.z===a.z));
  for(let i=0;i<30;i++)sim.step(1/60);
  const local=toLocal(1,sim.player);
  assert.ok(Math.abs(local.z-4.6)<1 && Math.abs(local.x)<4,JSON.stringify(local));
  assert.ok(sim.body.grounded);
});
