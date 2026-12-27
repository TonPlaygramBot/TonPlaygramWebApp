import test from 'node:test';
import assert from 'node:assert/strict';
import {makeCupTrack,TIRANA_CUP_TRACKS} from './tiranaCupTracks.mjs';
import {STEP,createRacer,stepRace} from './legacySimulation.mjs';
import {circuitDistance,sampleCircuitDistance} from './circuitMetrics.mjs';
import {routeCue} from './raceNavigation.mjs';
import {visitDrivingLine} from './drivingLine.mjs';
import {racePhaseCue} from './racePhaseCue.mjs';

const cue=(track,racer)=>routeCue({playerId:racer.id,track,racers:[racer]});
const markers=(track,racer)=>{
 const result=[];
 visitDrivingLine(track,racer,'full',(station,ahead)=>result.push(ahead));
 return result;
};

test('each one-lap Cup stage guides the kart across the start and stops at its verified finish',()=>{
 for(const {id} of TIRANA_CUP_TRACKS){
  const track=makeCupTrack(id);
  const grid=createRacer(track,'you','Driver');
  const toStripe=track.length-circuitDistance(track,grid);
  assert.notEqual(cue(track,grid)?.kind,'finish',id);
  assert.ok(markers(track,grid).some(d=>d>toStripe),id+' hid the opening straight');

  const start=sampleCircuitDistance(track,-15);
  const me=createRacer(track,'you','Driver',0,false,start);
  Object.assign(me,{speed:24,lap:1,gates:4,nextGate:0,progress:start.distance/track.length});
  const pending={...me,nextGate:3};
  assert.notEqual(cue(track,pending)?.kind,'finish',id);
  assert.ok(markers(track,pending).some(d=>d>15),id+' ignored a missing split');
  let seen=0;
  for(let tick=0;tick<90&&!me.finished;tick++){
   const remaining=track.length-circuitDistance(track,me);
   const guidance=cue(track,me);
   assert.equal(guidance?.kind,'finish',id);
   assert.ok(Math.abs(guidance.metres-remaining)<.01,id);
   for(const d of markers(track,me)){
    assert.ok(d<=remaining+.001,id+' drew arrows for a second lap');
    seen++;
   }
   me.input={throttle:true};
   stepRace([me],track,STEP,30+STEP*tick,'pro',{localSteeringPolish:true});
  }
  assert.ok(seen>0&&me.finished,id);
  assert.equal(cue(track,me),null);
  assert.deepEqual(markers(track,me),[]);
 }
});

test('the Cup starts on its final lap without changing ordinary three-lap cues',()=>{
 const frame={lap:1,lapTime:1,speed:12,position:1,rivals:[{position:2,meters:21}]};
 assert.equal(racePhaseCue(frame),'launch');
 assert.equal(racePhaseCue({...frame,track:{lapLimit:1}}),'final');
 assert.equal(racePhaseCue({...frame,track:{lapLimit:1},online:true}),null);
});
