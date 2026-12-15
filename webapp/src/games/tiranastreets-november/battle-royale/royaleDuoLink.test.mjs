import test from 'node:test';
import assert from 'node:assert/strict';
import {DuoLink} from './royaleDuoLink.mjs';
import {BuddyTrail,createRunner} from './royaleEntrants.mjs';
import {RoyaleMatch3D} from './royaleMatch3D.mjs';
import {RoyalePresence} from './royalePresence.mjs';

const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const ground={x:0,y:.08,z:0};
const ring={...ground,radius:115};
const area={center:ground,radius:115,future:ring,outlook:ring};
const newWorld=()=>({
 surface:()=>0,clearance:()=>true,clear:()=>true,
 move(q,x,z){q.x+=x;q.z+=z;return false;}
});
function fixture(){
 const sim={world:newWorld(),cars:()=>[],state:{npcs:[],pickups:[]},
  player:{...ground,x:-14,id:'local',health:70},body:{grounded:true,y:.08}};
 const match=new RoyaleMatch3D(sim,ground,{mode:'duo',seatCount:3,zoneSeed:71});
 const ally=match.ally;
 Object.assign(ally,{x:-21,z:2,health:58});
 Object.assign(match.bots[1],{x:-85,z:-50});
 match.time=7;
 match.relays.step(sim,ally,7,0,()=>ring);
 match.relays.site={...ground};match.relays.view={...ground,seconds:16,stage:1};
 const tick=()=>{match.step(.1);match.step(.1);};
 return {sim,match,ally,tick};
}

test('a visible approach starts the run before charging and a single award drives the recovery gesture',()=>{
 const {sim,match,ally,tick}=fixture();
 const log=[];
 tick();
 assert.equal(ally.royaleAid,null);
 for(let i=0;i<28;i++){
  const start={...ally};
  sim.player.x=Math.min(-.25,sim.player.x+1.05);
  tick();
  const snap=match.snapshot();
  log.push({aid:snap.ally.aid,near:snap.relay?.near});
  if(i===0)assert.equal(snap.ally.aid,'joining');
  if(snap.relayShares===0)assert.deepEqual([snap.ally.pulse,ally.health],[0,58]);
  if(snap.ally.pulse>.4)assert.equal(ally.speed,0);
  if(snap.ally.pulse>0){
   assert.equal(snap.relayShares,1);
   const prior={...snap.ally};
   match.step(0);
   assert.deepEqual(match.snapshot().ally,prior);
  }
  assert.ok(distance(ally,start)<1.4);
 }
 assert.ok(log.some(x=>x.aid==='joining'&&!x.near));
 assert.ok(log.some(x=>x.aid==='sharing'&&x.near));
 assert.deepEqual([match.relays.shared,ally.health,sim.player.health,ally.royalePulse],[1,73,85,0]);
 const restart=new RoyaleMatch3D(sim,ground,{seatCount:3,mode:'duo',zoneSeed:71});
 assert.deepEqual([restart.snapshot().ally.pulse,restart.relays.shared,restart.link.headingTo],[0,0,null]);
});

test('a turn away, hidden path, another floor, driving or an expiring site cancels an early approach',()=>{
 for(const change of ['leave','wall','floor','car','expired','future','full','ceased']){
  const helper=new DuoLink(),world=newWorld();
  const ally={...ground,x:-16,health:85},site={...ground,stage:1,seconds:5};
  const motion={...ground,x:-9,active:true,vx:4,vz:0};
  const arena={...area};
  const next=t=>helper.relayGoal(ally,motion,site,arena,world,()=>[],t);
  assert.equal(next(1).aid,'joining');
  motion.vx=0;
  assert.equal(next(1.25).aid,'joining');
  if(change==='leave')motion.vx=-3;
  if(change==='wall')world.clear=()=>false;
  if(change==='floor')motion.y=4;
  if(change==='car')motion.active=false;
  if(change==='expired')site.seconds=0;
  if(change==='future')arena.future={x:14,z:0,radius:15};
  if(change==='full')ally.health=100;
  assert.equal(next(change==='ceased'?1.7:1.36),null,change);
  assert.equal(helper.headingTo,null);
 }
});

