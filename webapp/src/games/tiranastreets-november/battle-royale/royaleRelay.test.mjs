import {test} from 'node:test';
import assert from 'node:assert/strict';
import {RoyaleMatch3D} from './royaleMatch3D.mjs';
import {RoyaleRelays} from './royaleRelay.mjs';
import {royaleMapFrame,projectRoyaleMiniMap} from './royaleMiniMap.mjs';
import {travelToRing} from './royaleTravel.mjs';

const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const center={x:0,z:0};
const fixture=()=>({
 player:{id:'local',...center,health:92,armor:0},
 body:{grounded:true,y:0},
 world:{
  surface:()=>0,clearance:()=>true,clear:()=>true,
  move(q,x,z){q.x+=x;q.z+=z;return false;}
 },
 state:{npcs:[],pickups:[]},cars:()=>[]
});
function relayRun(){
 const sim=fixture(),relay=new RoyaleRelays(),ally={x:16,z:0,y:0,health:55};
 let t=5.9;
 const run=(count=1,at=t)=>{
  t=at;
  for(let i=0;i<count;i++){
   t+=.1;relay.step(sim,ally,t,.1,()=>({...center,radius:115}));
  }
  return relay.view;
 };
 const moveToRelay=()=>Object.assign(sim.player,{x:relay.view.x,z:relay.view.z});
 return {sim,relay,ally,run,moveToRelay};
}
test('each timed relay rewards one continuous on-foot hold and nearby living teammates only once',()=>{
 const {sim,relay,ally,run,moveToRelay}=relayRun();
 run(10);
 assert.equal(relay.view.stage,1);
 assert.equal(relay.view.meters,16);
 moveToRelay();
 assert.equal(run(8).near,true);
 sim.player.carId='kart';assert.equal(run().progress,0);
 delete sim.player.carId;
 sim.body.grounded=false;assert.equal(run(16).near,false);sim.body.grounded=true;
 sim.body.y=9;assert.equal(run(16).near,false);sim.body.y=0;
 sim.world.clear=()=>false;assert.equal(run(16).near,false);sim.world.clear=()=>true;
 assert.equal(run(14).claimed,false);
 const v=run(2);
 assert.deepEqual([v.claimed,v.health,v.armor,v.ally],[true,8,7,15]);
 assert.deepEqual([sim.player.health,sim.player.armor,ally.health],[100,7,70]);
 assert.equal(run(30),null);
 assert.deepEqual([relay.count,relay.shared],[1,1]);
 run(10,30);moveToRelay();
 ally.health=0;
 assert.equal(run(16).armor,20);
 assert.equal(ally.health,0);
 assert.equal(run(5,52),null);
 run(10,57);moveToRelay();
 assert.equal(run(16).armor,25);
 assert.equal(relay.count,3);
 assert.equal(sim.player.armor,52);
 assert.equal(run(10,78),null);
});
test('relay locations avoid blocked paths, unsupported surfaces and impossible end rings without moving Turi',()=>{
 const {sim,run}=relayRun(),start={...sim.player};
 const moves=[];
 sim.world.move=(q,x,z)=>{moves.push(Math.hypot(x,z));q.x+=x;q.z+=z;return Math.abs(q.z)<.1;};
 const view=run(20);
 assert.ok(Math.abs(view.z)>2);
 assert.ok(moves.length<=20&&moves.every(d=>d<=2.5));
 assert.deepEqual(sim.player,start);
 const blocked=relayRun();blocked.sim.world.surface=()=>-5;
 assert.equal(blocked.run(120),null);
 const parked=relayRun();parked.sim.cars=()=>[{x:16,z:0}];
 assert.ok(Math.abs(parked.run(20).z)>2);
 const sunset=new RoyaleRelays();
 for(let t=57;t<78;t+=.1)sunset.step(sim,null,t,.1,()=>({x:120,z:0,radius:10}));
 assert.equal(sunset.view,null);
});
test('a nearby ally on another floor or across a wall does not share recovery',()=>{
 for(const reason of ['plane','wall','away']){
  const {sim,ally,run,moveToRelay}=relayRun();run(10);moveToRelay();
  if(reason==='plane')ally.y=5;
  if(reason==='wall'){ally.x+=1;sim.world.clear=(a,b)=>a.x===b.x;}
  if(reason==='away')ally.x+=8;
  assert.equal(run(16).ally,0);
  assert.equal(ally.health,55);
 }
});
test('match snapshots report secured relays, pause does not charge, a fresh match resets progress',()=>{
 const sim=fixture();
 const match=new RoyaleMatch3D(sim,center,{seatCount:2,zoneSeed:15});
 const rival=match.bots[0];rival.nextTag=Infinity;
 for(let i=0;i<9*60;i++)match.step(1/60);
 const beacon=match.snapshot().relay;
 assert.ok(beacon&&!beacon.claimed);
 Object.assign(sim.player,{x:beacon.x,z:beacon.z});
 for(let i=0;i<120;i++)match.step(0);
 assert.equal(match.snapshot().relay.progress,0);
 for(let i=0;i<120;i++)match.step(1/60);
 assert.equal(match.snapshot().relayCount,1);
 assert.equal(match.snapshot().relay.claimed,true);
 assert.equal(match.snapshot().relay.armor,7);
 const fresh=new RoyaleMatch3D(fixture(),center,{seatCount:2,zoneSeed:15});
 assert.equal(fresh.snapshot().relay,null);
 assert.equal(fresh.snapshot().relayCount,0);
});
test('player-specific edge forecast respects the stationary start, moving center and final wait',()=>{
 const sim=fixture(),match=new RoyaleMatch3D(sim,center,{seatCount:2,zoneSeed:71});
 sim.player.x=114;
 assert.equal(match.zoneBrief().cutoff,null);
 match.time=21;
 const initial=match.zoneBrief().cutoff;
 assert.ok(initial>=3&&initial<=4);
 match.time+=initial;
 assert.equal(match.zoneBrief().outside,true);
 assert.equal(match.zoneBrief().cutoff,null);
 Object.assign(sim.player,{x:match.finale.x+10,z:match.finale.z});
 match.time=108;assert.equal(match.zoneBrief().cutoff,6);
 sim.player.x=match.finale.x;assert.equal(match.zoneBrief().cutoff,null);
});
test('zoomed map aligns road coordinates, zone, player and clamped off-map objectives',()=>{
 for(const radius of [115,91,54,12,5]){
  const zone={x:26,z:-22,radius,anchorX:18,anchorZ:-5};
  const player={x:25,z:-21,heading:-Math.PI/2};
  const frame=royaleMapFrame(zone);
  const old=projectRoyaleMiniMap(player,zone),m=projectRoyaleMiniMap(player,zone,frame);
  assert.ok(Math.abs(m.x-(old.x*frame.zoom+frame.roadX))<1e-7);
  assert.ok(Math.abs(m.y-(old.y*frame.zoom+frame.roadY))<1e-7);
  assert.equal(m.heading,90);assert.ok(!m.outside&&!m.offMap);
  const far=projectRoyaleMiniMap({...player,x:320},zone,frame);
  assert.ok(far.offMap&&far.outside);assert.equal(far.x,113);
  if(radius<75){assert.equal(m.ringX,60);assert.equal(m.ringY,60);}
 }
});
test('inbound movement rounds a blind corner without snapping and steers around nearby runners',()=>{
 const actor={x:6,y:0,z:0,side:1},other={x:5.6,y:0,z:0,health:100};
 const floor=fixture().world;
 const q=travelToRing(floor,actor,center,.5,1,[actor,other]);
 assert.ok(Math.abs(q.z)>.1);
 other.y=4;
 assert.ok(Math.abs(travelToRing(floor,actor,center,.5,1,[actor,other]).z)<1e-6);
 floor.move=(p,x,z)=>{
  const blocked=p.x>=3&&p.x+x<3&&Math.abs(p.z+z)<3;
  if(!blocked)p.x+=x;
  p.z+=z;
  return blocked;
 };
 for(let i=0;i<28&&distance(center,actor)>.5;i++){
  const next=travelToRing(floor,actor,center,.5,i*.15,[actor]);
  assert.ok(distance(next,actor)<=.5000001);
  Object.assign(actor,next);
 }
 assert.ok(distance(actor,center)<.6);
});
