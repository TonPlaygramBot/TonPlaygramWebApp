import assert from 'node:assert/strict';
import {test} from 'node:test';
import {createState} from '../webapp/src/games/tiranastreets-november/shared/engine.mjs';
import {StreetSimulation} from '../webapp/src/games/tiranastreets-november/street-career/StreetSimulation.mjs';
const start=()=>new StreetSimulation(createState([{id:'local',name:'Test player'}],'first-shift','solo'));
test('first shift shows driving hints after a real accepted enter without needing foot tutorial events',()=>{
  const s=start(), id='car-local';
  assert.equal(s.objective().title,'Move with the left stick');
  s.player.heading=s.body.yaw+=Math.PI/2;
  s.intent.yaw=s.body.yaw;
  s.resume();
  const enter=s.candidates().find(a=>a.targetId===id&&a.enabled);
  assert.ok(enter);
  assert.equal(s.execute('interact',id),true);
  for(let i=0;i<72;i++)s.step(1/60);
  assert.equal(s.player.carId,id);
  assert.equal(s.objective().title,'Use the pedals and left stick');
  assert.equal(s.body.tutorial.includes('move'),false);
});
test('arrival uses brake/exit, and walking at the marker reveals the collection objective',()=>{
  const s=start(), stop=s.mission.stops[0];
  Object.assign(s.player,{x:stop.x,z:stop.z,carId:'car-local',speed:1});
  assert.equal(s.objective().title,'Brake at the stop');
  s.player.speed=0;
  assert.equal(s.objective().title,'Exit and approach the marker');
  s.player.carId=null;
  assert.match(s.objective().title,/^Collect at /);
  assert.equal(s.objective().training,false);
  assert.equal(s.player.index,0);
});
test('after first drive, route objectives no longer depend on optional tutorials',()=>{
  const s=start();
  s.player.carId='car-local';
  s.eventOnce('drive');
  assert.match(s.objective().title,/^Collect at /);
  s.player.carId=null;
  s.eventOnce('enter');
  assert.equal(s.objective().training,false);
});