test('a wall inside sharing distance sends the companion to a visible offset rather than stopping',()=>{
 const helper=new DuoLink(),world=newWorld();
 const ally={...ground,x:-3,health:60},motion={...ground,vx:0,vz:0,active:true};
 world.clear=(a,b)=>(a.x+2)*(b.x+2)>0;
 const next=()=>helper.relayGoal(ally,motion,{...ground,seconds:5},area,world,()=>[],2);
 const walking=next();
 assert.equal(walking.aid,'joining');
 assert.ok(walking.point.x>-2);
 assert.equal(walking.wait,undefined);
 world.clear=()=>true;
 assert.equal(next().aid,'sharing');
});

test('a closing ring keeps a rendezvous on checked ground and releases it with a margin',()=>{
 const helper=new DuoLink(),world=newWorld();
 const ally={...ground,x:12};
 const motion={...ground,x:52,active:true};
 const arena={...area,outlook:{x:3,z:0,radius:40}};
 let checks=0;
 world.clearance=p=>{checks++;return p.z>0;};
 const find=t=>helper.insideGoal(ally,motion,arena,world,()=>[],t);
 const first=find(1);
 assert.ok(first.point.z>0&&distance(first.point,arena.outlook)<33);
 assert.equal(checks,2);
 Object.assign(ally,first.point);
 motion.x=35.5;
 assert.ok(find(1.5).wait);
 assert.equal(checks,2);
 motion.x=32;
 assert.equal(find(1.7),null);
 motion.x=50;world.surface=()=>NaN;
 assert.equal(find(2.1),null);
 assert.equal(helper.meeting,null);
});

test('a teammate at the receding edge has priority to return, then waits inside and rejoins',()=>{
 const {sim,match,ally,tick}=fixture();
 match.time=40;
 match.finale={x:0,z:0,radius:12};
 const r=match.zone().radius;
 sim.player.x=r-3;
 Object.assign(ally,{x:r-2,z:0});
 tick();
 assert.equal(ally.royaleIntent,'zone');
 let met=false;
 for(let i=0;i<40;i++){
  sim.player.x-=.33;
  tick();
  if(ally.royaleAid==='inside')met=true;
 }
 assert.ok(met);
 sim.player.x=ally.x-4;
 for(let i=0;i<4;i++)tick();
 assert.equal(ally.royaleAid,null);
 assert.ok(distance(ally,sim.player)<6);
});

test('Duo trail reads the latest pass through a corner instead of walking backwards through a loop',()=>{
 const sim={body:{grounded:true,y:.08},player:{...ground,health:100}};
 const log=new BuddyTrail();
 let t=0;
 for(const [x,z] of [[0,0],[2,0],[4,0],[4,2],[4,4],[2,4],[0,4],[0,2],[0,0],[-2,0],[-4,0],[-6,0],[-8,0],[-10,0]]){
  Object.assign(sim.player,{x,z});
  log.record(sim,t+=.2);
 }
 const waypoint=log.follow({...ground,runner:createRunner(71,0)},sim.player,area,null,true);
 assert.ok(waypoint.x<-2);
});

test('a discontinuity clears the relay gesture, and a moving gait never plants the feet for it',()=>{
 const m=new RoyalePresence(71);
 for(let k=0;k<14;k++)m.step({royaleAid:'sharing'},0,k/30,1/30,0);
 assert.ok(m.brace>.95);
 m.travel(30,40,2,0,true);
 for(let k=0;k<20;k++)m.step({royalePulse:.7},4,k/30,1/30,0);
 assert.deepEqual([m.brace,m.nod,m.relief],[0,0,0]);
});

