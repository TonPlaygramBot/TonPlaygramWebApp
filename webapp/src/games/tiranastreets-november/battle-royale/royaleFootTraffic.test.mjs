import test from 'node:test';
import assert from 'node:assert/strict';
import {ROYALE_FOOT_MOTION} from '../street-career/playerCore.mjs';
import {FootTraffic} from './royaleFootTraffic.mjs';
import {RingEntries} from './royaleTravel.mjs';
import {RoyalePresence} from './royalePresence.mjs';
import {RoyaleMatch3D,chooseRoyaleGoal} from './royaleMatch3D.mjs';

const person=(x,z)=>({x,z,y:.08,health:100,runner:{}});
const scene=()=>({
 world:{surface:()=>0,clearance:()=>true,clear:()=>true,move(q,x,z){q.x+=x;q.z+=z;return false;}},
 player:{id:'local',...person(0,0)},body:{y:.08,grounded:true},
 cars:()=>[],state:{npcs:[],pickups:[]}
});

test('an approaching crossing is predicted on a single immutable sample, with one pressing on and one yielding',()=>{
 const sim=scene(),flow=new FootTraffic();
 sim.player.x=35;
 const peers=[person(-.8,0),person(1.8,-2.6)];
 flow.sample(peers,sim,.2);
 peers[0].x=0;peers[1].z=-1.8;
 flow.sample(peers,sim,.15);
 const first=flow.plan(0,{x:10,z:0},.6,sim.world,sim.cars);
 peers[0].x=21; // already integrated this tick
 const second=flow.plan(1,{x:1.8,z:8},.6,sim.world,sim.cars);
 assert.equal(first.stride,.6);
 assert.ok(second.stride<.5&&second.stride>.06);
 assert.equal(peers[1].royaleNavigation,'yield');
 assert.ok(second.heading>Math.PI/2,'pass behind the eastbound entrant');
 assert.ok(peers[1].royaleGlance<0);
});

test('no yielding to an overpass, wall, spectator, aircraft or motion correction',()=>{
 for(const reason of ['floor','wall','out','air','snap']){
  const sim=scene(),flow=new FootTraffic(),bot=person(0,0);
  sim.player.x=1.8;sim.player.z=-2.6;
  if(reason==='snap')sim.player.z=-15;
  flow.sample([bot],sim,.2);
  sim.player.z=-1.8;
  if(reason==='floor')sim.body.y=4.6;
  if(reason==='wall')sim.world.clear=()=>false;
  if(reason==='out')sim.player.health=0;
  if(reason==='air')sim.player.aircraftId='flight';
  flow.sample([bot],sim,.15);
  assert.deepEqual(flow.plan(0,{x:10,z:0},.6,sim.world,sim.cars),{heading:0,stride:.6},reason);
 }
});

test('incoming partners choose opposite physical sides and keep each player moving',()=>{
 const sim=scene(),flow=new FootTraffic(),peers=[person(-1.4,0),person(1.4,0)];
 sim.player.x=30;
 flow.sample(peers,sim,.2);
 peers[0].x+=.55;peers[1].x-=.55;
 flow.sample(peers,sim,.2);
 const a=flow.plan(0,{x:5,z:0},.55,sim.world,sim.cars);
 const b=flow.plan(1,{x:-5,z:0},.55,sim.world,sim.cars);
 assert.ok(a.stride>0&&b.stride>0);
 assert.ok(Math.sin(a.heading)*Math.sin(b.heading)<-.1);
 assert.equal(peers[0].royaleNavigation,'pass');
});

test('projected ring entry tests ground, obstruction and clearance, caches a stable choice and limits work across seats',()=>{
 const sim=scene(),entries=new RingEntries(),bot={...person(24,0),side:1};
 const arena={center:{x:0,z:0},radius:25,outlook:{x:4,z:0,radius:15}};
 const requested={x:12,z:0};
 let scans=0;
 sim.world.surface=(_x,z)=>{scans++;return z>1?NaN:0;};
 sim.world.clear=(_q,p)=>p.z<-1;
 const next=now=>entries.choose(bot,requested,arena,sim.world,sim.cars,now);
 const p=next(1);
 assert.equal(scans,3);
 assert.ok(p.z<-1&&Math.hypot(p.x-4,p.z)<15);
 assert.equal(entries.choose(person(22,1),requested,arena,sim.world,sim.cars,1),requested);
 assert.equal(next(1.9),p);
 assert.equal(scans,3);
 arena.outlook={x:-10,z:0,radius:8};
 assert.notEqual(next(2.4),p);
 assert.ok(scans<=6);
});

function partners(){
 const sim=scene(),round=new RoyaleMatch3D(sim,sim.player,{seatCount:3,mode:'duo',zoneSeed:70});
 Object.assign(round.ally,{x:-4,z:0});
 Object.assign(round.bots[1],{x:-76,z:-50});
 const tick=()=>{for(let j=0;j<3;j++)round.step(.05);};
 return {sim,round,tick};
}

