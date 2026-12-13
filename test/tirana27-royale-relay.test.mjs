import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createState,FREE_ROAM} from '../webapp/src/games/tiranastreets-november/shared/engine.mjs';
import {StreetSimulation} from '../webapp/src/games/tiranastreets-november/street-career/StreetSimulation.mjs';
import {RoyaleMatch3D} from '../webapp/src/games/tiranastreets-november/battle-royale/royaleMatch3D.mjs';

test('the full Tirana roster offers a walkable recovery relay in a live collision world',()=>{
 const state=createState([{id:'local',name:'Turi'}],FREE_ROAM.id,'royale-local-3d');
 const sim=new StreetSimulation(state,undefined,{civicWalk:false});
 sim.body.grounded=true;
 const {x,z}=sim.player;
 const match=new RoyaleMatch3D(sim,{x,z},{zoneSeed:27,mode:'duo'});
 assert.equal(match.snapshot().remaining,30);
 // Start at the first relay's window. AI and collisions still run normally.
 match.time=6;
 sim.player.health=77;
 const until=limit=>{
  while(match.time<limit&&!match.result&&!match.relays.view){
   match.step(.1);
  }
 };
 until(17);
 const marker=match.snapshot().relay;
 assert.ok(marker,'no valid relay location found');
 const pos={x,y:sim.body.y,z};
 for(let i=0;i<50&&Math.hypot(marker.x-pos.x,marker.z-pos.z)>.2;i++){
  const angle=Math.atan2(marker.z-pos.z,marker.x-pos.x);
  sim.world.move(pos,.4*Math.cos(angle),.4*Math.sin(angle),1.78,.28);
  Object.assign(sim.player,{x:pos.x,z:pos.z});sim.body.y=pos.y;
  match.step(.1);
 }
 assert.ok(Math.hypot(marker.x-pos.x,marker.z-pos.z)<.3);
 for(let i=0;i<18;i++)match.step(.1);
 assert.equal(match.snapshot().relayCount,1);
 assert.equal(match.snapshot().relay?.health,15);
});
