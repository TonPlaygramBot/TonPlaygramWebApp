import assert from 'node:assert/strict';
import { test } from 'node:test';
import { begin, step } from '../webapp/src/games/tiranastreets-november/revolucion/campaign.mjs';
import { walkOut } from '../webapp/src/games/tiranastreets-november/revolucion/cityTour.mjs';
import { toLocal } from '../webapp/src/games/tiranastreets-november/revolucion/cityWalk.mjs';
import { preset } from '../webapp/src/games/tiranastreets-november/revolucion/session.mjs';
import {
  relayHoldSeconds, relayMedal, relaySeconds, relayStartDistrict, relayStops, relayView, startRelay, stepRelay
} from '../webapp/src/games/tiranastreets-november/revolucion/cityRelay.mjs';

const hold = {held:true,moving:false};
function game() {
  const march = begin(0,false,{...preset('free'),district:relayStartDistrict});
  assert.ok(walkOut(march, relayStops[0].district));
  return {march, run:startRelay()};
}
function atStop(march, index) {
  const {x,z} = toLocal(march.tour.district,relayStops[index].world);
  Object.assign(march.player,{x,z,vx:0,vz:0});
}

test('all three ordered city transponders use the existing open-city traversal and walking input', () => {
  const {march,run} = game();
  const dt = 1/60;
  let collected = 0;
  for (let i=0; i<Math.ceil(relaySeconds/dt); i++) {
    const next = relayView(run,march);
    if (!next) break;
    march.session.camera.yaw = -next.yaw;
    const moving = next.distance > .90;
    step(march,{x:0,y:moving ? 1 : 0,sprint:moving,action:false},dt);
    if (stepRelay(run,march,{held:!moving,moving},dt)) collected++;
  }
  assert.equal(collected,3);
  assert.equal(run.status,'complete');
  assert.equal(run.index,3);
  assert.ok(run.time >= 23, 'walking and sprinting must finish within silver pace on the shortest route');
  assert.equal(march.outcome,'');
  assert.equal(march.tour.walking,true);
  assert.deepEqual(march.tour.completed,[]);
  assert.equal(stepRelay(run,march,hold,1),false);
  assert.equal(run.index,3);
});

test('short interrupted holds never accumulate, and checkpoints cannot be skipped', () => {
  const {march,run} = game();
  atStop(march,2);
  assert.equal(stepRelay(run,march,hold,relayHoldSeconds),false);
  assert.equal(run.index,0);
  atStop(march,0);
  stepRelay(run,march,hold,.7);
  assert.ok(run.progress>0);
  stepRelay(run,march,{held:false,moving:false},.1);
  stepRelay(run,march,hold,.7);
  assert.equal(run.index,0);
  stepRelay(run,march,{held:true,moving:true},.2);
  assert.equal(run.progress,0);
  assert.equal(stepRelay(run,march,hold,relayHoldSeconds),true);
  assert.equal(run.index,1);
});

test('spectator, momentum, kart and interrupted encounter cannot bank a synchronization', () => {
  const {march,run} = game();
  atStop(march,0);
  march.player.vx = 1;
  assert.equal(stepRelay(run,march,hold,relayHoldSeconds),false);
  march.player.vx = 0;
  march.session.camera.kind = 'spectator';
  assert.equal(stepRelay(run,march,hold,relayHoldSeconds),false);
  march.session.camera.kind = 'follow';
  march.tour.ride.active = 0;
  assert.equal(stepRelay(run,march,hold,relayHoldSeconds),false);
  march.tour.ride.active = -1;
  march.contact.risk = 1;
  assert.equal(stepRelay(run,march,hold,relayHoldSeconds),false);
  march.contact.risk = 0;
  march.outcome = 'arrested';
  assert.equal(stepRelay(run,march,hold,relayHoldSeconds),false);
  assert.equal(run.status,'interrupted');
  assert.equal(run.index,0);
});

test('time-out is final, spent simulation time is reset on replay, medals use remaining time', () => {
  const {march,run} = game();
  atStop(march,0);
  run.time = .2;
  assert.equal(stepRelay(run,march,hold,.3),false);
  assert.equal(run.status,'timeout');
  assert.equal(run.time,0);
  assert.equal(stepRelay(run,march,hold,relayHoldSeconds),false);
  assert.equal(startRelay().time,relaySeconds);
  assert.equal(relayMedal(41),'Ar');
  assert.equal(relayMedal(23),'Argjend');
  assert.equal(relayMedal(22),'Bronz');
});
