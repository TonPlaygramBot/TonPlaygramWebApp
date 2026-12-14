import test from 'node:test';
import assert from 'node:assert/strict';
import {RoyaleMatch3D} from './royaleMatch3D.mjs';
import {RoyaleRelays} from './royaleRelay.mjs';
import {projectDuoMarker,projectRoyaleMiniMap,royaleMapFrame} from './royaleMiniMap.mjs';
import {RoyaleTrail} from './royaleTrail.mjs';

const zone={x:0,z:0,radius:115};
const simulated=()=>({
 player:{id:'local',x:0,z:0,health:85},
 body:{grounded:true,y:.08},
 world:{
  surface:()=>0,clearance:()=>true,clear:()=>true,
  move(q,x,z){q.x+=x;q.z+=z;return false;}
 },
 state:{npcs:[],pickups:[]},cars:()=>[]
});

test('a blocked meetup tests alternate points without changing player position, calling order or movement speed',()=>{
 const sim=simulated(),match=new RoyaleMatch3D(sim,zone,{mode:'duo',seatCount:3,zoneSeed:23});
 Object.assign(match.ally,{x:9,z:0});
 sim.world.clearance=p=>!(p.x>3&&p.x<5&&Math.abs(p.z)<1);
 assert.ok(match.cueAlly());
 match.step(.1);match.step(.1);
 const {ally,allyCue}=match.snapshot();
 assert.equal(ally.intent,'regroup');
 assert.ok(allyCue.active);
 assert.ok(Math.abs(match.ally.goal.point.z)>1);
 assert.ok(ally.x<9&&Math.hypot(ally.x-9,ally.z)<1.5);
 assert.equal(sim.player.x,0);
 sim.world.clearance=()=>false;
 match.step(.1);match.step(.1);
 assert.ok(match.snapshot().ally.blocked);
 assert.equal(match.snapshot().ally.effort,'recover');
 assert.deepEqual([ally.x,ally.z],[match.ally.x,match.ally.z]);
});

test('a relay reports current share eligibility before awarding and rechecks the last step',()=>{
 const sim=simulated(),relays=new RoyaleRelays(),ally={x:16,z:0,y:.08,health:70};
 let time=6;
 const step=()=>relays.step(sim,ally,time+=.1,.1,()=>zone);
 for(let i=0;i<10;i++)step();
 const {x,z}=relays.view;
 Object.assign(sim.player,{x,z});
 Object.assign(ally,{x:x+1,z});
 step();assert.equal(relays.view.shareReady,true);
 ally.y+=4;step();assert.equal(relays.view.shareReady,false);
 ally.y=.08;step();assert.equal(relays.view.shareReady,true);
 sim.world.clear=(a,b)=>a.x===b.x;
 for(let i=0;i<12;i++)step();
 assert.equal(relays.view.claimed,true);
 assert.equal(relays.view.ally,0);
 assert.equal(ally.health,70);
 assert.equal(relays.shared,0);
});

test('Duo review samples same-level on-foot time, breaks corrections and freezes independent frames',()=>{
 const sim=simulated(),ally={x:1,z:0,y:.08,health:80};
 const trail=new RoyaleTrail(sim,zone,ally);
 let tick=0;
 const step=(end=false)=>trail.step(sim,zone,++tick*.2,0,end,ally);
 for(let i=0;i<10;i++)step();
 assert.equal(trail.view.frames,null);
 ally.y+=5;
 for(let i=0;i<15;i++)step();
 sim.player.carId='cart';ally.y=.08;
 for(let i=0;i<10;i++)step();
 delete sim.player.carId;step();
 ally.x=21;step();
 ally.health=0;step();step(true);
 const {frames}=trail.view;
 assert.equal(frames.at(-1).togetherSeconds,2);
 assert.ok(frames.some(f=>f.event==='Ally out'));
 assert.ok(frames.some(f=>f.partner.breakBefore));
 assert.equal(frames[0].partner.health,80);
 assert.equal(frames.at(-1).partner.health,0);
 assert.ok(frames.every(f=>Object.isFrozen(f.partner)));
 assert.ok(frames.every(f=>!('opponents' in f)&&!('bots' in f)));
 step();
 assert.equal(trail.view.frames,frames);
 const solo=new RoyaleTrail(sim,zone);
 solo.step(sim,zone,1,0,true);
 assert.ok(solo.view.frames.every(f=>!('partner' in f)));
});

test('a lost teammate position breaks the route even between rendered samples',()=>{
 const sim=simulated(),ally={x:1,z:0,y:.08,health:74};
 const trail=new RoyaleTrail(sim,zone,ally);
 trail.step(sim,zone,.2,0,false,ally);
 trail.step(sim,zone,NaN,0,false,ally);
 ally.x=NaN;
 trail.step(sim,zone,.4,0,false,ally);
 ally.x=65;
 trail.step(sim,zone,.6,0,false,ally);
 trail.step(sim,zone,.8,0,true,ally);
 const {frames}=trail.view;
 assert.equal(frames.length,4);
 assert.ok(frames.every(f=>Number.isFinite(f.time)&&(!f.partner||Number.isFinite(f.partner.x))));
 assert.equal(frames[1].partner,undefined);
 assert.equal(frames[2].partner.x,65);
 assert.equal(frames.at(-1).togetherSeconds,0);
 assert.ok(!frames.some(f=>f.event==='Ally out'||f.event==='Together'));
});


test('shared border pixels never turn a distant teammate into a nearby marker',()=>{
 for(const [x,z] of [[1,0],[1,1],[0,1],[-1,1],[-1,0],[-1,-1],[0,-1],[1,-1]]){
  const player={x:x*180,z:z*180,heading:0};
  const frame=royaleMapFrame(zone,player),marker=projectRoyaleMiniMap(player,zone,frame);
  const locate=(distance,height)=>projectDuoMarker(player,0,
   {x:player.x+x*distance,z:player.z+z*distance,y:height,health:70},zone,frame,marker);
  const far=locate(35,0);
  assert.equal(far.kind,'bearing');
  assert.ok(far.x>=6&&far.x<=114&&far.y>=6&&far.y<=114);
  assert.ok(Math.hypot(marker.x-far.x,marker.y-far.y)>=11.99);
  assert.equal(far.angle,Math.atan2(x,-z)*180/Math.PI);
  assert.equal(locate(4,0).kind,'near');
  assert.equal(locate(1,1.2).kind,'above');
  assert.equal(locate(1,-1.2).kind,'below');
 }
});
