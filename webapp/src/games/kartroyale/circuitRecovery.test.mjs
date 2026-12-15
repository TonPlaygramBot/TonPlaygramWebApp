import assert from 'node:assert/strict';
import {test} from 'node:test';
import {STEP,createRacer,stepRace} from './legacySimulation.mjs';
import {routeCue} from './raceNavigation.mjs';
import {sampleCircuitDistance} from './circuitMetrics.mjs';

function circuit(width=10){
 const points=[];
 for(let i=0;i<100;i++)points.push({x:0,z:i,yaw:0,width});
 for(let i=0;i<100;i++)points.push({x:i,z:100,yaw:Math.PI/2,width});
 for(let i=0;i<100;i++)points.push({x:100,z:100-i,yaw:Math.PI,width});
 for(let i=0;i<100;i++)points.push({x:100-i,z:0,yaw:-Math.PI/2,width});
 return {points,length:400,width};
}
const track=circuit(),options={localSteeringPolish:true};
function kart(id,x,z,speed=0){
 const r=createRacer(track,id,id,0,false,{index:z,x,z,yaw:0});
 return Object.assign(r,{speed,lap:1,gates:1,nextGate:1,progress:z/400,input:{}});
}
function player(){
 const r=kart('you',3,45);
 r.input={recover:true};r.yaw=r.velocityYaw=Math.PI;
 return r;
}
const cue=(me,time)=>routeCue({time,playerId:me.id,racers:[me],track});

test('recovery does not drop a stopped player on top of another kart',()=>{
 const me=player(),other=kart('other',0,45);
 stepRace([me,other],track,STEP,5,'pro',options);
 assert.equal(other.x,0,'a stationary rival must not be pushed out of its lane');
 assert.ok(Math.abs(me.x)>=1.9);
 assert.equal(me.z,45);
 assert.equal(me.recoveryAt,5);
 assert.equal(me.speed,0);
 assert.equal(me.telemetry.valid,false);
 assert.deepEqual([me.index,me.gates,me.lap,me.nextGate,me.progress],[45,1,1,1,45/400]);
 assert.equal(cue(me,5.2).kind,'rejoin');
 assert.notEqual(cue(me,8.1).kind,'rejoin');
});

test('a fast kart approaching from behind keeps its lane and passes without a second impact',()=>{
 const me=player(),passing=kart('fast',0,34,32);
 for(let tick=0;tick<30;tick++){
  stepRace([me,passing],track,STEP,5+tick*STEP,'pro',options);
  me.input={};
 }
 assert.ok(passing.z>me.z+3);
 assert.equal(me.impactId,0);
 assert.equal(passing.impactId,0);
 assert.equal(me.speed,0);
 assert.equal(passing.x,0);
 assert.equal(me.health,100);
});

test('a blocked line retreats without crossing a gate, awarding time or gaining progress',()=>{
 const me=player(),others=[kart('a',-2.4,45),kart('b',0,45),kart('c',2.4,45)];
 me.telemetry.sectors=[5.42];
 const before=me.progress;
 stepRace([me,...others],track,STEP,10,'pro',options);
 assert.ok(me.z<42);
 assert.ok(me.progress<before);
 assert.deepEqual([me.lap,me.nextGate,me.gates],[1,1,1]);
 assert.deepEqual(me.telemetry.sectors,[5.42]);
 assert.ok(others.every(r=>r.impactId===0));
 assert.deepEqual(others.map(r=>r.x),[-2.4,0,2.4]);
});

test('full-width closing traffic rejects a reset without invalidating the lap or starting the cooldown',()=>{
 const narrow=circuit(5.9),me=player(),passing=kart('fast',0,20,44);
 me.x=1.5;
 stepRace([me,passing],narrow,STEP,6,'pro',options);
 assert.equal(me.recoveryAt,-10);
 assert.equal(me.telemetry.valid,true);
 assert.equal(me.x,1.5);
 assert.equal(cue(me,6.1).label,'Traffic · retry');
 stepRace([me],narrow,STEP,6+STEP,'pro',options);
 assert.equal(me.recoveryAt,6+STEP);
 assert.equal(me.telemetry.valid,false);
 assert.equal(me.x,0);
 assert.equal(cue(me,6.2).label,'Back on track');
});

