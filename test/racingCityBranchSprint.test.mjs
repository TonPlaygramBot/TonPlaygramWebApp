import assert from 'node:assert/strict';
import {test} from 'node:test';
import {loadAliDemiAstirSprint} from '../webapp/src/games/kartroyale/aliDemiAstirSprint.mjs';
import {createCitySprintRivalPolicy} from '../webapp/src/games/kartroyale/citySprintRivals.mjs';
import {footprintRadius,resolveKartContact} from '../webapp/src/games/kartroyale/collisions.mjs';
import {STEP} from '../webapp/src/games/kartroyale/legacySimulation.mjs';
import {planCityBranchSprint,cityBranchUpcoming,initialCityBranchTiming,stepCityBranchTiming,cityBranchGateCount,
 createCityBranchDriver,cityBranchCollisionRoads} from '../webapp/src/games/kartroyale/cityBranchSprint.mjs';

const event=loadAliDemiAstirSprint(),plan=planCityBranchSprint(event.routes);
const pass=(state,gate,{backward=false,recovered=false,offset=0,sweep=1}={})=>{
 const point=d=>({x:gate.x+gate.dx*d-gate.dz*offset,z:gate.z+gate.dz*d+gate.dx*offset});
 const sign=backward?-1:1;
 return stepCityBranchTiming(plan,state,point(-sweep*sign),point(sweep*sign),{elapsed:341,recovered});
};

test('mapped routes share a physical start, Karl Topia fork and existing Astir finish',()=>{
 assert.ok(plan);
 assert.equal(plan.commonGates.length,23);
 assert.ok(Math.abs(plan.fork.distance-3933.768)<.1);
 assert.deepEqual([plan.fork.x,plan.fork.z],[-1216.34,-646.42]);
 assert.ok(Math.abs(plan.samplers.direct.length-7018.658)<.1);
 assert.ok(Math.abs(plan.samplers.alternate.length-7222.503)<.1);
 assert.deepEqual(plan.samplers.direct.sample(plan.samplers.direct.length).x,event.finish[0]);
 const [a,b]=plan.targets;
 assert.ok(Math.hypot(a.x-b.x,a.z-b.z)>10);
 assert.equal(planCityBranchSprint({direct:event.routes.direct,alternate:event.routes.direct}),null);
});
for(const branch of ['direct','alternate'])test(`actual forward ${branch} arm locks once then reaches the same ordered finish`,()=>{
 let state=initialCityBranchTiming();
 for(const gate of plan.commonGates){
  const next=pass(state,gate);
  assert.ok(next.progress>state.progress); state=next;
 }
 const [choice,other]=plan.targets[0].route===branch?plan.targets:[...plan.targets].reverse();
 assert.equal(state.route,null);
 assert.equal(cityBranchUpcoming(plan,state).length,2);
 assert.strictEqual(pass(state,choice,{backward:true}),state);
 assert.strictEqual(pass(state,choice,{recovered:true}),state);
 assert.strictEqual(pass(state,choice,{offset:choice.halfWidth+.1}),state);
 assert.strictEqual(pass(state,choice,{sweep:12}),state);
 assert.strictEqual(pass(state,plan.variant[branch].gates.at(-1)),state,'cannot skip fork and finish directly');
 state=pass(state,choice);
 assert.equal(state.route,branch);
 assert.strictEqual(pass(state,other),state,'cannot swap into the other branch after commitment');
 for(const gate of plan.variant[branch].gates.slice(1)){
   const next=pass(state,gate);
   assert.ok(next.progress>state.progress);state=next;
 }
 assert.deepEqual([state.nextGate,state.finished,state.progress,state.finishTime],[cityBranchGateCount(plan,branch),true,1,341]);
 assert.equal(cityBranchUpcoming(plan,state).length,0);
 assert.equal(pass(state,choice).finishTime,341);
});
test('six separated real road grid boxes have player-equivalent handling and stable steering input',()=>{
 const world={move:()=>{},recover:()=>{}};
 const slots=Array.from({length:6},(_,slot)=>createCityBranchDriver(plan,world,{slot,id:slot?'r'+slot:'you',terrainMode:'regional'}));
 for(let i=0;i<slots.length;i++)for(let j=i+1;j<slots.length;j++)
  assert.ok(Math.hypot(slots[i].racer.x-slots[j].racer.x,slots[i].racer.z-slots[j].racer.z)>2.69);
 const rival=createCityBranchDriver(plan,world,{slot:0,id:'racing-same-settings',terrainMode:'regional'});
 rival.racer.ai=true;
 for(let i=0;i<90;i++){for(const slot of slots)slot.step({throttle:true});rival.step({throttle:true});}
 assert.equal(rival.racer.ai,true);
 assert.equal(slots[0].racer.speed,rival.racer.speed);
 assert.ok(slots.every(slot=>slot.racer.progress>0&&!slot.timing.route));
});

test('the rear grid rival clears a parked player on Ali Demi without a reset or kerb strike',()=>{
 const world={move(){},recover(){assert.fail('unexpected recovery');}};
 const player=createCityBranchDriver(plan,world,{slot:0,id:'you',terrainMode:'regional'}).racer;
 const driver=createCityBranchDriver(plan,world,{slot:1,id:'rival',terrainMode:'regional'});
 const r=driver.racer,policy=createCitySprintRivalPolicy(event.routes.direct,1);
 const start=driver.sampler.sample(0),nx=Math.cos(start.yaw),nz=-Math.sin(start.yaw);
 let reversed=false;
 for(let i=1;i*STEP<=30&&!r.gates;i++){
  const input=policy.next(r,i*STEP,[player],STEP,driver.gates[0]);
  driver.step(input,STEP);
  if(r.speed<0)reversed=true;
  const gap=Math.hypot(r.x-player.x,r.z-player.z);
  assert.ok(gap>2.1,'leave bumper clearance');
  resolveKartContact(r,player,true);
  if(policy.progress<25){
   const offset=(r.x-start.x)*nx+(r.z-start.z)*nz;
   assert.ok(Math.abs(offset)+footprintRadius(r,nx,nz)<start.width/2,'stay between the kerbs');
  }
 }
 assert.ok(reversed);
 assert.equal(r.gates,1,`drive through the first checkpoint (travelled ${policy.progress.toFixed(1)} m)`);
 assert.equal(r.impactId,0);
});

test('only the paired mapped same-road Brryli exit segments receive a collision deck extension',()=>{
 const ids=['227935849:0','459205882:0','459205882:1'];
 const roads=ids.map((id,i)=>({...plan.courses.direct.path.find(edge=>edge.sourceId===id),id,bridge:i===0}));
 const unrelated={...roads[2],id:'unknown bridge'};
 roads.push(unrelated);
 const patched=cityBranchCollisionRoads(plan,roads);
 assert.deepEqual(patched.map(r=>r.bridge),[true,true,true,false]);
 assert.equal(patched[0],roads[0]);
 assert.equal(patched[3],unrelated);
 assert.equal(roads[1].bridge,false);
 const moved=roads.map((r,i)=>i===1?{...r,a:[99,99]}:r);
 assert.equal(cityBranchCollisionRoads(plan,moved),moved);
});
