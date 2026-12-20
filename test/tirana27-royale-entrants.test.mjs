import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createState,FREE_ROAM} from '../webapp/src/games/tiranastreets-november/shared/engine.mjs';
import {StreetSimulation} from '../webapp/src/games/tiranastreets-november/street-career/StreetSimulation.mjs';
import {RoyaleMatch3D} from '../webapp/src/games/tiranastreets-november/battle-royale/royaleMatch3D.mjs';

// Exercise just the bot clock and existing collision world with Turi stationary.
// Keep this separate from a browser frame-rate or graphics measurement.
test('a seeded 30-seat round has independent movement on the real Tirana collision map',t=>{
 const state=createState([{id:'local',name:'Turi'}],FREE_ROAM.id,'royale-local-3d');
 const sim=new StreetSimulation(state,undefined,{civicWalk:false});
 const match=new RoyaleMatch3D(sim,sim.player,{mode:'duo',seatCount:30,zoneSeed:68});
 assert.equal(match.snapshot().remaining,30);
 const stats=match.bots.map(b=>({x:b.x,z:b.z,distance:0,intents:new Set(),effort:new Set(),min:100}));
 const decisions=new Set(),stops=new Set(),walkers=new Set();
 let updates=0,previous=0;
 for(let i=0;i<24*60&&!match.result;i++){
  state.elapsed=(i+1)/60;
  match.step(1/60);
  if(match.time===previous)continue;
  updates++;
  const dt=match.time-previous;
  previous=match.time;
  if(match.time<12)assert.equal(sim.player.health,100);
  match.bots.forEach((bot,k)=>{
   const row=stats[k],ds=Math.hypot(bot.x-row.x,bot.z-row.z);
   assert.ok(Number.isFinite(ds)&&Number.isFinite(bot.y)&&bot.royaleStamina>=0&&bot.royaleStamina<=100);
   assert.ok(ds<=7.5*dt+.08,'no map snapping on this dropsite');
   row.distance+=ds;
   row.x=bot.x;
   row.z=bot.z;
   row.min=Math.min(row.min,bot.royaleStamina);
   row.intents.add(bot.royaleIntent);
   row.effort.add(bot.royaleExertion);
   decisions.add(bot.royaleIntent);
   const stop=bot.runner.waypoint;
   if(bot.goal?.type==='roam'&&stop&&!stop.failed&&!bot.goal.resting&&
     Math.hypot(bot.x-stop.x,bot.z-stop.z)<1.9){
    stops.add(stop);
    walkers.add(bot.id);
   }
  });
 }
 const data={
  seed:68,seats:stats.length+1,seconds:Number(match.time.toFixed(2)),updates,
  moved:stats.filter(row=>row.distance>2).length,
  changedIntent:stats.filter(row=>row.intents.size>1).length,
  changedGait:stats.filter(row=>row.effort.size>1).length,
  spentStamina:stats.filter(row=>row.min<99).length,
  stopsReached:stops.size,entrantsAtStops:walkers.size,
  decisions:[...decisions].sort(),checkedEdges:match.routes.attempts,detours:match.routes.completed
 };
 t.diagnostic(JSON.stringify(data));
 assert.ok(data.moved>=24&&data.changedIntent>=12&&data.changedGait>=12&&data.spentStamina>3);
 assert.ok(data.entrantsAtStops>=3,'multiple independent runners must finish a walk before their stop expires');
 assert.ok(data.checkedEdges<=updates*4);
 assert.ok(decisions.has('buddy')&&decisions.has('roam'));
});

test('a local hit in StreetSimulation triggers a visible counter after a reaction beat',()=>{
 const state=createState([{id:'local',name:'Turi'}],FREE_ROAM.id,'royale-local-3d');
 const sim=new StreetSimulation(state,undefined,{civicWalk:false});
 const match=new RoyaleMatch3D(sim,sim.player,{seatCount:2,zoneSeed:68,openingSeconds:0});
 const [entrant]=match.bots,p=sim.player;
 const energy=p.health+(p.armor??0);
 const chest={x:p.x,y:sim.body.y+1.1,z:p.z};
 const cars=sim.cars();
 let spot;
 for(let i=0;i<16;i++){
  const a=i*Math.PI/8,x=p.x+Math.cos(a)*4,z=p.z+Math.sin(a)*4;
  const y=sim.world.surface(x,z,sim.body.y+.28);
  if(Math.abs(y-sim.body.y)<.3&&sim.world.clearance({x,y,z},1.78,.34)&&
     sim.world.clear(chest,{x,y:y+1.1,z},cars)){spot={x,y,z};break;}
 }
 assert.ok(spot,'the local spawn must have an open lane');
 Object.assign(entrant,spot,{weapon:'polyPistol01Attack',heading:Math.atan2(p.x-spot.x,p.z-spot.z)});
 sim.body.grounded=true;
 const advance=frames=>{
  for(let i=0;i<frames;i++){state.elapsed+=1/60;match.step(1/60);}
 };
 advance(10);
 sim.damage(entrant,9,p);
 assert.equal(entrant.royaleHitBy,p.id);
 advance(10);
 assert.equal(entrant.alertId,p.id);
 assert.equal(entrant.firedAt,undefined);
 advance(90);
 assert.ok(entrant.firedAt>0&&entrant.firedAt<=state.elapsed);
 assert.equal(p.health+(p.armor??0),energy-9);
});