test('the usual centre remains available after traffic clears, without trusting a supplied landing',()=>{
 const me=player(),gone=kart('gone',0,45);gone.disconnected=true;
 const finished=kart('finished',0,45);finished.finished=true;
 me.input.aiRecovery=me.input.landing={x:20,z:162,index:184,back:-30,yaw:1};
 Object.assign(me,{throttle:1,braking:true,wallContact:true,hop:.12,acceleration:7,collisionSpin:.5});
 stepRace([me,gone,finished],track,STEP,5,'pro',options);
 assert.deepEqual([me.x,me.z,me.index,me.gates],[0,45,45,1]);
 assert.deepEqual([me.throttle,me.braking,me.wallContact,me.hop,me.acceleration,me.collisionSpin],[0,false,false,0,0,0]);
 assert.equal(cue(me,5.1).label,'Back on track');
});

test('two requests in a single tick reserve different lanes, while the online step keeps its old contract',()=>{
 const a=player(),b=kart('second',-3,45);
 b.input={recover:true};
 stepRace([a,b],track,STEP,7,'pro',options);
 assert.deepEqual([a.recoveryAt,b.recoveryAt],[7,7]);
 assert.equal(a.x,0);
 assert.ok(b.x< -1.9);
 assert.equal(cue(b,7.1).label,'Rejoined right');
 const online=player(),approaching=kart('closing',0,34,32);
 stepRace([online,approaching],track,STEP,7,'pro');
 assert.deepEqual([online.x,online.z,online.rejoin],[0,45,undefined]);
});

test('a retreat over the line cannot manufacture a lap or a second checkpoint',()=>{
 const me=player();Object.assign(me,{z:2,index:2,progress:.005});
 const traffic=[kart('a',-2.4,2),kart('b',0,2),kart('c',2.4,2)];
 stepRace([me,...traffic],track,STEP,5,'pro',options);
 assert.ok(me.index>=375);
 assert.ok(me.progress<0);
 me.input={throttle:true};
 for(let i=1;i<=20;i++)stepRace([me],track,STEP,5+i*STEP,'pro',options);
 assert.deepEqual([me.lap,me.gates,me.nextGate],[1,1,1]);
 assert.equal(me.telemetry.completed,0);
});

const raceOptions={...options,localTrackRivals:true};
const course={...track,id:'test-circuit'};
function stuckRival(slot=2,x=0,z=50){
 const id='ai-'+slot;
 return Object.assign(createRacer(course,id,id,slot,true,{index:z,x,z,yaw:0}),
   {aiStuckTime:3.5,lap:1,gates:1,nextGate:1,progress:z/course.length});
}

test('rival rejoin leaves the full approach clear and debits the actual retreat immediately',()=>{
 const ai=stuckRival(),passing=kart('fast',2.2,30,32);
 stepRace([ai,passing],course,STEP,5,'pro',raceOptions);
 assert.equal(ai.recoveryAt,5);
 assert.equal(ai.x,0,'the preferred lane is clear now but occupied within 0.6 s');
 assert.equal(ai.z,41);
 assert.ok(Math.abs(ai.progress-41/400)<1e-9);
 assert.equal(ai.aiPassUntil,5);
 for(let i=1;i<=30;i++)stepRace([ai,passing],course,STEP,5+i*STEP,'pro',raceOptions);
 assert.ok(passing.z>ai.z);
 assert.deepEqual([ai.impactId,passing.impactId],[0,0]);
 const remote=stuckRival();
 stepRace([remote,kart('fast',2.2,30,32)],course,STEP,5,'pro');
 assert.equal(remote.x,2.2,'online recovery keeps the original proximity test');
 assert.equal(remote.rejoin,undefined);
});

