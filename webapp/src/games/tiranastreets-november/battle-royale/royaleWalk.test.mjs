import {test} from 'node:test';
import assert from 'node:assert/strict';
import {RingCompass} from './royaleWalk.mjs';
import {RoyaleMatch3D} from './royaleMatch3D.mjs';
import {royaleMapFrame,projectRoyaleMiniMap} from './royaleMiniMap.mjs';

const destination={x:20,z:0};
function scene(){
 return {state:{npcs:[],pickups:[]},player:{x:0,z:0,health:100,id:'local'},cars:()=>[],
  body:{y:0,grounded:true},world:{clearance:()=>true,clear:()=>true,surface:()=>0,
    move(q,x,z){q.x+=x;q.z+=z;return false;}}};
}

test('the compass checks both steps and prefers the same detour until the street opens',()=>{
 const sim=scene(),compass=new RingCompass();
 const before={...sim.player};
 let barrier=true,otherSide=true;
 sim.world.clear=(_a,b)=>!(barrier&&b.x>1||otherSide&&b.z>.1);
 compass.step(sim,destination);
 assert.equal(compass.read(sim).detour,true);
 assert.ok(Math.abs(compass.read(sim).degrees)<.01);
 otherSide=false;
 compass.step(sim,destination);
 assert.ok(Math.abs(compass.read(sim).degrees)<.01);
 barrier=false;
 compass.step(sim,destination);
 assert.deepEqual(compass.read(sim),{degrees:90,detour:false});
 assert.deepEqual(sim.player,before);
 assert.equal(sim.body.y,0);
});
test('unwalkable edges, traffic, walls and floors suppress the cue within a fixed probe budget',()=>{
 for(const obstruction of ['roof','ceiling','traffic','wall','slide']){
  const sim=scene(),compass=new RingCompass();
  let sweeps=0;
  const move=sim.world.move;
  sim.world.move=(q,x,z)=>{
   sweeps++;
   if(obstruction==='wall')return true;
   if(obstruction==='slide')return false;
   return move(q,x,z);
  };
  if(obstruction==='roof')sim.world.surface=()=>-3;
  if(obstruction==='ceiling')sim.world.clearance=()=>false;
  if(obstruction==='traffic'){
   sim.cars=()=>[{x:0,z:0}];
   sim.world.clear=(_a,_b,cars)=>cars.length===0;
  }
  compass.step(sim,destination);
  assert.equal(compass.read(sim),null);
  assert.ok(sweeps>0&&sweeps<=10);
 }
});
test('no scans while idle or in a kart, no stale directions after a jump, landing or elimination',()=>{
 const compass=new RingCompass();
 for(const invalidate of [s=>s.player.x+=2,s=>s.body.y+=4,s=>s.body.grounded=false,
   s=>s.player.carId='kart',s=>s.player.aircraftId='flight',s=>s.player.health=0]){
  const sim=scene();
  compass.step(sim,destination);
  assert.ok(compass.read(sim));
  invalidate(sim);
  assert.equal(compass.read(sim),null);
 }
 const sim=scene();
 sim.world.move=()=>assert.fail('unexpected surface scan');
 compass.step(sim,null);
 sim.player.carId='kart';
 compass.step(sim,destination);
 assert.equal(compass.read(sim),null);
});
test('Solo and Duo use the same match clock for early warnings, re-entry, pause and rematch',()=>{
 for(const mode of ['solo','duo']){
  const sim=scene();
  const fresh=()=>new RoyaleMatch3D(sim,{x:0,z:0},{seatCount:4,zoneSeed:52,mode});
  const match=fresh();
  match.time=110;
  Object.assign(sim.player,{x:match.finale.x+10,z:match.finale.z});
  const tick=()=>{match.step(.10);match.step(.10);};
  tick();
  assert.ok(match.zoneBrief().cutoff>0);
  assert.equal(match.zoneBrief().roundSeconds,25);
  assert.ok(Math.abs(match.zoneBrief().walk.degrees+90)<1e-8);
  const paused=match.zoneBrief();
  match.step(0);match.step(-1);
  assert.deepEqual(match.zoneBrief(),paused);
  sim.player.x+=3;
  assert.equal(match.zoneBrief().walk,null);
  tick();
  assert.equal(match.zoneBrief().outside,true);
  assert.ok(Math.abs(match.zoneBrief().walk.degrees+90)<1e-8);
  sim.player.x=match.finale.x;
  tick();
  assert.equal(match.zoneBrief().walk,null);
  const retry=fresh().zoneBrief();
  assert.equal(retry.roundSeconds,135);
  assert.equal(retry.walk,null);
 }
});
test('returning player stays on the street layer as the last ring gets smaller',()=>{
 const zone={anchorX:-43,anchorZ:2,x:8,z:-3,radius:5};
 const player={x:73,z:-8,heading:0};
 const frame=royaleMapFrame(zone,player);
 assert.equal(projectRoyaleMiniMap(player,zone,royaleMapFrame(zone)).offMap,true);
 const marker=projectRoyaleMiniMap(player,zone,frame);
 assert.equal(marker.offMap,false);
 assert.equal(marker.outside,true);
 const original=projectRoyaleMiniMap(player,zone);
 assert.ok(Math.abs(original.x*frame.zoom+frame.roadX-marker.x)<1e-6);
 assert.equal(royaleMapFrame(zone,zone).zoom,9);
 const far=royaleMapFrame(zone,{...player,x:1200});
 assert.equal(far.zoom,1);
 assert.equal(far.x,zone.anchorX);
 assert.equal(far.z,zone.anchorZ);
});
