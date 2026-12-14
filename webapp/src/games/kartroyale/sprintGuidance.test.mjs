import assert from 'node:assert/strict';
import {test} from 'node:test';
import {createOpenSprintSampler} from './openSprintDrive.mjs';
import {createCityBranchDriver,planCityBranchSprint,cityBranchUpcoming,cityBranchGateCount} from './cityBranchSprint.mjs';
import {loadAliDemiAstirSprint} from './aliDemiAstirSprint.mjs';
import {sprintGuidance,visitSprintLine} from './sprintGuidance.mjs';
import {routeCue} from './raceNavigation.mjs';
import {MAX_LINE_MARKERS} from './drivingLine.mjs';

function fixture(sign=1){
 const sampler=createOpenSprintSampler({path:[
  {a:[0,0],b:[0,80],length:80,width:8},{a:[0,80],b:[sign*95,80],length:95,width:8}
 ]});
 const gate={x:sign*95,z:80,dx:sign,dz:0,distance:175};
 const plan={fork:{distance:175}};
 const driver={timing:{nextGate:0,route:null},racer:{x:0,z:40,yaw:0,speed:24},
  gates:[gate],total:3,samplerFor:()=>sampler};
 return {plan,driver};
}

test('an intervening bend guides the driver along the road in both orientations',()=>{
 for(const side of [1,-1]){
  const {plan,driver}=fixture(side),r=driver.racer;
  const guide=sprintGuidance(plan,driver);
  assert.equal(guide.cue.kind,'corner');
  assert.equal(guide.cue.direction,side===1?'left':'right');
  assert.ok(Math.abs(guide.cue.metres-40)<1.1);
  const hud={playerId:'me',racers:[{id:'me',...r}],openSprint:{guide:guide.cue,current:0,total:3,target:driver.gates[0]}};
  assert.deepEqual(routeCue(hud),guide.cue);
  // On the approach the gate is 175 m by road, 124 m as the crow flies.
  const approach=sprintGuidance(plan,{...driver,racer:{...r,speed:8,z:0}});
  assert.deepEqual(approach.cue,{kind:'gate',label:'Gate 1/3',rotation:0,metres:175});
  const stamps=[];
  assert.equal(visitSprintLine(guide,r,'full',(s,d,a)=>stamps.push({s,d,a})),'follow');
  assert.ok(stamps.length>9&&stamps.some(({a})=>a==='brake'));
  for(const {s} of stamps)assert.ok((s.x===0&&s.z<=80)||(s.z===80&&s.x*side>=0));
  assert.equal(visitSprintLine(guide,{...r,speed:36},'corners',()=>{}),'brake');
  for(const mode of ['off','corners','full']){
   visitSprintLine(guide,{...r,reversing:true},mode,()=>assert.fail('reverse must hide line'));
   visitSprintLine(null,r,mode,()=>assert.fail('undecided branch must hide line'));
  }
 }
});
test('warnings stop the line and a missed gate points back to a valid approach',()=>{
 const {plan,driver}=fixture();
 for(const [patch,label] of [
  [{x:12},'Rejoin'],[{yaw:Math.PI},'Wrong way'],
  [{x:98,z:80,yaw:Math.PI/2},'Missed gate']
 ]){
  const r={...driver.racer,...patch};
  const guide=sprintGuidance(plan,{...driver,racer:r});
  assert.equal(guide.cue.label,label);
  if(label==='Missed gate')assert.equal(Math.abs(guide.cue.rotation),180);
  visitSprintLine(guide,r,'full',()=>assert.fail('arrows hidden during warning'));
 }
 for(const key of ['drifting','airborne']){
  const racer={...driver.racer,yaw:Math.PI,[key]:true};
  assert.notEqual(sprintGuidance(plan,{...driver,racer}).cue.kind,'wrong');
 }
});

const plan=planCityBranchSprint(loadAliDemiAstirSprint().routes);
test('recovery uses the last legal crossing even when free roam updates the road anchor every tick',()=>{
 const [first,second]=plan.commonGates;
 let destination=first;
 const driver=createCityBranchDriver(plan,{
  move(r){
   r.x=destination.x+destination.dx*.2;r.z=destination.z+destination.dz*.2;
   r.roamRecovery={x:r.x,z:r.z,yaw:2};
  },
  recover(r){Object.assign(r,r.roamRecovery);}
 });
 const r=driver.racer;
 r.x=first.x-first.dx*.2;r.z=first.z-first.dz*.2;
 driver.step({});
 assert.equal(driver.timing.nextGate,1);
 destination=second;
 driver.step({});
 assert.equal(driver.timing.nextGate,1,'teleport cannot credit gate 2');
 driver.step({recover:true});
 assert.equal(driver.timing.nextGate,1);
 assert.deepEqual([r.x,r.z],[first.x,first.z]);
});
for(const id of ['direct','alternate'])test('physical gate selection and finish on '+id,()=>{
 const sampler=plan.samplers[id],gates=[...plan.commonGates,...plan.variant[id].gates];
 let nextGate=0,turns=0,atFork=false,seenBranch=false;
 for(let at=0;at<sampler.length;at+=4){
  while(gates[nextGate].distance<=at)nextGate++;
  const route=nextGate>plan.commonGates.length?id:null;
  const timing={route,nextGate},racer={...sampler.sample(at),speed:32};
  const driver={timing,racer,gates:cityBranchUpcoming(plan,timing),
   total:cityBranchGateCount(plan,route),samplerFor:r=>plan.samplers[r??'direct']};
  const guide=sprintGuidance(plan,driver);
  if(driver.gates.length===2){
   atFork=true;assert.equal(guide,null);continue;
  }
  assert.ok(guide.line,`unexpected ${guide.cue.label} at ${at}`);
  if(route)seenBranch=true;
  if(guide.cue.kind==='corner')turns++;
  assert.ok(Math.abs(guide.line.at-at)<.001);
  let count=0;
  visitSprintLine(guide,racer,'full',station=>{
   count++;
   const p=sampler.sample(station.at);
   assert.deepEqual([station.x,station.z],[p.x,p.z]);
   assert.ok(station.at>at&&station.at<=(route?sampler.length:plan.fork.distance));
  });
  assert.ok(count<=MAX_LINE_MARKERS);
  if(sampler.length-at<10)assert.equal(guide.cue.label,'Finish');
 }
 assert.ok(atFork&&seenBranch&&turns>10);
});