test('Duo maintains the moving partner’s pace, switches out of a blocked lane and turns to wait on arrival',()=>{
 const {sim,round,tick}=partners();
 const ally=round.ally;
 tick();
 for(let i=0;i<24;i++){
  sim.player.x+=.3;
  tick();
  assert.equal(round.snapshot().ally.navigation,'pace');
 }
 assert.ok(ally.x<sim.player.x&&sim.player.x-ally.x<3);
 assert.ok(Math.abs(ally.z)>1.4);
 const lane=ally.runner.lane;
 sim.world.clearance=p=>lane*p.z<1;
 sim.player.x+=.3;tick();
 assert.equal(ally.runner.lane,-lane);
 tick();tick();tick();
 const heading=Math.atan2(sim.player.x-ally.x,sim.player.z-ally.z);
 assert.ok(Math.cos(heading-ally.heading)>.99);
 assert.equal(ally.speed,0);
 const snapshot=round.snapshot().ally;
 round.step(0);
 assert.deepEqual(round.snapshot().ally,snapshot);
});

test('standing across a closed wall is not a completed meetup',()=>{
 const {sim,round,tick}=partners();
 sim.world.clear=(a,b)=>(a.x+1)*(b.x+1)>0;
 sim.world.move=(p,dx,dz)=>{if(p.x+dx<-1)p.x+=dx;p.z+=dz;return true;};
 tick();
 assert.equal(round.snapshot().ally.navigation,'route');
 assert.ok(!round.ally.goal.wait&&round.ally.goal.point.x>-1);
 assert.ok(round.ally.x<-1);
});

test('the animated body brakes, plants for a turn, gives space and clears all movement impulses on a snap',()=>{
 const m=new RoyalePresence(70);
 for(let i=0;i<15;i++){
  m.travel(0,.16,0,1/30,false);m.step({},4.8,i/30,1/30,0);
 }
 m.travel(0,0,.15,1/30,false);
 m.step({royaleNavigation:'pivot'},0,.5,1/30,0);
 assert.ok(m.pivot>.3&&m.brake>.9&&m.push===0);
 for(let i=0;i<12;i++)m.step({royaleNavigation:'yield',royaleGlance:.5},1,.6+i/30,1/30,0);
 assert.ok(m.yield>.95&&m.gaze>.25&&m.brake<.1);
 m.travel(5,6,2,0,true);
 assert.deepEqual([m.pivot,m.shift,m.brake,m.push,m.yield,m.gaze],[0,0,0,0,0,0]);
 m.step({},5,1.5,1/30,0);
 assert.equal(m.push,0);
});

test('the moving-edge forecast commits through a small gain and releases after a clear return',()=>{
 const profile={zoneLead:1,patrol:.4,scan:20};
 const arena={center:{x:0,z:0},radius:55,shrinkSpeed:1.55,outlook:{x:5,z:0,radius:42}};
 const decide=(x,zoneCommitted=false,tired=false)=>
  chooseRoyaleGoal({x,z:0,zoneCommitted,runner:{tired}},profile,arena,[],[],0).type;
 assert.equal(decide(-35),'zone');
 assert.equal(decide(-33),'roam');
 assert.equal(decide(-33,true),'zone','keep moving after a small gain');
 assert.equal(decide(-33,false,true),'zone','tired runners leave earlier');
 assert.equal(decide(-28,true),'roam');
 assert.equal(decide(35),'roam','approaching edge is still safe');
});

test('Duo pace uses each completed movement interval under uneven frame times',()=>{
 const sim=scene(),flow=new FootTraffic(),ally=person(5,0);
 sim.player.z=-1;
 flow.sample([ally],sim,.12);
 // The previous .12s AI step and current .20s human step end together.
 ally.x+=.36;
 sim.player.z+=1.6;
 const local=flow.sample([ally],sim,.20);
 assert.ok(Math.abs(local.vz-8)<1e-7);
 assert.ok(Math.abs(flow.seats[0].vx-3)<1e-7);
 sim.player.z+=.96;
 ally.x+=.60;
 flow.sample([ally],sim,.12);
 assert.ok(Math.abs(local.vz-8)<1e-7);
 assert.ok(Math.abs(flow.seats[0].vx-3)<1e-7);
 sim.player.z=NaN;
 flow.sample([ally],sim,.15);
 assert.equal(local.active,false);
 assert.deepEqual(flow.plan(0,{x:15,z:0},.6,sim.world,sim.cars),{heading:0,stride:.6});
 sim.player.z=0;
 flow.sample([ally],sim,.15);
 assert.equal(local.vz,0);
});


test('the Royale sprint speed is real motion, while a correction still resets the sample',()=>{
 const sim=scene(),flow=new FootTraffic();
 const sprint=ROYALE_FOOT_MOTION.sprint;
 const local=flow.sample([],sim,.15);
 for(const dt of [.2,.12,.17,.13]){
  sim.player.x+=sprint*dt;
  flow.sample([],sim,dt);
  assert.ok(Math.abs(local.vx-sprint)<1e-7);
 }
 sim.player.x+=9;
 flow.sample([],sim,.2);
 assert.equal(local.vx,0);
});
