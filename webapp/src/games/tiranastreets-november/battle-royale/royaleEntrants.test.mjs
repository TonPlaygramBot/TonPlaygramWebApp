import test from 'node:test';
import assert from 'node:assert/strict';
import {RoyaleMatch3D,chooseRoyaleGoal} from './royaleMatch3D.mjs';
import {BuddyTrail,createRunner,exploreGoal,runnerPace,startRunnerTick} from './royaleEntrants.mjs';
import {EntrantRoutes,RingEntries,separateHeading} from './royaleTravel.mjs';

const origin={x:0,z:0};
const gap=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const simFixture=()=>({
 world:{surface:()=>0,clear:()=>true,clearance:()=>true,move(q,x,z){q.x+=x;q.z+=z;return false;}},
 player:{...origin,id:'local',health:100},state:{npcs:[],pickups:[]},body:{grounded:true,y:.08},cars:()=>[],
});
const game=(extra={})=>{
 const sim=simFixture();
 const match=new RoyaleMatch3D(sim,origin,{zoneSeed:68,seatCount:3,openingSeconds:0,...extra});
 const tick=(n=1)=>{for(let i=0;i<3*n;i++)match.step(.05);};
 return {match,sim,tick};
};

test('thirty-seat movement is reproducible and a fresh seed changes the route before ring movement',()=>{
 function run(zoneSeed){
  const {match,tick}=game({zoneSeed,seatCount:30,openingSeconds:12});
  tick(33);
  assert.equal(match.bots.length,29);
  const positions=match.bots.map(b=>[b.x,b.z,b.royaleIntent,b.royaleExertion,b.royaleStamina]);
  assert.ok(new Set(match.bots.map(b=>b.runner.pace)).size>25);
  match.step(0);match.step(-1);match.step(NaN);
  assert.deepEqual(match.bots.map(b=>[b.x,b.z,b.royaleIntent,b.royaleExertion,b.royaleStamina]),positions);
  return positions;
 }
 assert.deepEqual(run(68),run(68));
 assert.notDeepEqual(run(68),run(69));
});

test('entrants resume ordinary decisions and the Duo cue works in the 5 m finale',()=>{
 const {match,sim,tick}=game({mode:'duo'});
 match.time=125;
 const {x,z,radius}=match.zone();
 assert.equal(radius,5);
 Object.assign(sim.player,{x,z});
 const [ally,rival]=match.bots;
 Object.assign(ally,{x:x-2,z,weapon:'token',zoneCommitted:true});
 Object.assign(rival,{x:x+2,z,weapon:'token',zoneCommitted:true});
 assert.equal(match.cueAlly(),true);
 tick();
 assert.equal(ally.goal.type,'buddy');
 assert.equal(rival.goal.type,'contest');
 assert.equal(rival.zoneCommitted,false);
 Object.assign(rival,{x:x+5.8,z});
 tick();
 assert.equal(rival.goal.type,'zone');
 tick(6);
 assert.equal(rival.zoneCommitted,false);
 assert.ok(gap(rival,{x,z})<=3.75);
});

test('a receding safe edge has an earlier return than the approaching edge',()=>{
 const arena={center:origin,radius:60,shrinkSpeed:1.55,future:{x:3,z:0,radius:54.6}};
 const decide=x=>chooseRoyaleGoal({x,z:0},{zoneLead:0,scan:30,engage:17},arena,[],[],0).type;
 assert.equal(decide(-50),'zone');
 assert.equal(decide(50),'roam');
});

test('ground distance consumes stamina, a blocked sprint does not, recovery has hysteresis',()=>{
 const bot={runner:createRunner(68,2),speed:0,royaleExertion:'burst'};
 const profile={pace:4.5,id:'sprinter'};
 startRunnerTick(bot,.2);
 assert.equal(bot.royaleStamina,100);
 for(let i=0;i<90;i++){
  const {effort,stride}=runnerPace(bot,profile,'zone',14,i*.2,.2,false);
  bot.speed=stride/.2;
  bot.royaleExertion=effort;
  startRunnerTick(bot,.2);
  assert.ok(bot.royaleStamina>=0&&bot.royaleStamina<=100);
  if(bot.runner.tired)break;
 }
 assert.ok(bot.runner.tired);
 assert.equal(runnerPace(bot,profile,'zone',8,22,.2,false).effort,'recover');
 bot.speed=0;
 while(bot.royaleStamina<40)startRunnerTick(bot,.2);
 assert.ok(bot.runner.tired);
 while(bot.royaleStamina<60)startRunnerTick(bot,.2);
 assert.equal(bot.runner.tired,false);
});

