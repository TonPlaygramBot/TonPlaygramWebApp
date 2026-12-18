import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createState, FREE_ROAM} from '../shared/engine.mjs';
import {StreetSimulation} from './StreetSimulation.mjs';
import {StreetWorld} from './spatialCore.mjs';

function endedShift(failed) {
  const state=createState([{id:'local',name:'Turi'}], 'first-shift', 'solo');
  Object.assign(state, {npcs:[], cars:[], units:[], traffic:[]});
  const sim=new StreetSimulation(state,new StreetWorld([],false));
  Object.assign(sim.player,{failed,finished:!failed,cash:750});
  state.phase='finished';
  return sim;
}

test('returning from an unsuccessful job enters free roam without claiming completion',()=>{
  const sim=endedShift(true);
  assert.equal(sim.beginMission(FREE_ROAM.id,'normal'),true);
  assert.equal(sim.body.notice,'Free roam. Explore Tirana or choose another job.');
  assert.equal(sim.mission.id,FREE_ROAM.id);
  assert.equal(sim.player.cash,750);
  assert.equal(sim.player.failed,false);
});

test('a resolved result retains the completion notice without modifying cash',()=>{
  const sim=endedShift(false);
  assert.equal(sim.beginMission(FREE_ROAM.id,'normal',true),true);
  assert.equal(sim.body.notice,'Job complete. The city is yours.');
  assert.equal(sim.player.cash,750);
});

test('an uncredited result is not presented as complete just because the player finished',()=>{
  const sim=endedShift(false);
  assert.equal(sim.beginMission(FREE_ROAM.id,'normal'),true);
  assert.equal(sim.body.notice,'Free roam. Explore Tirana or choose another job.');
  assert.equal(sim.player.cash,750);
});