test('two rivals and a player reserve distinct lanes within the same frame',()=>{
 const a=stuckRival(2,1.7,50),b=stuckRival(4,-1.7,55),me=kart('you',-2.2,41);
 me.input={recover:true};
 stepRace([me,a,b],course,STEP,5,'pro',raceOptions);
 assert.deepEqual([a.x,b.x,me.x],[2.2,0,-2.2]);
 for(const r of [a,b,me]){
  assert.equal(r.recoveryAt,5);
  assert.equal(r.z,41);
  assert.ok(Math.abs(r.progress-41/400)<1e-9);
  assert.equal(r.impactId,0);
 }
});

test('a boxed-in rival waits without spending its reset and does not reset once moving',()=>{
 const narrow={...circuit(5.9),id:'narrow'},ai=stuckRival(),passing=kart('fast',0,20,44);
 stepRace([ai,passing],narrow,STEP,5,'pro',raceOptions);
 assert.equal(ai.recoveryAt,-10);
 assert.equal(ai.telemetry.valid,true);
 passing.disconnected=true;
 stepRace([ai,passing],narrow,STEP,5+STEP,'pro',raceOptions);
 assert.equal(ai.recoveryAt,5+STEP);
 const moving=stuckRival();
 moving.speed=3;
 stepRace([moving],course,STEP,6,'pro',raceOptions);
 assert.equal(moving.recoveryAt,-10);
 assert.equal(moving.aiStuckTime,0);
 assert.ok(moving.z>50);
});

test('rival recovery across the line never advances a gate or promotes a lap',()=>{
 const ai=stuckRival(2,0,4);
 stepRace([ai],course,STEP,5,'pro',raceOptions);
 assert.ok(ai.index>=394);
 assert.ok(ai.progress<0);
 assert.deepEqual([ai.lap,ai.gates,ai.nextGate,ai.telemetry.completed],[1,1,1,0]);
});

test('mapped circuits allow a safe rival retreat near each timing line with closing traffic',async()=>{
 const {makeTrack,TRACKS}=await import('./simulation.mjs');
 for(const {id} of TRACKS){
  const t=makeTrack(id);
  for(let gate=0;gate<4;gate++){
   const at=t.length*gate/4,msg=id+' gate '+gate;
   const ai=createRacer(t,'ai-2','Rival',2,true,sampleCircuitDistance(t,at));
   const me=createRacer(t,'you','Turi',0,false,sampleCircuitDistance(t,at-17));
   Object.assign(ai,{aiStuckTime:3.5,lap:1,gates:gate+1,nextGate:(gate+1)%4,progress:gate/4});
   me.speed=32;
   stepRace([ai,me],t,STEP,5,'pro',raceOptions);
   assert.equal(ai.recoveryAt,5,msg);
   assert.equal(ai.impactId+me.impactId,0,msg);
   assert.ok(ai.progress<gate/4,msg);
   assert.deepEqual([ai.lap,ai.gates,ai.nextGate],[1,gate+1,(gate+1)%4],msg);
  }
 }
});

test('all mapped circuits have safe rejoin positions near the four timing lines',async()=>{
 const {makeTrack,TRACKS}=await import('./simulation.mjs');
 for(const {id} of TRACKS){
  const t=makeTrack(id);
  for(let gate=0;gate<4;gate++){
   const i=Math.ceil(t.points.length*gate/4),p=t.points[i],start={...p,index:i};
   const me=createRacer(t,'driver','Turi',0,false,start);
   const rival=createRacer(t,'rival','Rival',1,false,start);
   Object.assign(me,{input:{recover:true},nextGate:(gate+1)%4,gates:gate+1,lap:1,progress:gate/4});
   const msg=id+' gate '+gate;
   stepRace([me,rival],t,STEP,42,'pro',options);
   assert.equal(me.recoveryAt,42,msg);
   assert.ok(Math.hypot(me.x-rival.x,me.z-rival.z)>1.8,msg);
   assert.ok(Math.hypot(p.x-rival.x,p.z-rival.z)<.001,msg);
   assert.equal(me.gates,gate+1,msg);
   assert.equal(me.nextGate,(gate+1)%4,msg);
   assert.ok(me.progress<=gate/4,msg);
  }
 }
});
