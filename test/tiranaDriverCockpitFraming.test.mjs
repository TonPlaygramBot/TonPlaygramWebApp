import test from 'node:test';
import assert from 'node:assert/strict';
import {driverCockpitFraming,driverSocket,driverEye,driverWheel,driverFov} from '../webapp/src/games/tiranastreets-november/shared/driverView.mjs';
import {VEHICLE_COLLECTION} from '../webapp/src/games/tiranastreets-november/shared/vehicleCollection.mjs';

const aspects=[320/568,390/844,430/932,766/1064,1064/766,844/390,1920/1080];
test('original driver seats stay fixed and cockpit neutral frame includes the projected steering hub',()=>{
 for(const {id} of VEHICLE_COLLECTION) for(const aspect of aspects){
  const car={x:0,z:0,heading:0,collectionVehicle:id},seat=driverSocket(car),wheel=driverWheel(car);
  const before=driverEye(car,()=>0),pose=driverCockpitFraming(car,aspect);
  assert.deepEqual(driverEye(car,()=>0),before);
  assert.ok(pose.fov>=72&&pose.fov<=92);
  const wheelY=.5-.5*Math.tan(Math.atan2(wheel.y-seat.y,seat.z-wheel.z)-pose.pitch)/Math.tan(pose.fov*Math.PI/360);
  assert.ok(wheelY>.5&&wheelY<.94,id+': '+wheelY);
  const horizon=.5+.5*Math.tan(pose.pitch)/Math.tan(pose.fov*Math.PI/360);
  assert.ok(horizon>.24&&horizon<.55,id+': '+horizon);
 }
});
test('manual look works as an offset and open vehicles keep existing lens',()=>{
 const c={collectionVehicle:'benz'};
 const pose=driverCockpitFraming(c,390/844);
 assert.ok(driverCockpitFraming(c,390/844,.1).pitch>pose.pitch);
 assert.ok(driverCockpitFraming(c,390/844,-.1).pitch<pose.pitch);
 for(const aspect of aspects)assert.deepEqual(driverCockpitFraming({model:'motorbike'},aspect,.1),{fov:driverFov(aspect),pitch:.1});
 assert.ok(Number.isFinite(driverCockpitFraming(c,0,NaN).pitch));
});

test('Mercedes original instruments and driver-door trim are admitted without opaque exterior or windscreen',async()=>{
 const {cabinSurface}=await import('../webapp/src/games/tiranastreets-november/shared/vehicleCabins.mjs');
 const car={collectionVehicle:'benz'};
 for(const m of ['Meshesmiutudigits0021Mtl','Meshesmiutudigits0091Mtl','Meshesmiutudoorlfok0081Mtl'])assert.ok(cabinSurface(car,'',m));
 for(const m of ['Meshesmiutufrontglass1Mtl','Meshesmiutudoorlfok0091Mtl','Meshesmiutubonnetok0051Mtl'])assert.equal(cabinSurface(car,'',m),false);
});
