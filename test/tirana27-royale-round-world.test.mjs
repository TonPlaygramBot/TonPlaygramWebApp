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
  const drops=sim.state.cars.slice(0,4).map(car=>createRoyaleInsertion(car,sim.world));
  assert.equal(drops.length,4); assert.ok(drops.every(Boolean));
  const flight=drops[0];
  for(let i=0;i<600;i++)advanceRoyaleInsertion(flight,1/60);
  assert.ok(releaseRoyaleInsertion(flight,sim));
  let ticks=0;
  while(!sim.body.grounded && ticks++<900)sim.step(1/60);
  assert.ok(sim.body.grounded && !sim.access.parachute.open,`insertion failed after ${ticks} ticks`);
  const match=new RoyaleMatch3D(sim,flight.target,{avatars:ROYALE_HUMANS.map(h=>h.id)});
  assert.equal(match.snapshot().remaining,30);
  assert.equal(sim.state.npcs.length,29);
  sim.player.health=0;
  match.step(1/60);
  assert.ok(match.snapshot().playerEliminated);
  const restarted=fresh();
  assert.equal(restarted.state.npcs.length,0);
  assert.ok(restarted.player.health>0);
  assert.notEqual(restarted.state,sim.state);
});