test('a prolonged contest gives way to real exploration with no automatic score or health refill',()=>{
 const {match,tick,sim}=game({seatCount:2});
 const [actor]=match.bots;
 Object.assign(actor,{x:3,z:0,weapon:'token',health:70});
 tick();
 assert.equal(actor.royaleIntent,'contest');
 while(match.time<7&&actor.royaleIntent!=='recover')tick();
 assert.equal(actor.royaleIntent,'recover');
 assert.equal(actor.observed,null);
 const hp=sim.player.health,x=actor.x,z=actor.z;
 tick(6);
 assert.equal(sim.player.health,hp);
 assert.ok(gap(actor,{x,z})>1);
 assert.equal(actor.health,70);
});

test('Duo rejoins automatically across distance and returns to personal space',()=>{
 const {match,tick,sim}=game({mode:'duo'});
 const [ally,rival]=match.bots;
 Object.assign(ally,{x:19,z:0,weapon:'token'});
 Object.assign(rival,{x:-51,z:0});
 tick();
 assert.equal(ally.royaleIntent,'regroup');
 assert.equal(ally.royaleExertion,'burst');
 assert.equal(match.snapshot().allyCue.active,false);
 tick(30);
 assert.equal(ally.royaleIntent,'buddy');
 assert.ok(gap(ally,sim.player)>2&&gap(ally,sim.player)<6);
 assert.equal(ally.runner.regroup,false);
});

test('a nearby injured teammate rejoins an active relay, but only a completed hold can heal',()=>{
 const {match,tick,sim}=game({mode:'duo'});
 const [ally,rival]=match.bots;
 Object.assign(rival,{x:-88,z:-1});
 Object.assign(ally,{x:9,z:0,health:50});
 match.time=9;
 match.relays.step(sim,ally,match.time,0,()=>match.zone());
 match.relays.site={x:0,z:0,y:.08};
 match.relays.view={...match.relays.site,near:true,claimed:false};
 tick();
 assert.equal(ally.royaleIntent,'regroup');
 assert.equal(ally.health,50);
 tick(4);
 assert.ok(gap(ally,sim.player)<7);
 assert.equal(ally.health,50);
 tick(6);
 assert.equal(ally.health,65);
 assert.equal(match.snapshot().relayShares,1);
});

test('Duo remembers a bend, resets on a vehicle transition and refuses a route outside the ring',()=>{
 const sim=simFixture(),trail=new BuddyTrail();
 const ally={x:0,z:0,y:.08,health:100,runner:createRunner(1,0)};
 const arena={center:origin,radius:115};
 for(let i=0;i<=16;i++){
  sim.player.x=Math.min(i,5)*1.5;
  sim.player.z=Math.max(0,i-5)*1.5;
  trail.record(sim,i*.15);
 }
 const turn=trail.follow(ally,sim.player,arena,null,false);
 assert.equal(turn.z,0);
 assert.ok(turn.x>2&&turn.x<6);
 assert.equal(trail.follow(ally,sim.player,{center:origin,radius:12},null,false),null);
 sim.player.carId='kart';
 trail.record(sim,3);
 assert.equal(trail.follow(ally,sim.player,arena,null,false),null);
});

test('a shared route budget finds a verified street detour without steering or teleporting another actor',()=>{
 const sim=simFixture(),routes=new EntrantRoutes();
 sim.world.clear=(a,b)=>{
  if((a.x-2.75)*(b.x-2.75)>0)return true;
  const z=a.z+(b.z-a.z)*(2.75-a.x)/(b.x-a.x);
  return Math.abs(z)>1.25;
 };
 const bots=Array.from({length:29},(_,i)=>({...origin,y:.08,side:i%2,runner:createRunner(68,i)}));
 const target={x:9,z:0};
 let detour;
 for(let i=0;i<36&&!detour;i++){
  const before=routes.attempts;
  for(const b of bots){
   const next=routes.waypoint(b,target,'buddy',i*.15,sim.world,sim.cars);
   if(next&&next!==b)detour=b;
   assert.equal(b.x,0);
   assert.equal(b.z,0);
  }
  assert.ok(routes.attempts-before<=4);
 }
 assert.ok(detour);
 let start=detour;
 const path=detour.runner.route.points;
 assert.ok(path.some(p=>Math.abs(p.z)>1.25));
 for(const point of path){
  assert.ok(sim.world.clear(start,point));
  assert.ok(gap(start,point)<2.6);
  start=point;
 }
 assert.equal(routes.waypoint(detour,{x:-10,z:0},'zone',6,sim.world,sim.cars),null);
 assert.equal(detour.runner.route.points,null);
});

