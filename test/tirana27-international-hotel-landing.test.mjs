import assert from 'node:assert/strict';
import {test} from 'node:test';
import {WORLD,collisionSolids,insidePolygon,createState,FREE_ROAM} from '../webapp/src/games/tiranastreets-november/shared/engine.mjs';
import {StreetWorld} from '../webapp/src/games/tiranastreets-november/street-career/spatialCore.mjs';
import {StreetSimulation} from '../webapp/src/games/tiranastreets-november/street-career/StreetSimulation.mjs';
import {ROYALE_ORBIT,createRoyaleInsertion,selectRoyaleDropTarget,advanceRoyaleInsertion,releaseRoyaleInsertion} from '../webapp/src/games/tiranastreets-november/battle-royale/royaleInsertion.mjs';
import {
  INTERNATIONAL_HOTEL_WAY,INTERNATIONAL_HOTEL_TOWER_SOLID,INTERNATIONAL_HOTEL_LANDING,INTERNATIONAL_HOTEL_PODIUM,
  internationalHotelTower,fitInternationalHotelSolids
} from '../webapp/src/games/tirana-city-source/internationalHotelVolumes.mjs';

const hotel = WORLD.buildings.find(b => String(b.id) === INTERNATIONAL_HOTEL_WAY);
const plan = internationalHotelTower(hotel.p);
const podium = {x:plan.south.x-plan.south.nx*5,z:plan.south.z-plan.south.nz*5};
const tower = plan.centre;
const nearly = (got,expected) => assert.ok(Math.abs(got-expected)<1e-6,`${got} vs ${expected}`);

test('only the hotel gets split; real mapped outline and all other solid entries stay intact',()=>{
  const oldHotel = collisionSolids.find(b=>String(b.id)===INTERNATIONAL_HOTEL_WAY);
  const oldIndex = collisionSolids.indexOf(oldHotel);
  const revised = fitInternationalHotelSolids(collisionSolids,()=>0);
  assert.equal(revised.length,collisionSolids.length+1);
  assert.equal(oldHotel.h,21);
  assert.equal(revised[oldIndex].p,oldHotel.p);
  const towerSolid = revised[oldIndex+1];
  assert.equal(towerSolid.id,INTERNATIONAL_HOTEL_TOWER_SOLID);
  for(const [x,z] of towerSolid.p)assert.ok(insidePolygon(x,z,oldHotel.p));
  assert.ok(insidePolygon(podium.x,podium.z,oldHotel.p));
  assert.ok(!insidePolygon(podium.x,podium.z,towerSolid.p));
  for (let i=0;i<collisionSolids.length;i++) {
    if (i!==oldIndex) assert.equal(revised[i+(i>oldIndex?1:0)],collisionSolids[i]);
  }
});

test('the standard city has both support surfaces and no invisible old 21 m roof',()=>{
  const world = new StreetWorld(undefined,false,'royale-local-3d');
  nearly(world.surface(tower.x,tower.z),INTERNATIONAL_HOTEL_LANDING);
  nearly(world.surface(podium.x,podium.z),INTERNATIONAL_HOTEL_PODIUM);
  nearly(world.surface(tower.x,tower.z,21.99),INTERNATIONAL_HOTEL_PODIUM);
  assert.equal(world.clearance({...tower,y:22},1.8,.34),false);
  assert.equal(world.clearance({...podium,y:15},1.8,.34),true);
  assert.equal(world.clearance({...tower,y:INTERNATIONAL_HOTEL_LANDING+.05},1.8,.34),true);
  for (const p of [tower,podium]) assert.equal(world.clearance({...p,y:1},1.8,.34),false);
  const old = new StreetWorld(collisionSolids,false,'royale-local-3d');
  nearly(old.surface(tower.x,tower.z),21);
  nearly(old.surface(podium.x,podium.z),21);
});

for(const [name,point,expected] of [
  ['tower',tower,INTERNATIONAL_HOTEL_LANDING],
  ['veranda',podium,INTERNATIONAL_HOTEL_PODIUM]
])test(`real insertion and glide touch down on the hotel ${name}`,()=>{
  const sim = new StreetSimulation(createState([{id:'local',name:'Test'}],FREE_ROAM.id,'royale-local-3d'),undefined,{civicWalk:false});
  const flight = createRoyaleInsertion(sim.world);
  assert.ok(flight);
  assert.equal(selectRoyaleDropTarget(flight,.5+(point.x-ROYALE_ORBIT.x)/(2*ROYALE_ORBIT.rx),
    .5+(point.z-ROYALE_ORBIT.z)/(2*ROYALE_ORBIT.rz)),true);
  nearly(flight.target.y,expected);
  for(let i=0;i<52*60;i++)if(advanceRoyaleInsertion(flight,1/60).autoJump)break;
  assert.equal(releaseRoyaleInsertion(flight,sim),true);
  let ticks=0;while(!sim.body.grounded && ticks++<3600)sim.step(1/60);
  assert.ok(sim.body.grounded&&!sim.access.parachute.open);
  assert.ok(Math.abs(sim.body.y-expected)<.2,`landed at ${sim.body.y}, expected ${expected}`);
  console.log(`${name}: touchdown ${sim.body.y.toFixed(2)} m, ${ticks} fixed ticks`);
});
