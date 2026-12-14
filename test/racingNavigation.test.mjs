import assert from 'node:assert/strict';
import {test} from 'node:test';
import {circuitNotes,recoveryWait,routeCue} from '../webapp/src/games/kartroyale/raceNavigation.mjs';
import {sampleCircuitDistance} from '../webapp/src/games/kartroyale/circuitMetrics.mjs';

const box=(sign=1)=>({width:9,length:400,points:[{x:0,z:0},{x:0,z:100},{x:100*sign,z:100},{x:100*sign,z:0}]});
const frame=(track,d,patch={})=>{
 const p=sampleCircuitDistance(track,d);
 return {track,playerId:'me',racers:[{id:'other'},{id:'me',...p,speed:35,lap:1,velocityYaw:p.yaw,nextGate:(p.index+1)%4,...patch}]};
};
test('turn direction follows the driver, handles ±π and warns only ahead of the arc',()=>{
 for(const sign of [-1,1]){
  const track=box(sign),source=structuredClone(track);
  for(const apex of [100,200,300,400]){
   const cue=routeCue(frame(track,apex-19));
   assert.equal(cue.direction,sign===1?'left':'right');
   assert.equal(cue.kind,'corner');assert.equal(cue.metres,19);assert.equal(cue.lift,true);
   assert.equal(routeCue(frame(track,apex-19,{speed:8})).lift,false);
  }
  assert.equal(circuitNotes(track),circuitNotes(track));
  assert.equal(circuitNotes(track).turns.length,4);
  assert.deepEqual(track,source);
 }
});
test('uses the simulation’s next ordered gate on uneven spacing, across the seam and on the final lap',()=>{
 const track=box();
 track.points.splice(1,0,{x:0,z:15});
 const before=routeCue(frame(track,21,{nextGate:1,speed:6}));
 assert.deepEqual(before,{kind:'sector',label:'Split 1',metres:79});
 assert.equal(routeCue(frame(track,381,{lap:3,nextGate:0})).kind,'finish');
 assert.equal(routeCue(frame(track,381,{lap:2,nextGate:0})).kind,'corner');
 assert.equal(routeCue(frame(track,381,{lap:3,nextGate:2})).kind,'corner');
});
test('wrong-way uses travel not body pitch and ignores short reversals and sideways slips',()=>{
 const track=box();
 for(const patch of [{velocityYaw:Math.PI},{speed:-7}])assert.equal(routeCue(frame(track,43,patch)).kind,'wrong');
 for(const patch of [{velocityYaw:Math.PI/2},{speed:-.4},{speed:-7,airborne:true},{speed:-8,drifting:true}])
  assert.notEqual(routeCue(frame(track,43,patch)).kind,'wrong');
 assert.equal(routeCue(frame(track,43,{x:12})).kind,'off');
});
test('branch sprint never closes the route or picks one fork for the player',()=>{
 const f=frame(box(),44);
 f.freeRoam=true;assert.equal(routeCue(f),null);
 f.openSprint={target:{x:34,z:44},current:1,total:4};
 assert.deepEqual(routeCue(f),{kind:'gate',label:'Gate 2/4',metres:34,rotation:-90});
 f.openSprint.target={x:-23,z:44};f.openSprint.current=3;
 assert.equal(routeCue(f).rotation,90);
 assert.equal(routeCue(f).label,'Finish');
 f.openSprint.targetAlternates=[{x:-50,z:44}];
 assert.equal(routeCue(f).kind,'fork');
 f.openSprint.forkDistance=0;assert.equal(routeCue(f),null);
});
test('visibility and three-second recovery use simulation time only',()=>{
 const f=frame(box(),29);
 for(const hidden of [{countdown:1},{retired:true},{combat:{}},{nightShowdown:'ahead'},{playerId:'absent'}])assert.equal(routeCue({...f,...hidden}),null);
 assert.equal(routeCue(frame(box(),29,{finished:true})),null);
 assert.equal(recoveryWait({recoveryAt:-10},0),0);
 assert.equal(recoveryWait({recoveryAt:10},10),3);
 assert.equal(recoveryWait({recoveryAt:10},11.5),1.5);
 assert.equal(recoveryWait({recoveryAt:10},13),0);
});

test('a narrow street turnaround just past 180 degrees retains its direction on both sides',()=>{
 const pts=[[0,0],[0,100],[-9,100],[-8,0]].map(([x,z])=>({x,z}));
 const track={points:pts,length:117+Math.hypot(100,1),width:6};
 const notes=circuitNotes(track);
 assert.equal(notes.turns.length,2);
 const cue=routeCue(frame(track,71));
 assert.equal(cue.label,'Hairpin right');
 assert.equal(cue.direction,'right');
});

test('every live mapped circuit has turn guidance and no wrong-way prompts while following the line',async()=>{
 const {TRACKS,makeTrack}=await import('../webapp/src/games/kartroyale/simulation.mjs');
 let total=0;
 for(const {id} of TRACKS){
  const track=makeTrack(id),plan=circuitNotes(track);
  assert.ok(plan.turns.length>=2,id+' needs both ends of the loop');
  let corners=0;
  for(let d=0;d<track.length;d+=4){
   const p=sampleCircuitDistance(track,d);
   const f=frame(track,d,{nextGate:(Math.floor(p.index*4/track.points.length)+1)%4});
   const cue=routeCue(f);
   assert.ok(cue.kind==='sector'||cue.kind==='corner',id+' unexpected '+cue.kind);
   assert.ok(Number.isFinite(cue.metres)&&cue.metres>=0);
   if(cue.kind==='corner')corners++;
   total++;
  }
  assert.ok(corners>0,id+' supplied no turn prompts');
 }
 console.log('Route guidance checked',TRACKS.length,'circuits and',total,'positions');
});

test('rejoin cue points towards the route from both sides relative to the driver',()=>{
 const track=box();
 for(const side of [-1,1]){
  const off=routeCue(frame(track,43,{x:9*side}));
  assert.equal(off.kind,'off');
  assert.equal(off.rotation,45*side);
  const turned=routeCue(frame(track,43,{x:9*side,yaw:Math.PI/2}));
  assert.equal(turned.rotation,90+45*side);
 }
 const reversed=routeCue(frame(track,43,{velocityYaw:Math.PI,yaw:Math.PI}));
 assert.equal(reversed.kind,'wrong');
 assert.equal(Math.abs(reversed.rotation),180);
 assert.equal(routeCue(frame(track,43,{speed:-7})).rotation,0);
});