test('movement steering gives space only to live runners ahead on the same floor',()=>{
 const bot={...origin,y:.08},peer={x:.8,z:.2,y:.08,health:100};
 assert.ok(Math.abs(separateHeading(bot,0,[peer]))>.1);
 for(const change of [{y:8},{x:-.8},{health:0}])assert.equal(separateHeading(bot,0,[{...peer,...change}]),0);
});

test('a world correction or impossible floor change cannot move a bot or spend stamina',()=>{
 const {match,tick,sim}=game({seatCount:2});
 const [actor]=match.bots;
 const {x,y,z}=actor;
 for(const change of [{x:x+30},{z:z+30},{y:y+7},{y:NaN}]){
  sim.world.move=q=>{Object.assign(q,change);return true;};
  tick();
  assert.deepEqual([actor.x,actor.y,actor.z,actor.speed,actor.royaleStamina],[x,y,z,0,100]);
 }
});

test('each runner receives a checked ring entry and a detour turn during a sustained blockage',()=>{
 const routes=new EntrantRoutes(),entries=new RingEntries();
 const sim=simFixture(),goal={x:12,z:0},arena={center:origin,radius:115};
 const runners=Array.from({length:29},(_,i)=>({...origin,y:.08,turn:0,side:i%2,runner:createRunner(92,i)}));
 let samples=0;
 sim.world.move=()=>true;
 sim.world.clearance=()=>{samples++;return false;};
 for(let tick=0;tick<75;tick++){
  const before=routes.attempts,old=samples,now=tick*.2;
  for(const b of runners){
   routes.waypoint(b,goal,'zone',now,sim.world,sim.cars);
   assert.equal(entries.choose(b,goal,arena,sim.world,sim.cars,now),goal);
  }
  assert.ok(routes.attempts-before<=4);
  assert.ok(samples-old<=3);
 }
 assert.ok(runners.every(b=>b.runner.probeAfter&&b.runner.nextEntry));
 assert.ok(runners.every(b=>b.x===0&&b.z===0));
});

test('an abandoned ring request yields its place without spending another fan',()=>{
 const entries=new RingEntries(),sim=simFixture(),goal={x:20,z:0},arena={center:origin,radius:54};
 const [first,gone,last]=[0,1,2].map(i=>({...origin,y:.08,runner:createRunner(92,i)}));
 const check=(b,t)=>entries.choose(b,goal,arena,sim.world,sim.cars,t);
 assert.notEqual(check(first,0),goal);
 assert.equal(check(gone,0),goal);
 assert.equal(check(last,0),goal);
 check(last,.2);
 assert.notEqual(check(last,.4),goal);
 assert.equal(gone.runner.entry,undefined);
});

test('individual exploration stops fit their walking time and are stable until reached',()=>{
 const {world}=simFixture();
 const arena={center:origin,radius:115},profile={patrol:.62,pace:3.9};
 const stops=new Set();
 for(let i=0;i<29;i++){
  const bot={...origin,turn:0,runner:createRunner(92,i)};
  const {point}=exploreGoal(bot,profile,arena,world,2);
  assert.ok(gap(bot,point)>2&&gap(bot,point)<profile.pace*bot.runner.pace*.82*(point.until-2));
  assert.equal(exploreGoal(bot,profile,arena,world,2.2).point,point);
  stops.add(point.x);
  bot.x=point.x;bot.z=point.z;
  const next=exploreGoal(bot,profile,arena,world,8);
  assert.ok(gap(point,next.point)>=5);
 }
 assert.equal(stops.size,29);
});

test('blocked destinations get shorter alternatives and exhausted checks respect the retry delay',()=>{
 const {world}=simFixture(),arena={center:origin,radius:115},profile={pace:3.9,patrol:.62};
 const bot={...origin,turn:0,runner:createRunner(92,0)};
 let checks=0;
 world.clearance=p=>{checks++;return gap(p,origin)<14;};
 const first=exploreGoal(bot,profile,arena,world,0);
 assert.ok(!first.resting&&gap(first.point,origin)<14&&checks<=3);
 bot.x=100;
 bot.turn++;
 world.clearance=()=>{checks++;return false;};
 const blocked=exploreGoal(bot,profile,arena,world,1);
 assert.ok(blocked.resting);
 const count=checks;
 assert.equal(exploreGoal(bot,profile,arena,world,1.2).point,blocked.point);
 assert.equal(checks,count);
 assert.notEqual(exploreGoal(bot,profile,arena,world,2).point,blocked.point);
});

