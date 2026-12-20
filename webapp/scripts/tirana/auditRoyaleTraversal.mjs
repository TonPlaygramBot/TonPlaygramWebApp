// Offline map QA. Use the same flight footprints and collision grid as a local
// match. Sample the midpoint of each span, not an assumed house entrance.
import assert from 'node:assert/strict';
import {createState, FREE_ROAM} from '../../src/games/tiranastreets-november/shared/engine.mjs';
import {StreetSimulation} from '../../src/games/tiranastreets-november/street-career/StreetSimulation.mjs';
import {StreetWorld} from '../../src/games/tiranastreets-november/street-career/spatialCore.mjs';
import {planVault} from '../../src/games/tiranastreets-november/street-career/wallTraversal.mjs';
import {RoyaleMatch3D} from '../../src/games/tiranastreets-november/battle-royale/royaleMatch3D.mjs';

const world = new StreetWorld(undefined, true, 'royale-local-3d');
const total = prefix => world.solids.filter(b => String(b.id).startsWith(prefix)).length;
const walls = world.solids.filter(b => String(b.id).startsWith('yard-wall:'));
const report = {
  trees:total('trunk:'), signals:total('signal:'), spans:walls.length,
  accessible:0, bothDirections:0, climbs:0, stairs:world.royaleRoofStairs.length, drops:[]
};
for (const wall of walls) {
  // The first two corners of a panel are its near end, across its depth.
  const [a,b,c] = wall.p;
  const cx = (a[0]+c[0])/2, cz = (a[1]+c[1])/2;
  const yaw = Math.atan2(b[0]-a[0], b[1]-a[1]);
  let count = 0, high = false;
  for (const t of [yaw,yaw+Math.PI]) {
    const nx=Math.sin(t), nz=Math.cos(t);
    const x=cx+.83*nx, z=cz+.83*nz, y=world.surface(x,z,-1e6);
    if (!world.clearance({x,y,z},1.78)) continue;
    const hit=world.cast({x,y:y+.36,z},{x:-nx,y:0,z:-nz},1.15);
    if (hit.objectId!==wall.id) continue;
    const plan=planVault(world,{x,y,z},t,1.78);
    if (plan) {
      count++;
      high ||= plan.climb;
    }
  }
  if (count) report.accessible++;
  if (count===2) report.bothDirections++;
  if (high) report.climbs++;
}
for (const {buildingId,start} of world.residentialRoofStairs) {
  const state=createState([{id:'local',name:'Turi'}],FREE_ROAM.id,'royale-local-3d');
  const sim=new StreetSimulation(state,world,{civicWalk:false});
  Object.assign(sim.player,{x:start.x,z:start.z});
  sim.body.y=start.y;
  const game=new RoyaleMatch3D(sim,sim.player,{mode:'duo',seatCount:30,zoneSeed:68});
  const seats=game.snapshot().remaining;
  const clear=game.bots.filter(bot=>world.clearance(bot,1.78)).length;
  report.drops.push({buildingId,seats,clear});
  assert.equal(seats,30,buildingId);
  assert.equal(clear,29,buildingId);
}
assert.ok(report.bothDirections>0 && report.climbs>0);
assert.equal(report.drops.length,5);
console.log(JSON.stringify(report,null,2));
