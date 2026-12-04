import assert from 'node:assert/strict';
import {test} from 'node:test';
import {crowdNeighbors,crowdSteering} from './crowdBehavior.mjs';

const walker=(x,z,speed=1.4,heading=-Math.PI/2,id='other')=>({x,z,speed,heading,id,health:100});
const actor=walker(0,0,1.4,-Math.PI/2,'actor'),goal={x:10,z:0},speed=1.4;
const steering=(...others)=>crowdSteering(actor,goal,speed,crowdNeighbors(actor,others));

test('matching pace and moving away do not trigger a lateral dodge',()=>{
  for(const neighbor of [walker(1.2,0),walker(1.2,0,1.8)]){
    assert.deepEqual(steering(neighbor),{goal,speed});
  }
});
test('a slower or opposing walker triggers a bounded local right-side pass',()=>{
  for(const other of [walker(1.1,0,.5),walker(2,0,1.4,Math.PI/2)]){
    const result=steering(other);
    assert.deepEqual(result,{goal:{x:1.8,z:.75},speed:1.05});
  }
});
test('crossing walker is only avoided if extrapolated paths meet',()=>{
  assert.equal(steering(walker(1,.85,1,0)).goal.z,.75);
  assert.deepEqual(steering(walker(1,.85,1,Math.PI)),{goal,speed});
});
test('stationary and invalid-motion nearby actors are obstacles, but walkers behind are not',()=>{
  assert.equal(steering(walker(1.2,0,0)).goal.z,.75);
  assert.equal(steering(walker(1.2,0,1.4,Infinity)).goal.z,.75);
  assert.deepEqual(steering(walker(-.65,0,2.5)),{goal,speed});
});
test('dense parallel streams still cap walking speed with no side-stepping',()=>{
  const neighbors=Array.from({length:6},(_,i)=>walker(1.18+i*.1,.4,1.4,-Math.PI/2,'other'+i));
  assert.deepEqual(steering(...neighbors),{goal,speed:1.1});
});
