import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createState, FREE_ROAM } from '../webapp/src/games/tiranastreets-november/shared/engine.mjs';
import { StreetSimulation } from '../webapp/src/games/tiranastreets-november/street-career/StreetSimulation.mjs';
import { createRoyaleInsertion, advanceRoyaleInsertion, releaseRoyaleInsertion } from '../webapp/src/games/tiranastreets-november/battle-royale/royaleInsertion.mjs';
import { RoyaleMatch3D } from '../webapp/src/games/tiranastreets-november/battle-royale/royaleMatch3D.mjs';
import { ROYALE_HUMANS } from '../webapp/src/games/tiranastreets-november/battle-royale/royaleHumanRoster.mjs';

test('real city joins the air insertion, touchdown, full roster and fresh rematch',()=>{
  const fresh=()=>{
    const state=createState([{id:'local',name:'Turi'}],FREE_ROAM.id,'royale-local-3d');
    return new StreetSimulation(state,undefined,{civicWalk:false});
  };
  const sim=fresh();
  const flight=createRoyaleInsertion(sim.world);
  assert.ok(flight);
  for(let i=0;i<900;i++)advanceRoyaleInsertion(flight,1/60);
  assert.ok(releaseRoyaleInsertion(flight,sim));
  const airAt={x:sim.player.x,z:sim.player.z};
  assert.equal(releaseRoyaleInsertion(flight,sim),false);
  let ticks=0;
  while(!sim.body.grounded && ticks++<3600)sim.step(1/60);
  assert.ok(sim.body.grounded && !sim.access.parachute.open,`insertion failed after ${ticks} ticks`);
  assert.ok(Math.hypot(sim.player.x-airAt.x,sim.player.z-airAt.z)>5);
  const match=new RoyaleMatch3D(sim,{x:sim.player.x,z:sim.player.z},{avatars:ROYALE_HUMANS.map(h=>h.id)});
  assert.equal(match.snapshot().remaining,30);
  assert.equal(sim.state.npcs.length,29);
  sim.player.health=0;
  match.step(1/60);
  assert.ok(match.snapshot().playerEliminated);
  const restarted=fresh();
  assert.equal(restarted.state.npcs.length,0);
  assert.ok(restarted.player.health>0);
  assert.notEqual(restarted.state,sim.state);
  const secondFlight=createRoyaleInsertion(restarted.world);
  assert.ok(secondFlight);
  for(let i=0;i<2400;i++)advanceRoyaleInsertion(secondFlight,1/60);
  assert.ok(releaseRoyaleInsertion(secondFlight,restarted));
  assert.ok(Math.hypot(restarted.player.x-airAt.x,restarted.player.z-airAt.z)>100,
    'timing the jump must choose a different world location');
});