test('a close regroup checks the recorded bend instead of skipping through a wall',()=>{
 const sim={body:{grounded:true,y:.08},player:{...ground,health:100}};
 const runner={...ground,runner:createRunner(92,0)},trail=new BuddyTrail();
 let now=0;
 for(const [x,z] of [[0,0],[0,2],[0,4],[2,4],[4,4],[4,2],[4,0]]){
  Object.assign(sim.player,{x,z});
  trail.record(sim,now+=.2);
 }
 let checks=0;
 const next=trail.follow(runner,sim.player,area,null,true,q=>{checks++;return q.x<1.8;});
 assert.deepEqual([next.x,next.z],[0,4]);
 assert.ok(checks<=4);
 assert.equal(trail.follow(runner,sim.player,area,null,true,()=>true),null);
 assert.equal(trail.follow(runner,sim.player,area,null,true,()=>false),null);
 trail.record(sim,now+7);
 assert.equal(trail.follow(runner,sim.player,area,null,true,q=>q.x<1.8),null);
});

test('an injured companion can meet the team in a narrow shared-recovery area',()=>{
 const {sim,match,ally,tick}=fixture();
 Object.assign(sim.player,{x:0,z:0});
 Object.assign(ally,{x:-10,z:0});
 sim.world.clearance=p=>distance(p,ground)>5;
 tick();
 assert.equal(ally.royaleAid,'joining');
 assert.ok(distance(ally.goal.point,ground)>5&&distance(ally.goal.point,ground)<7);
 assert.equal(ally.health,58);
 for(let i=0;i<5;i++)tick();
 assert.equal(ally.royaleAid,'sharing');
 assert.equal(ally.health,58);
 for(let i=0;i<4;i++)tick();
 assert.equal(match.relays.shared,1);
 assert.equal(ally.health,73);
});

test('a match-local call brings the companion around the end of a short wall, then waits with space',()=>{
 const sim={world:newWorld(),cars:()=>[],state:{npcs:[],pickups:[]},
  player:{...ground,id:'local',health:100},body:{grounded:true,y:.08}};
 const match=new RoyaleMatch3D(sim,ground,{mode:'duo',zoneSeed:92,seatCount:3});
 const ally=match.ally;
 Object.assign(ally,ground);
 Object.assign(match.bots[1],{x:-60,z:-30});
 for(const [x,z] of [[0,0],[0,2],[0,4],[2,4],[4,4],[4,2],[4,0]]){
  Object.assign(sim.player,{x,z});
  match.buddyTrail.record(sim,match.time+=.2);
 }
 // A short wall at x=2 ends at z=3.
 sim.world.clear=(a,b)=>(a.x-2)*(b.x-2)>0||a.z+(b.z-a.z)*(2-a.x)/(b.x-a.x)>=3;
 sim.world.move=(p,dx,dz)=>{
  if(!sim.world.clear(p,{x:p.x+dx,z:p.z+dz}))return true;
  p.x+=dx;p.z+=dz;return false;
 };
 assert.ok(match.cueAlly());
 for(let i=0;i<10;i++){
  const prev={x:ally.x,z:ally.z};
  match.step(.1);match.step(.1);
  if(!i)assert.equal(ally.royaleNavigation,'trail');
  assert.ok(distance(prev,ally)<1.4&&sim.world.clear(prev,ally));
 }
 assert.ok(ally.x>2&&ally.goal.wait&&distance(ally,sim.player)>1.25);
 assert.deepEqual([sim.player.x,sim.player.z],[4,0]);
});

