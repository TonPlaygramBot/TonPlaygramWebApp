import assert from 'node:assert/strict';
import {test} from 'node:test';
import {STEP,aiInput,createRacer,makeTrack,nearestPoint,standings,stepRace,wrapAngle} from './simulation.mjs';
import {sampleCircuitDistance} from './circuitMetrics.mjs';
import {createRivalRun} from './rivalRun.mjs';

const options = {captureDraft:true,localTrackRivals:true,noRaceItems:true,localSteeringPolish:true};
const track = makeTrack('tirana-brryli');
const cruise = 21;
const followLane = 1.04;
function rollingStart(id, slot, metres) {
  const pose=sampleCircuitDistance(track,metres);
  const racer=createRacer(track,id,id,slot,false,pose);
  return Object.assign(racer,{
    x:pose.x-Math.cos(pose.yaw)*followLane,z:pose.z+Math.sin(pose.yaw)*followLane,
    speed:cruise,lap:1,nextGate:1,gates:1,progress:metres/track.length,
  });
}
function steer(racer,lane,speed,boost=false) {
  const near=nearestPoint(track,racer.x,racer.z,racer.index);
  const turn=wrapAngle(near.yaw-racer.yaw-Math.atan2(lane-near.lane,12));
  racer.input={
    steer:Math.max(-1,Math.min(1,-turn*2.6+racer.yawRate*.8)),
    throttle:racer.speed<speed||boost,brake:racer.speed>speed+3&&!boost,boost,
  };
}

test('Brryli physics: earn the visible turbo, hold a clean lead, then finish and start a fresh exhibition',()=>{
  const me=rollingStart('you',0,68), rival=rollingStart('Nova',1,76);
  const racers=[me,rival], run=createRivalRun(track.length);
  const phases=new Set();
  let turboTime=0, passTime=0, totalEnergy=0;
  for(let tick=1;tick<=60*150&&!me.finished;tick++){
    const time=tick*STEP;
    if(!passTime){
      if(!turboTime&&me.draftCooldown>0)turboTime=time;
      const gap=(rival.progress-me.progress)*track.length;
      const holding=turboTime>0&&gap<0;
      steer(me,holding?.55:turboTime?-1.3:followLane,
        turboTime?55:cruise+Math.max(-3,Math.min(3,(gap-8)*.45)),
        turboTime>0&&!holding&&time-turboTime>.3);
      steer(rival,followLane,cruise);
    } else {
      // Continue using controls and the real gate/finish logic, not forced
      // coordinates, injected progress, or an invented finish event.
      for(const r of racers)r.input=aiInput(r,track,time,'pro',racers,options);
    }
    stepRace(racers,track,STEP,time,'pro',options);
    const energy=run.step(me,racers,STEP);
    if(energy&&!passTime){
      passTime=time;
      assert.deepEqual([me.impactId,rival.impactId],[0,0]);
    }
    totalEnergy+=energy;
    if(!passTime&&run.status().phase)phases.add(run.status().phase);
  }
  assert.equal(me.telemetry.draftBoosts>=1,true);
  assert.ok(turboTime>1&&passTime>2.4&&passTime<3.1);
  assert.deepEqual([...phases],['draft','pass','hold']);
  assert.equal(totalEnergy,12);
  assert.equal(me.finished,true);
  const position=standings(racers).indexOf(me)+1;
  assert.deepEqual(run.report(true,position),{passes:1,medal:'bronze'});
  assert.deepEqual(createRivalRun(track.length).report(false,1),{passes:0,medal:null});
});
