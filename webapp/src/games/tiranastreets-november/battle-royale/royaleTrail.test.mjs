import test from 'node:test';
import assert from 'node:assert/strict';
import {RoyaleMatch3D} from './royaleMatch3D.mjs';
import {RoyaleTrail,SECOND_WIND,STRIDE_METERS} from './royaleTrail.mjs';
import {createBody,stepMotor} from '../street-career/playerCore.mjs';
import {buildRoyaleMiniMapRoads} from './royaleMiniMap.mjs';

const zone={x:0,z:0,radius:115};
const noop=()=>{};
const simulation=()=>({
 player:{id:'local',x:0,z:0,health:100},body:createBody(),
 world:{clearance:()=>true,surface:()=>.08,clear:()=>true,move(p,x,z){p.x+=x;p.z+=z;}},
 state:{mode:'royale-local-3d',elapsed:0,npcs:[],pickups:[]},cars:()=>[],
});

test('second wind uses real grounded travel, then refills one sprint at 30/60/120Hz',()=>{
 for(const hz of [30,60,120]){
  const sim=simulation(),trail=new RoyaleTrail(sim,zone);
  let boosts=0;
  for(let tick=1;tick<=hz*9;tick++){
   sim.state.elapsed=tick/hz;
   stepMotor(sim.state,sim.player,sim.body,{yaw:0,pitch:0,x:0,y:1,fast:true},1/hz,sim.world,noop,noop);
   const before=sim.body.stamina;
   if(tick%(hz/5)===0)trail.step(sim,zone,tick/hz,0);
   if(sim.body.stamina>before){
    assert.ok(before<=20);
    assert.ok(Math.abs(sim.body.stamina-before-SECOND_WIND)<1e-8);
    boosts++;
   }
   if(tick===hz*5)assert.equal(trail.view.reserve,'ready');
  }
  assert.equal(boosts,1);
  assert.equal(trail.view.reserve,'spent');
  assert.equal(trail.view.meters,STRIDE_METERS);
  assert.equal(trail.view.frames,null);
  assert.ok(Math.abs(trail.view.distance-101)<=1);
  assert.equal(sim.player.health,100);
 }
});

test('no stride credit from a car, position correction, air, zone crossing or pause',()=>{
 const sim=simulation(),trail=new RoyaleTrail(sim,zone);
 sim.player.x=150;
 trail.step(sim,zone,.2,0);
 assert.equal(trail.view.distance,0);
 sim.player.x++;
 trail.step(sim,zone,.4,0);
 sim.player.carId='kart';
 sim.player.x=113;
 trail.step(sim,zone,.6,0);
 sim.player.x=112;
 trail.step(sim,zone,.8,0);
 delete sim.player.carId;
 sim.body.grounded=false;
 sim.player.x=111;
 trail.step(sim,zone,1,0);
 sim.player.x=110;
 trail.step(sim,zone,1.2,0);
 sim.body.grounded=true;
 sim.player.x=109;
 trail.step(sim,zone,1.4,0);
 const paused=trail.view;
 assert.equal(paused.meters,0);
 sim.player.x=108;
 trail.step(sim,zone,1.4,0);
 assert.equal(trail.view,paused);
 trail.step(sim,zone,1.6,1);
 assert.equal(trail.view.meters,1);
 trail.step(sim,zone,2,1,true);
 const {frames}=trail.view;
 assert.equal(frames[1].breakBefore,true);
 assert.ok(frames.some(f=>f.vehicle)&&frames.some(f=>f.event==='Relay 1'));
 assert.equal(frames.at(-1).event,'Finish');
 assert.equal(frames.at(-1).distance,5);
 assert.ok(Object.isFrozen(frames)&&frames.every(Object.isFrozen));
});

test('reserve waits for a sprint and is usable outside the ring',()=>{
 const sim=simulation(),trail=new RoyaleTrail(sim,zone);
 sim.body.stamina=17;
 for(let i=1;i<=45;i++){
  sim.player.x=i;
  trail.step(sim,zone,i*.2,0);
 }
 assert.equal(sim.body.stamina,17);
 sim.body.locomotion='sprint';
 sim.player.x++;
 const shifted={x:-45,z:2,radius:10};
 trail.step(sim,shifted,9.2,0);
 assert.equal(sim.body.stamina,52);
 sim.body.stamina=15;
 sim.player.x++;
 trail.step(sim,shifted,9.4,0);
 assert.equal(sim.body.stamina,15);
 trail.step(sim,shifted,10,0,true);
 const frame=trail.view.frames.at(-1);
 assert.equal(frame.ringX,-45);
 assert.equal(frame.radius,10);
 assert.equal(frame.outside,true);
 assert.equal(trail.view.outsideSeconds,1);
});

test('solo and duo recaps freeze immediately, even between match steps, and never carry to a rematch',()=>{
 for(const mode of ['solo','duo']){
  const sim=simulation(),match=new RoyaleMatch3D(sim,zone,{mode,seatCount:4,zoneSeed:224});
  match.step(.1);
  assert.equal(match.snapshot().trail.frames,null);
  sim.player.health=0;
  match.step(.01);
  const frames=match.snapshot().trail.frames;
  assert.equal(frames.length,2);
  assert.equal(frames.at(-1).health,0);
  assert.ok(!('bots' in frames[0])&&!('opponents' in frames[0]));
  for(let i=0;i<15;i++)match.step(.1);
  assert.equal(match.snapshot().trail.frames,frames);
  const again=new RoyaleMatch3D(simulation(),zone,{mode,seatCount:4,zoneSeed:224});
  assert.equal(again.snapshot().trail.distance,0);
  assert.equal(again.snapshot().trail.frames,null);
 }
});

test('a whole match produces a bounded route and a winner can review it',()=>{
 const sim=simulation(),match=new RoyaleMatch3D(sim,zone,{seatCount:3,zoneSeed:224});
 for(let i=1;i<=20;i++){
  sim.player.x=i;
  match.step(.1);
 }
 for(const bot of match.bots)bot.health=0;
 match.step(.1);match.step(.1);
 const {trail,result}=match.snapshot();
 assert.equal(result,'You win');
 assert.equal(trail.distance,20);
 assert.equal(trail.frames.at(-1).health,100);
 const run=new RoyaleTrail(sim,zone);
 for(let i=1;i<=1125;i++)run.step(sim,zone,i*.12,0,i===1125);
 assert.ok(run.view.frames.length<=227);
});

test('route review widens the map beyond the live minimap only as needed',()=>{
 const roads=[{a:[200,-20],b:[200,20],w:11,walk:false}];
 assert.equal(buildRoyaleMiniMapRoads(roads,zone).major,'');
 const walk={a:[0,0],b:[20,0],w:2,walk:true};
 assert.equal(buildRoyaleMiniMapRoads([walk,{...walk,tunnel:true}],zone,240,true).footpaths,'M60.00 60.00L65.00 60.00');
 assert.equal(buildRoyaleMiniMapRoads(roads,zone,240).major,'M110.00 55.00L110.00 65.00');
});
