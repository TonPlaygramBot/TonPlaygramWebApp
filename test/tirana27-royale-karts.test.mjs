import assert from 'node:assert/strict';
import {test} from 'node:test';
import {createState,FREE_ROAM,collideVehicle} from '../webapp/src/games/tiranastreets-november/shared/engine.mjs';
import {StreetSimulation} from '../webapp/src/games/tiranastreets-november/street-career/StreetSimulation.mjs';
import {vehicleAnchors,carPoint} from '../webapp/src/games/tiranastreets-november/street-career/vehicleCore.mjs';
import {vehicleSeparation,vehicleSize} from '../webapp/src/games/tiranastreets-november/shared/trafficSimulation.mjs';
import {vehicleAssetUrl} from '../webapp/src/games/kartroyale/vehicleAssetConfig.mjs';
import {KART_LENGTH,kartBodyWidth} from '../webapp/src/games/kartroyale/racingDimensions.mjs';
import {ROYALE_KART_LIMIT} from '../webapp/src/games/tiranastreets-november/battle-royale/royaleCityKarts.mjs';
const local=()=>createState([{id:'local',name:'You'}],FREE_ROAM.id,'royale-local-3d');

test('Royale karts are parked with real Racing asset IDs and fit the city collision world',()=>{
 const s=local(),karts=s.cars.filter(c=>c.racingAsset);
 assert.equal(karts.length,ROYALE_KART_LIMIT);
 assert.equal(new Set(karts.map(c=>c.racingAsset)).size,3);
 for(const car of karts){
  assert.match(vehicleAssetUrl(car.racingAsset),/^\/assets\/kart-royale\/karts\/(apex|oobi|ooli)\.glb\?/);
  assert.deepEqual(vehicleSize(car),{length:KART_LENGTH,width:kartBodyWidth(car.racingAsset)});
  assert.equal(collideVehicle({...car}).length,0);
  assert.ok(s.cars.every(other=>other.id===car.id||!vehicleSeparation(car,other)));
  assert.equal(car.driver,null);assert.equal(car.npcDriver,false);assert.equal(car.speed,0);
 }
 const career=createState([{id:'local',name:'You'}],FREE_ROAM.id,'solo');
 assert.ok(career.cars.every(c=>!c.id.startsWith('royale-kart-')));
});

test('the real 3D street interaction can enter, drive, brake, exit and leave a parked kart',()=>{
 const s=local(),sim=new StreetSimulation(s,undefined,{civicWalk:false}),p=sim.player;
 const kart=s.cars.find(c=>c.id==='royale-kart-1');
 const door=vehicleAnchors(kart).doors[0],target=carPoint(kart,door);
 const start=carPoint(kart,{...door,x:door.x-.9});
 Object.assign(p,{x:start.x,z:start.z});
 const y=sim.world.surface(start.x,start.z,4),yaw=Math.atan2(start.x-target.x,start.z-target.z);
 Object.assign(sim.body,{y,yaw,pitch:0,grounded:true});
 sim.setIntent({yaw,pitch:0});
 assert.ok(sim.resolve().some(a=>a.id==='interact'&&a.targetId===kart.id&&a.enabled));
 assert.ok(sim.execute('interact',kart.id));
 for(let i=0;i<85;i++)sim.step(1/60);
 assert.equal(p.carId,kart.id);
 const old=[kart.x,kart.z];
 for(let i=0;i<72;i++){sim.setIntent({yaw:kart.heading,y:1,seq:i+2});sim.step(1/60);}
 assert.ok(Math.hypot(kart.x-old[0],kart.z-old[1])>.25);
 for(let i=0;i<84;i++){sim.setIntent({yaw:kart.heading,brake:true,seq:i+74});sim.step(1/60);}
 assert.ok(sim.execute('interact',kart.id));
 for(let i=0;i<55;i++)sim.step(1/60);
 assert.equal(p.carId,null);assert.equal(kart.driver,null);
 const parked=[kart.x,kart.z];
 for(let i=0;i<30;i++)sim.step(1/60);
 assert.deepEqual([kart.x,kart.z],parked);
});
