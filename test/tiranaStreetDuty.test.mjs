import test from 'node:test';
import assert from 'node:assert/strict';
import {updateCityLife} from '../webapp/src/games/tiranastreets-november/shared/cityLife.mjs';
import {directTraffic,junctionPhase} from '../webapp/src/games/tiranastreets-november/shared/junctionControl.mjs';
import {ROUNDABOUTS} from '../webapp/src/games/tiranastreets-november/shared/roundabouts.mjs';
import {createState,stepState} from '../webapp/src/games/tiranastreets-november/shared/engine.mjs';
import {onCarriageway} from '../webapp/src/games/tiranastreets-november/shared/streetLayout.mjs';
import {sweptVehicleConflict} from '../webapp/src/games/tiranastreets-november/shared/trafficAwareness.mjs';

const path=[{x:0,z:0},{x:12,z:0}];
const patrol=(id,seat=0)=>({...path[seat],path,pathIndex:1-seat,id,kind:'police',motion:'walk',
 patrol:true,health:100,heading:0,speed:0,anim:'walk'});
const civilian=(x=3)=>({x,z:0,id:'fallen',health:0,downUntil:35,kind:'civilian',motion:'walk',
 heading:0,speed:0,path,pathIndex:1,panicUntil:0});
function district(npcs,traffic=[]){
 const state={elapsed:0,players:{viewer:{x:0,z:12,id:'viewer',health:100,finished:true}},
  npcs,traffic,units:[],difficulty:'normal',effects:[],cars:[],policeVersion:1,dispatchQueue:{}};
 const env={collide(){},world:{roads:[]},clear:()=>true,
  along(n,goal,speed,dt){
   const x=goal.x-n.x,z=goal.z-n.z,d=Math.hypot(x,z);
   if(!d)return true;
   const s=Math.min(d,dt*speed);
   n.x+=x*s/d;n.z+=z*s/d;n.heading=Math.atan2(-x,-z);
   return d<s+.1;
  }};
 const tick=(steps=1,dt=1/60)=>{
  for(let i=0;i<steps;i++){state.elapsed+=dt;updateCityLife(state,dt,env,{type:'free'});}
 };
 return {state,env,tick};
}

test('paired foot actors pass each other, pause at the end and reverse without moving the route',()=>{
 const a=patrol('east'),b=patrol('west',1),sim=district([a,b]);
 const behaviors=new Set();let separation=Infinity;
 for(let i=0;i<720;i++){
  sim.tick();behaviors.add(a.behavior);behaviors.add(b.behavior);
  separation=Math.min(separation,Math.hypot(a.x-b.x,a.z-b.z));
 }
 assert.ok(separation>.78,separation);
 assert.ok(behaviors.has('pass')&&behaviors.has('look-around'));
 assert.equal(a.pathIndex,0);assert.equal(b.pathIndex,1);
 assert.deepEqual(path,[{x:0,z:0},{x:12,z:0}]);
});

test('blocked patrol reverses after a bounded stall instead of walking in place',()=>{
 const a={...patrol('wall'),x:3},sim=district([a]);
 sim.env.collide=o=>{o.x=Math.min(o.x,3);};
 // The actor cannot step around this entire blocked corridor.
 sim.env.along=(n,goal,speed,dt)=>{if(goal.x<3)n.x-=speed*dt;};
 sim.tick(104);
 assert.equal(a.speed,0);assert.equal(a.pathIndex,0);
 sim.tick(130);
 assert.ok(a.x<2);
});

test('a van crossing the path causes a hold, brief clearance delay and restart',()=>{
 const a=patrol('walk'),car={id:'van',x:1.7,z:6,heading:0,speed:8,w:1.9,d:4.5,driver:'npc'};
 const sim=district([a],[car]);sim.tick();
 assert.equal(a.behavior,'yield');assert.equal(a.x,0);
 car.z=-20;
 sim.tick(10);assert.equal(a.x,0);
 sim.tick(35);assert.ok(a.x>0);
});

test('a parked vehicle is an obstacle, including after the previous path was cached',()=>{
 const a=patrol('detour'),sim=district([a]);sim.tick();
 const parked={id:'parked',x:5,z:0,heading:Math.PI/2,speed:0,w:1.8,d:4};
 sim.state.cars.push(parked);
 let passed=false;
 for(let i=0;i<630;i++){
  sim.tick();
  assert.ok(!sweptVehicleConflict(parked,a,{x:0,z:0},1.3,2.4,0));
  passed||=a.x>7.5;
 }
 assert.ok(passed);
});

