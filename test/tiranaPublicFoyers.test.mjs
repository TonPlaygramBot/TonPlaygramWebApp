import assert from 'node:assert/strict';
import test from 'node:test';
import { PLAYABLE_FOYERS } from '../webapp/src/games/tirana-neighbourhood/playableFoyers.mjs';
import { DEDICATED_ACCESS_BUILDING_IDS } from '../webapp/src/games/tiranastreets/shared/rooftopSiteConfig.mjs';
import { buildingAccessSites, stairTreads } from '../webapp/src/games/tiranastreets-november/shared/buildingAccess.mjs';
import { BuildingAccessSimulation } from '../webapp/src/games/tiranastreets-november/street-career/BuildingAccessSimulation.mjs';
import { StreetWorld } from '../webapp/src/games/tiranastreets-november/street-career/spatialCore.mjs';

const sites=buildingAccessSites().filter(site=>site.kind==='public-foyer');
const world=new StreetWorld(undefined,true,'royale-local-3d');
const height=1.7;

test('twelve game-original lobby doors load, retain existing map shells and have clear standing space',()=>{
 assert.equal(PLAYABLE_FOYERS.size,12);
 assert.equal(sites.length,12);
 for(const site of sites){
  assert.ok(DEDICATED_ACCESS_BUILDING_IDS.has(site.buildingId),site.id);
  assert.ok(world.clearance(site.entrance,height),site.id);
  assert.ok(world.clearance(site.lobbyPoint,height),site.id);
  assert.equal(site.economyId,undefined);
 }
});

test('each public foyer can actually be entered and exited via the free door interaction',()=>{
 for(const site of sites){
  const sim={player:{x:site.entrance.x,z:site.entrance.z},body:{y:site.entrance.y,grounded:true,interaction:'free'},
   state:{pickups:[],elapsed:0},world,event:()=>{}};
  const access=new BuildingAccessSimulation(sim,[site]);
  const enter=access.candidates().find(c=>c.kind==='access-enter');
  assert.ok(enter,site.id);
  assert.equal(access.execute(enter),true,site.id);
  access.step(1);
  assert.ok(Math.hypot(sim.player.x-site.lobbyPoint.x,sim.player.z-site.lobbyPoint.z)<.01,site.id);
  assert.ok(access.candidates().every(c=>c.kind!=='access-equipment'&&c.kind!=='access-up'),site.id);
  const leave=access.candidates().find(c=>c.kind==='access-leave');
  assert.ok(leave,site.id);
  assert.equal(access.execute(leave),true,site.id);
  access.step(1);
  assert.ok(Math.hypot(sim.player.x-site.entrance.x,sim.player.z-site.entrance.z)<.01,site.id);
 }
});

test('standing player capsules can walk every tread, landing and upper terrace on both original switchback buildings',()=>{
 const stairs=sites.filter(site=>site.travel==='stairs');
 assert.equal(stairs.length,2);
 for(const site of stairs){
  const treads=stairTreads(site),position={...site.lobbyPoint},top=treads.at(-3);
  const route=[...treads.slice(0,-3),treads.at(-2),treads.at(-1),
   {x:site.center.x+site.half-.5,z:top.z},top,site.roof];
  for(const target of route){
   world.move(position,target.x-position.x,target.z-position.z,height,.28);
   assert.ok(Math.hypot(position.x-target.x,position.z-target.z)<.25,target.id||site.id);
   if(target.y!==undefined)assert.ok(Math.abs(position.y-target.y)<.32,target.id||site.id);
  }
  assert.ok(Math.abs(position.y-site.roofY)<.03,site.id);
  assert.ok(world.clearance(position,height),site.id);
 }
});

test('three straight routes are walkable, have guarded narrow roof openings and retain their surrounding roofs',()=>{
 const straight=sites.filter(site=>site.travel.startsWith('straight-'));
 assert.equal(sites.filter(site=>site.stairs).length,5);
 assert.equal(straight.length,3);
 assert.equal(new Set(straight.map(site=>site.travel)).size,2,'covers both stair directions');
 for(const site of straight){
  const steps=stairTreads(site),first=steps[0],position={...site.lobbyPoint};
  const north=site.travel==='straight-north',sign=north?-1:1;
  const approach={x:position.x,z:first.z-sign*.4};
  for(const point of [approach,...steps,site.roof]){
   world.move(position,point.x-position.x,point.z-position.z,height,.28);
   assert.ok(Math.hypot(position.x-point.x,position.z-point.z)<.25,point.id||site.id);
   if(point.y!==undefined)assert.ok(Math.abs(position.y-point.y)<.32,point.id||site.id);
  }
  assert.ok(Math.abs(position.y-site.roofY)<.03,site.id);
  assert.ok(world.clearance(position,height),site.id);
  const [[left,z0],[right],,[,z1]]=site.room;
  assert.ok(right-left<3,'only the small stairwell is opened');
  for(const x of [left,right])
   assert.equal(world.clearance({x,y:site.roofY,z:site.center.z},height),false,'physical side guardrail');
  assert.equal(world.clearance({x:first.x,y:site.roofY,z:north?z1:z0},height),false,'physical rear guardrail');
  assert.ok(world.clearance({x:right+.45,y:site.roofY,z:site.center.z},height),'adjacent roof is usable');
  assert.ok(Math.abs(world.surface(right+.45,site.center.z,site.roofY+.02)-site.roofY)<.03,'adjacent roof remains solid');
 }
});