test('a vehicle moving onto the next bend cancels it and the runner finds another checked path',()=>{
 const {world}=simFixture(),routes=new EntrantRoutes(),cars=[];
 const bot={...origin,y:.08,side:1,runner:createRunner(68,1)};
 const step=now=>routes.waypoint(bot,{x:9,z:0},'zone',now,world,()=>cars);

 assert.equal(step(0),null);
 const first=step(1.8);
 assert.ok(first&&first!==bot);
 // The vehicle misses the centre line but overlaps the runner's body.
 // Visibility alone would repeatedly generate the same invalid path.
 const vehicle={...first,z:first.z+.6,w:.9,d:.9};
 cars.push(vehicle);
 const attempts=routes.attempts;
 assert.equal(step(1.95),null);
 assert.equal(bot.runner.route.points,null);
 assert.equal(step(2.4),null);
 assert.equal(routes.attempts,attempts);
 let replacement;
 for(let i=0;i<6;i++){
  const before=routes.attempts;
  const next=step(2.7+i*.15);
  assert.ok(routes.attempts-before<=4);
  if(next&&next!==bot){replacement=next;break;}
 }
 assert.ok(replacement&&gap(vehicle,replacement)>.9);
 assert.deepEqual([bot.x,bot.z],[0,0]);
});

test('progress at a bend renews its timeout, while stalling releases it before route expiry',()=>{
 const {world,cars}=simFixture(),routes=new EntrantRoutes();
 const bot={...origin,y:.08,side:1,runner:createRunner(68,1)};
 const step=now=>routes.waypoint(bot,{x:9,z:0},'buddy',now,world,cars);
 step(0);
 const first=step(1.8);
 bot.x=.5;
 assert.equal(step(2.5),first);
 assert.equal(step(3.2),first);
 bot.x=first.x;
 const next=step(3.35);
 assert.ok(next&&next!==first);
 assert.equal(step(4.1),next);
 assert.equal(step(4.4),null);
 assert.equal(bot.runner.route.points,null);
 assert.ok(4.4<bot.runner.route.until);
 // Resuming normal walking cancels the early retry.
 bot.x+=.8;
 assert.equal(step(5.15),null);
 assert.equal(routes.completed,1);
});

test('cached ring entry respects cars at the same elevation and keeps a bridge above traffic',()=>{
 const sim=simFixture(),entries=new RingEntries(),cars=[];
 const arena={center:origin,radius:50};
 const bot={x:52,z:0,y:.08,side:1,runner:createRunner(68,1)};
 const requested={x:22,z:0};
 const choose=now=>entries.choose(bot,requested,arena,sim.world,()=>cars,now);
 const first=choose(0);
 assert.notEqual(first,requested);
 cars.push({x:first.x,z:first.z+.1,w:2,d:4});
 assert.equal(choose(.15),requested);
 assert.equal(bot.runner.entry,null);
 const next=choose(.9);
 assert.ok(next!==requested&&gap(next,first)>3);
 // StreetWorld only returns a raised deck when it is below the query limit.
 // Both the ground-level car and the upper entrant share its footprint.
 sim.world.surface=(_x,z,below=Infinity)=>Math.abs(z)<2&&5<=below?5:0;
 bot.runner=createRunner(68,1);
 const lower=new RingEntries().choose(bot,requested,arena,sim.world,()=>cars,0);
 assert.equal(lower.y,0);
 assert.ok(gap(lower,first)>3);
 const upper=new RingEntries();
 bot.runner=createRunner(68,1);
 bot.y=5;
 const bridge=upper.choose(bot,requested,arena,sim.world,()=>cars,0);
 assert.equal(bridge.y,5);
 assert.equal(upper.choose(bot,requested,arena,sim.world,()=>cars,.15),bridge);
});

test('solo and Duo recompute an occupied zone destination in the active match loop',()=>{
 for(const mode of ['solo','duo']){
  const {sim,match,tick}=game({mode});
  const bot=match.bots[0];
  const zone=match.zone();
  Object.assign(bot,{x:zone.x+zone.radius-1,z:zone.z});
  tick();
  assert.equal(bot.goal.type,'zone');
  const entry=bot.runner.entry.point;
  assert.equal(bot.goal.point,entry);
  sim.cars=()=>[{x:entry.x,z:entry.z,w:2,d:4}];
  const before={x:bot.x,z:bot.z};
  tick();
  assert.equal(bot.goal.type,'zone');
  assert.notEqual(bot.goal.point,entry);
  assert.equal(bot.runner.entry,null);
  assert.ok(gap(before,bot)<1.5);
 }
});
