import assert from 'node:assert/strict';
import test from 'node:test';
import {StreetWorld as classic} from '../webapp/src/games/tiranastreets/street-career/spatialCore.mjs';
import {StreetWorld as november} from '../webapp/src/games/tiranastreets-november/street-career/spatialCore.mjs';
import {petroMarketRow,petroMarketSteps} from '../webapp/src/games/tirana-tabakeve/petroMarketRow.mjs';
import {NEIGHBOURHOOD} from '../webapp/src/games/tirana-neighbourhood/data.mjs';
import {groundHeight} from '../webapp/src/games/tirana-east/terrainCore.mjs';

const bays=petroMarketRow(NEIGHBOURHOOD);
const bay=bays.find(b=>b.name==='AKUAREL');
const offset=petroMarketSteps(bay)[0].x,c=Math.cos(bay.yaw),s=Math.sin(bay.yaw);
const point=(u,v)=>({x:bay.x+c*u+s*v,z:bay.z-s*u+c*v});
test('the player can actually climb and descend the exterior raised run in both Streets worlds',()=>{
 for(const World of [classic,november]){
  const world=new World();
  const from=point(offset,1.20), p={...from,y:world.surface(from.x,from.z,.1)};
  const y=p.y;
  for(let i=1;i<=32;i++){
   const target=point(offset,1.20-i*.024);
   world.move(p,target.x-p.x,target.z-p.z,1.7,.28);
  }
  const top=point(offset,1.20-32*.024);
  assert.ok(Math.hypot(top.x-p.x,top.z-p.z)<.04);
  assert.ok(p.y-y>.54&&p.y<=.72);
  for(let i=31;i>=0;i--){
   const target=point(offset,1.20-i*.024);
   world.move(p,target.x-p.x,target.z-p.z,1.7,.28);
   // Ordinary gravity/landing runs after each movement in StreetSimulation.
   if(world.surface(p.x,p.z,p.y+.02)<p.y)p.y=world.surface(p.x,p.z,p.y+.02);
  }
  assert.ok(Math.hypot(from.x-p.x,from.z-p.z)<.04);
  assert.ok(Math.abs(p.y-y)<.03);
  const outside=point(offset+1.3,.54);
  assert.equal(world.surface(outside.x,outside.z,.72),groundHeight(outside.x,outside.z)+.08);
  for(const name of ['BYREKTORE','SWISS ECO CLEANING']){
   const b=bays.find(x=>x.name===name);
   assert.ok(world.surface(b.x,b.z,.1)>=groundHeight(b.x,b.z)+.08);
  }
 }
});
