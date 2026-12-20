import test from 'node:test';
import assert from 'node:assert/strict';
import {createCornerStreak} from './cornerStreak.mjs';
import {sampleCircuitDistance} from './circuitMetrics.mjs';
import {circuitNotes} from './raceNavigation.mjs';
import {makeTrack, STEP, createRacer, aiInput, stepRace} from './simulation.mjs';

const track=makeTrack('tirana-myslym-shyri');
const {turns}=circuitNotes(track);
function race(boost=0){
  const kart=createRacer(track,'you','You',0,false);
  Object.assign(kart,{lap:1,speed:12,boost});
  const streak=createCornerStreak(track);
  function tick(at,dt=STEP){
    const {x,z,index,yaw}=sampleCircuitDistance(track,at);
    Object.assign(kart,{x,z,index,yaw,velocityYaw:yaw,progress:at/track.length});
    streak.step(kart,dt);
  }
  function bend(i,alter=()=>{}){
    const {at}=turns[i];
    for(let j=-65;j<=53;j++){
      alter(kart,j);
      tick(at+j*.2);
    }
  }
  return {kart,tick,bend,streak};
}
test('real Myslym Shyri bends grant escalating clean-corner energy once each',()=>{
  const {kart,tick,streak}=race();
  assert.equal(turns.length,4);
  const grants=[];
  for(let i=0;i<track.length*5;i++){
    const previous=kart.boost;
    tick(i*.2);
    if(kart.boost!==previous)grants.push(kart.boost-previous);
  }
  assert.deepEqual(grants,[6,9,12,12]);
  assert.equal(kart.boostEvent,4);
  assert.deepEqual(streak.report(),{total:4,best:4});
  assert.equal(kart.turbo,0);
});
test('hitting a wall, losing control, jumping, reversing or recovering invalidates the turn',()=>{
  for(const interruption of [{wallContact:true},{collision:.15},{airborne:true},{reversing:true},
    {impactId:2},{recoveryAt:12},{speed:0},{rollTime:.8},{retired:true},{finished:true},{disconnected:true}]){
    const {kart,bend}=race();
    bend(0,(r,j)=>{if(!j)Object.assign(r,interruption);});
    assert.equal(kart.boost,0,JSON.stringify(interruption));
  }
});
test('no farming via U turns, pause, skipped gates or a late spawn',()=>{
  const {kart,tick,bend,streak}=race();
  bend(0);
  assert.deepEqual(streak.cue(),{count:1,bonus:6});
  tick(turns[0].at+10.8,0);
  assert.equal(streak.cue().bonus,6);
  bend(0);
  tick(turns[1].at);
  tick(turns[1].at+11);
  assert.equal(kart.boost,6);
  assert.deepEqual(streak.report(),{total:1,best:1});
  assert.deepEqual(race().streak.report(),{total:0,best:0});
});
test('full meter reserves the energy briefly without overfilling, then expires',()=>{
  for(const wait of [1,4]){
    const {kart,tick,bend}=race(100);
    bend(0);
    assert.equal(kart.boost,100);
    let d=turns[0].at+10.6;
    for(let i=0;i<wait*60;i++)tick(d+=.2);
    kart.boost=85;
    tick(d+.2);
    assert.equal(kart.boost,wait===1?91:85);
    assert.equal(kart.boostEvent,1);
  }
});

test('the real fixed-step steering and lap gates can complete a streak from the starting grid',()=>{
  const streak=createCornerStreak(track);
  const racer=createRacer(track,'you','You',0,false);
  const racers=[racer],options={localSteeringPolish:true,localTrackRivals:true};
  const cues=new Set();
  for(let tick=1;tick<=12000&&!racer.finished;tick++){
    const time=tick*STEP;
    // Only send ordinary steering inputs to the human slot on Myslym Shyri.
    racer.input=aiInput(racer,track,time,'pro',racers,options);
    stepRace(racers,track,STEP,time,'pro',options);
    streak.step(racer,STEP);
    const cue=streak.cue();
    if(cue)cues.add(cue.bonus);
    assert.ok(racer.boost>=0&&racer.boost<=100);
  }
  assert.equal(racer.finished,true);
  assert.deepEqual([...cues],[0,6,9,12]);
  assert.ok(streak.report().best>=3);
});
