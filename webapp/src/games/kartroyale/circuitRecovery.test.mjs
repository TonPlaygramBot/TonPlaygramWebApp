import assert from 'node:assert/strict';
import {test} from 'node:test';
import {STEP,createRacer,stepRace} from './legacySimulation.mjs';
import {routeCue} from './raceNavigation.mjs';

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

const rivals={localTrackRivals:true,localSteeringPolish:true};
function jammed(t,slot,start){
 const r=createRacer(t,'ai-'+slot,'Rival',slot,true,start);
 return Object.assign(r,{aiStuckTime:3.2,lap:1,gates:1,nextGate:1,progress:start.distance/t.length});
}

test('two jammed rivals cannot choose the same retreat on one tick',()=>{
 const t={...track,id:'grid'};
 // The ten-metre spacing cancels the stagger between slots one and five.
 // Keep both far enough apart to avoid the short reverse manoeuvre.
 const pack=[1,5].map(slot=>{
  const z=45+(slot-1)*2.5;
  return jammed(t,slot,{x:0,yaw:0,z,index:z,distance:z});
 });
 stepRace(pack,t,STEP,5,'street',rivals);
 for(const r of pack){
  assert.equal(r.recoveryAt,5);
  assert.equal(r.z,38.5);
  assert.ok(Math.abs(r.x+r.aiLane)<.001,'contact resolution must not separate the landings');
  assert.deepEqual([r.lap,r.gates,r.nextGate],[1,1,1]);
 }
 assert.ok(Math.abs(pack[0].x-pack[1].x)>1.9);
});

test('a rival waits for a full-width approach to clear without spending a recovery',()=>{
 const t={...circuit(5.8),id:'narrow'};
 const stuck=()=>jammed(t,1,{x:0,z:45,yaw:0,index:45,distance:45});
 const me=stuck(),fast=kart('you',0,20,44);
 stepRace([me,fast],t,STEP,5,'pro',rivals);
 assert.equal(me.recoveryAt,-10);
 assert.equal(me.telemetry.valid,true);
 stepRace([me],t,STEP,5+STEP,'pro',rivals);
 assert.equal(me.recoveryAt,5+STEP);
 assert.equal(me.telemetry.valid,false);
 const online=stuck();
 stepRace([online,kart('you',0,20,44)],t,STEP,5,'pro');
 assert.equal(online.recoveryAt,5);
});

test('all five local rivals rejoin clear of a player approaching at speed on every start straight',async()=>{
 const {TRACKS,makeTrack}=await import('./simulation.mjs');
 const {sampleCircuitDistance}=await import('./circuitMetrics.mjs');
 const {kartPassingRoom}=await import('./racingDimensions.mjs');
 for(const {id} of TRACKS){
  const t=makeTrack(id);
  for(let slot=1;slot<=5;slot++){
   const me=jammed(t,slot,sampleCircuitDistance(t,37));
   const landing=sampleCircuitDistance(t,37-4-slot*2.5);
   const lane=kartPassingRoom(t.points[landing.index].width,me.bodyWidth)*(slot%2?1:-1);
   const {x,z,yaw}=landing,c=Math.cos(yaw),s=Math.sin(yaw);
   // Follow the usual retreat lane. At 34 m/s the player crosses the
   // landing between samples at the start and end of the safety window.
   const driver=createRacer(t,'you','Driver',0,false,{
    index:sampleCircuitDistance(t,landing.distance-12).index,
    x:x-c*lane-s*12,z:z+s*lane-c*12,yaw
   });
   driver.speed=34;
   const msg=id+' slot '+slot;
   for(let tick=0;tick<36;tick++){
    stepRace([me,driver],t,STEP,5+tick*STEP,'pro',rivals);
    assert.ok(Math.hypot(me.x-driver.x,me.z-driver.z)>1.7,msg);
   }
   assert.equal(me.recoveryAt,5,msg);
   assert.equal(me.impactId+driver.impactId,0,msg);
   assert.equal(me.gates,1,msg);
  }
 }
});