test('one officer checks in, completes assistance and leaves revival to the civilian clock',()=>{
 const a=patrol('responder'),b=patrol('partner',1),o=civilian(),sim=district([a,b,o]);
 const seen=new Set();
 for(let i=0;i<420;i++){
  sim.tick();
  seen.add(a.behavior);
  assert.ok(!['approach-aid','check-in','assist'].includes(b.behavior));
  if(o.health>0){assert.ok(sim.state.elapsed>o.downUntil);break;}
 }
 assert.deepEqual([...seen].slice(0,3),['approach-aid','check-in','assist']);
 assert.ok(o.downUntil<7);assert.equal(o.health,100);
 sim.tick(100);assert.ok(a.speed>0&&['patrol','pass'].includes(a.behavior));
});

test('a wall or interrupted contact prevents assistance and resets progress',()=>{
 const a=patrol('helper'),o=civilian(.8),sim=district([a,o]);
 sim.tick(165);assert.equal(a.anim,'assist');
 sim.env.clear=()=>false;
 sim.tick(105);assert.equal(o.downUntil,35);assert.notEqual(a.anim,'assist');
 sim.env.clear=()=>true;sim.tick(120);
 assert.equal(o.downUntil,35);
});

test('another city action cancels assistance, a paused clock does not advance it',()=>{
 const a=patrol('helper'),o=civilian(.8),sim=district([a,o]);
 sim.tick(170);assert.equal(a.anim,'assist');
 sim.tick(5,0);assert.equal(o.downUntil,35);
 a.custody=true;sim.tick(20);a.custody=false;
 sim.tick(1);assert.equal(a.anim,'check-in');
 sim.tick(90);assert.equal(o.downUntil,35);
});

test('the same stationary care completes consistently at 30 and 60 Hz',()=>{
 const samples=[];
 for(const rate of [30,60]){
  const o=civilian(.9),sim=district([patrol('medic'),o]);
  sim.tick(rate*5,1/rate);
  samples.push(o.downUntil);assert.ok(o.downUntil>=4.99&&o.downUntil<=5.04);
 }
 assert.ok(Math.abs(samples[0]-samples[1])<=1/30+.0001);
});

test('posted staff acknowledge a passerby without leaving their mark',()=>{
 const guard={...patrol('entrance'),patrol:false,guardPost:{x:0,z:0,heading:0}};
 const sim=district([guard]);Object.assign(sim.state.players.viewer,{x:2,z:-2});
 sim.tick();assert.ok(guard.lookYaw<-.7);
 assert.deepEqual([guard.x,guard.z,guard.heading],[0,0,0]);
 sim.env.clear=()=>false;sim.tick(60);
 assert.ok(Math.abs(guard.lookYaw)<=.32);
});

test('junction officer follows current queues, clearance and empty roads without changing the signal cycle',()=>{
 const site=ROUNDABOUTS[0],actor={junctionId:site.id},time=8-Number(site.id)%8;
 const cars=[{x:site.x,z:site.z+site.radius+10,heading:0,speed:3}];
 const grid={near:()=>cars};
 directTraffic(actor,time,grid);
 assert.equal(actor.anim,'direct');assert.equal(actor.heading,Math.PI);
 cars[0].heading=Math.PI;
 directTraffic(actor,time+.5,grid);assert.equal(actor.anim,'idle');
 directTraffic(actor,time+4,grid);assert.equal(actor.anim,'signal-stop');
 assert.equal(junctionPhase(site,time+4),'clear');
 directTraffic(actor,time+6,grid);assert.equal(actor.trafficPhase,'east-west');
});

test('live November Career steps the existing patrollers on the shared Tirana map', {timeout:60000},()=>{
 const state=createState([{id:'local',name:'Player'}],'free-roam','solo');
 const officers=state.npcs.filter(n=>n.patrol);
 assert.equal(officers.length,32);
 state.phase='active';
 for(let i=0;i<12;i++)stepState(state,.05);
 assert.ok(officers.every(n=>n.behavior&&Number.isFinite(n.x)&&Number.isFinite(n.z)));
 assert.ok(officers.some(n=>n.speed>0));
 assert.ok(officers.every(n=>!onCarriageway(n.x,n.z,.32)));
});