// Both partners are stationary when called. There are no player footsteps
// beyond the wall for the companion to retrace.
function blockedCall(wall=2,end=2,side=1,playerX=6){
 const {sim,match,ally,tick}=fixture();
 match.time=0;
 match.relays.view=null;
 Object.assign(sim.player,{x:playerX,z:0});
 Object.assign(ally,ground);
 sim.world.clear=(a,b)=>(a.x-wall)*(b.x-wall)>0||
  side*(a.z+(b.z-a.z)*(wall-a.x)/(b.x-a.x))>=end;
 sim.world.move=(p,dx,dz)=>{
  if(!sim.world.clear(p,{x:p.x+dx,z:p.z+dz}))return true;
  p.x+=dx;p.z+=dz;return false;
 };
 assert.ok(match.cueAlly());
 return {sim,match,ally,tick};
}

test('a call without a trail finds either opening and finishes in sight before the signal expires',()=>{
 function run(...obstacle){
  const {sim,match,ally,tick}=blockedCall(...obstacle);
  const path=[];
  for(let i=0;i<15&&!ally.goal?.wait;i++){
   const before={x:ally.x,z:ally.z},attempts=match.routes.attempts;
   tick();
   assert.ok(match.routes.attempts-attempts<=4);
   assert.ok(distance(before,ally)<1.4&&sim.world.clear(before,ally));
   const snap=match.snapshot().ally;
   path.push([snap.x,snap.z,snap.navigation]);
   match.step(0);
   assert.deepEqual(match.snapshot().ally,snap);
  }
  assert.ok(path.some(([,,nav])=>nav==='detour'));
  assert.ok(ally.goal.wait&&match.allyCueState().active);
  assert.ok(sim.world.clear(ally,sim.player));
  assert.ok(distance(ally,sim.player)>=1.25&&distance(ally,sim.player)<5);
  assert.deepEqual([sim.player.x,sim.player.z],[obstacle[3]??6,0]);
  assert.notEqual(ally.runner.route?.key,'meet');
  return path;
 }
 // A narrow turn, mirrored longer walls and partners closer than the
 // ordinary stall detector's minimum distance.
 for(const wall of [[4,1.8],[2,3.2,1],[2,3.2,-1],[1,1.6,1,2]])
  assert.deepEqual(run(...wall),run(...wall));
});

test('traffic, a change of floor, boarding and ring pressure release an active Duo detour',()=>{
 for(const change of ['traffic','floor','car','zone']){
  const {sim,match,ally,tick}=blockedCall();
  for(let i=0;i<6&&ally.royaleNavigation!=='detour';i++)tick();
  assert.equal(ally.royaleNavigation,'detour');
  const destination=ally.runner.route.points.at(-1);
  if(change==='traffic')sim.cars=()=>[{...destination,w:1,d:1}];
  if(change==='floor')sim.body.y+=4;
  if(change==='car')sim.player.carId='kart';
  if(change==='zone')ally.x=match.zone().radius-1;
  tick();
  assert.notEqual(ally.royaleNavigation,'detour',change);
  assert.ok(!ally.runner.route?.points,change);
  if(change==='zone'){
   assert.equal(ally.royaleIntent,'zone');
   assert.equal(ally.runner.probeAfter,0);
  }
 }
});

test('a sealed wall yields no false meeting and a clear path releases the search',()=>{
 const {match,sim,ally,tick}=blockedCall(2,100);
 for(let i=0;i<7;i++){
  tick();
  assert.equal(ally.royaleNavigation,'route');
  assert.ok(!ally.goal.wait);
 }
 assert.equal(match.routes.completed,0);
 sim.world.clear=()=>true;
 tick();
 assert.equal(match.routes.active,null);
 assert.notEqual(ally.royaleNavigation,'route');
 assert.ok(ally.x>0);
});

test('a distant caller keeps the partner moving until close enough to check the corner',()=>{
 const {match,ally,tick}=blockedCall(5,2,1,10);
 tick();
 assert.ok(ally.x>0);
 assert.equal(match.routes.attempts,0);
 for(let i=0;i<14&&!match.routes.attempts;i++)tick();
 assert.ok(match.routes.attempts>0);
});
