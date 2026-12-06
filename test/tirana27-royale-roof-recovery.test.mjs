import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createState,FREE_ROAM,WORLD} from '../webapp/src/games/tiranastreets-november/shared/engine.mjs';
import {StreetSimulation} from '../webapp/src/games/tiranastreets-november/street-career/StreetSimulation.mjs';
import {createRoyaleInsertion,advanceRoyaleInsertion,releaseRoyaleInsertion,selectRoyaleDropTarget,ROYALE_ORBIT} from '../webapp/src/games/tiranastreets-november/battle-royale/royaleInsertion.mjs';
import {RoyaleMatch3D} from '../webapp/src/games/tiranastreets-november/battle-royale/royaleMatch3D.mjs';
import {RoyaleSupplySequence} from '../webapp/src/games/tiranastreets-november/battle-royale/royaleSupply.mjs';
import {groundHeight} from '../webapp/src/games/tirana-east/terrainCore.mjs';
const simFor=()=>new StreetSimulation(createState([{id:'local',name:'Turi'}],FREE_ROAM.id,'royale-local-3d'),undefined,{civicWalk:false});
test('real insertion, match and roof recovery work together',()=>{
 const template=simFor();
 const candidates=template.world.royaleRoofStairs.filter(r=>Math.hypot((r.roof.x-ROYALE_ORBIT.x)/ROYALE_ORBIT.rx,(r.roof.z-ROYALE_ORBIT.z)/ROYALE_ORBIT.rz)<=.93);
 let claims=0;
 for(const {roof} of candidates){
   const sim=simFor(),flight=createRoyaleInsertion(sim.world);
   if(!selectRoyaleDropTarget(flight,.5+(roof.x-ROYALE_ORBIT.x)/(2*ROYALE_ORBIT.rx),.5+(roof.z-ROYALE_ORBIT.z)/(2*ROYALE_ORBIT.rz))||!flight.target.roof)continue;
   for(let i=0;i<52*60;i++)if(advanceRoyaleInsertion(flight,1/60).autoJump)break;
   assert.ok(releaseRoyaleInsertion(flight,sim));
   let ticks=0;
   while(!sim.body.grounded&&ticks++<3600)sim.step(1/60);
   assert.ok(sim.body.grounded&&!sim.access.parachute.open);
   assert.ok(Math.abs(sim.body.y-roof.y)<.65);
   const match=new RoyaleMatch3D(sim,{x:sim.player.x,z:sim.player.z}, {zoneSeed:27});
   const supply=new RoyaleSupplySequence();
   sim.player.health=73;
   supply.step(0,match.zone(),WORLD.roads,sim.world,groundHeight,sim.player);
   const crate=supply.view(0,sim.player,sim.body);
   if(crate?.kind!=='roof')continue;
   const current={x:sim.player.x,y:sim.body.y,z:sim.player.z};
   sim.world.move(current,crate.x-current.x,crate.z-current.z,1.8,.28);
   assert.ok(Math.hypot(crate.x-current.x,crate.z-current.z)<2.35);
   Object.assign(sim.player,{x:current.x,z:current.z});sim.body.y=current.y;
   assert.ok(supply.claim(sim.player,sim.body));
   assert.equal(sim.player.health,97);assert.ok(!supply.claim(sim.player,sim.body));claims++;
 }
 assert.ok(claims>=3,`Only ${claims} integrated roof recoveries`);
});
