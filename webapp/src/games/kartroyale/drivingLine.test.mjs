import assert from 'node:assert/strict';
import test from 'node:test';
import {drivingLinePlan,markerAction,visitDrivingLine,MAX_LINE_MARKERS} from './drivingLine.mjs';
import {sampleCircuitDistance,cornerSpeedLimit} from './circuitMetrics.mjs';
import {kartPassingRoom} from './racingDimensions.mjs';
import {makeTrack,TRACKS} from './simulation.mjs';
import {routeCue} from './raceNavigation.mjs';

const box={width:9,length:400,points:[{x:0,z:0},{x:0,z:100},{x:100,z:100},{x:100,z:0}]};
const racer=(d,speed)=>({...sampleCircuitDistance(box,d),id:'me',speed,lap:1,nextGate:1});
function read(me,mode='full'){
 const marks=[];
 const cue=visitDrivingLine(box,me,mode,(s,d,action)=>marks.push({at:s.at,d,action}));
 return {cue,marks};
}

test('line takes a wide approach then the inside, including mirrored corners',()=>{
 const left=drivingLinePlan(box),right=drivingLinePlan({...box,points:box.points.map(({x,z})=>({x:-x,z}))});
 assert.equal(left,drivingLinePlan(box));
 const approach=left.stations.find(s=>s.at>75),inside=left.stations.find(s=>s.at>92);
 assert.ok(approach.x<0&&inside.x>0);
 for(const [i,s] of left.stations.entries())assert.equal(s.lateral+right.stations[i].lateral,0);
});

test('lift and brake respond to speed, while open straights allow boosting beyond the AI cap',()=>{
 const cue=d=>routeCue({track:box,racers:[racer(d,49)],playerId:'me'});
 assert.equal(cornerSpeedLimit(box,racer(5,49)),43);
 assert.equal(cue(5).lift,false);
 assert.equal(cue(80).lift,true);
 const me=racer(76,17),snapshot=structuredClone(me);
 assert.equal(read(me).cue,'follow');
 assert.deepEqual(me,snapshot);
 assert.equal(read(racer(76,28)).cue,'lift');
 assert.equal(read(racer(76,34)).cue,'brake');
 assert.equal(markerAction(50,Infinity),'follow');
});

test('normal laps wrap but the finish never calls for braking into the next lap',()=>{
 const me={...racer(375,40),nextGate:0};
 const wrapped=read(me);
 assert.ok(wrapped.marks.some(s=>s.at<100));
 assert.equal(wrapped.cue,'brake');
 const final=read({...me,lap:3});
 assert.ok(final.marks.length>0&&final.marks.every(s=>s.at>375&&s.action==='follow'));
});

test('suppression respects retirement, reversing, wrong-way, rollovers, track exits and user setting',()=>{
 const me=racer(26,12);
 assert.equal(read(me,'off').marks.length,0);
 assert.ok(read(me,'corners').marks.length<read(me).marks.length);
 for(const patch of [{retired:true},{disconnected:true},{speed:-8},{velocityYaw:Math.PI},{rollTime:.3},{x:12},{finished:true}]){
  assert.deepEqual(read({...me,...patch}),{marks:[],cue:undefined});
 }
});

test('every real circuit has bounded finite guidance, clearance and an unobstructed start',()=>{
 for(const {id} of TRACKS){
  const track=makeTrack(id),{stations}=drivingLinePlan(track);
  assert.ok(stations[0].masked,id);
  let shown=0;
  for(const s of stations){
   const p=sampleCircuitDistance(track,s.at);
   const width=track.points[p.index].width??track.width;
   assert.ok(Math.hypot(s.x-p.x,s.z-p.z)<=kartPassingRoom(width,1.56)+1e-7,id);
   assert.ok(Number.isFinite(s.yaw)&&s.limit>0&&s.finishLimit>=s.limit,id);
   let n=0;
   visitDrivingLine(track,{...p,speed:46,lap:1},'full',(station,d)=>{
    assert.ok(!station.masked&&d>=2&&d<=92,id);n++;
   });
   assert.ok(n<=MAX_LINE_MARKERS,id);
   shown+=n;
  }
  assert.ok(shown>0,id);
 }
});
