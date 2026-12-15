import test from 'node:test';
import assert from 'node:assert/strict';
import { passingState,readPassing } from '../webapp/src/games/tiranastreets-november/revolucion/pedestrianFlow.mjs';
import { createCrowd,stepCrowd,openContact } from '../webapp/src/games/tiranastreets-november/revolucion/crowdSim.mjs';
import { streetPose,sampleStreetPose } from '../webapp/src/games/tiranastreets-november/revolucion/ensemblePose.mjs';

function pair(side) {
  const a={x:0,z:-28,vx:0,vz:-2,yaw:0,side,id:0,passing:passingState()};
  const b={x:0,z:-30,vx:0,vz:2,yaw:Math.PI,side,id:1,passing:passingState()};
  const agents=[a,b];
  const crowd={tick:6,agents};
  const world={duel:{walls:[]}};
  const nearby=(_crowd,a,_range,visit)=>visit(agents.find(b=>b!==a));
  function step(){
    // Keep indices contiguous as in the real crowd. Only the first actor
    // makes a decision at tick 6; the other one does so at tick 11.

    for(let i=0;i<6;i++) {
      readPassing(crowd,{blockers:world},1/60,nearby,openContact);
      crowd.tick++;
    }
  }
  return {a,b,world,crowd,step};
}
for (const side of [-1,1]) test((side<0?'officers':'marchers')+' anticipate a head-on pass, check space and release on interruption',()=>{
  const {a,b,world,step}=pair(side);
  step();
  assert.equal(a.passing.task,'pass');
  assert.equal(b.passing.task,'pass');
  assert.ok(a.passing.offsetX>0 && b.passing.offsetX<0);
  world.duel.walls.push({minX:.55,maxX:.6,minY:0,maxY:3,minZ:-32,maxZ:-26});
  step();
  assert.ok(a.passing.offsetX<0);
  world.duel.walls.push({minX:-.6,maxX:-.55,minY:0,maxY:3,minZ:-32,maxZ:-26});
  step();
  assert.equal(a.passing.task,'wait');
  assert.equal(a.passing.offsetX,0);
  assert.ok(a.passing.brake>.8);
  b.hidden=true;
  step();
  assert.equal(a.passing.task,'walk');
  assert.equal(a.passing.other,-1);
});

test('crossing traffic has one yielding actor, queues slow down and opaque walls suppress decisions',()=>{
  const {a,b,world,step}=pair(-1);
  Object.assign(b,{x:1,z:-29,vx:-2,vz:0});
  step();
  assert.equal(a.passing.task,'walk');
  assert.equal(b.passing.task,'wait');
  Object.assign(b,{x:0,z:-29.4,vx:0,vz:-1});
  step();
  assert.equal(a.passing.task,'wait');
  world.duel.walls.push({minX:-3,maxX:3,minY:0,maxY:2,minZ:-28.51,maxZ:-28.5});
  step();
  assert.equal(a.passing.task,'walk');
  world.duel.walls.length=0;
  b.level=1.2;
  step();
  assert.equal(a.passing.task,'walk');
  b.level=0;
  a.paired=true;
  step();
  assert.equal(a.passing.task,'walk');
});

test('an idle observer acknowledges a nearby stumble without taking over care or interrupting a busy pose',()=>{
  const {a,b,crowd,step}=pair(-1);
  Object.assign(a,{faction:'police',vz:0});
  Object.assign(b,{x:.7,vz:0,state:'stumble'});
  step();
  assert.equal(a.passing.task,'check');
  assert.equal(a.passing.brake,0);
  const cue=streetPose();
  sampleStreetPose(cue,a,crowd.agents,null,1,.1,false);
  assert.ok(cue.glance<0 && cue.nod>0);
  sampleStreetPose(cue,a,crowd.agents,null,1,.1,true);
  assert.equal(cue.glance,0);
  assert.equal(cue.nod,0);
  a.duel={stun:.25};
  step();
  assert.equal(a.passing.task,'walk');
  sampleStreetPose(cue,a,crowd.agents,null,1,.1,false);
  assert.equal(cue.active,false);
});

test('actual fixed-clock grid changes movement without pushing the other actor, snapping or advancing through pause',()=>{
  const crowd=createCrowd(30,42,40,1,true);
  const frame={mode:'free',player:{x:0,z:0,vx:0,vz:0},trucks:[],time:0,focus:{x:0,z:-10},stage:0,
    hazards:[],event:'gather',tension:40};
  const [a,b]=crowd.agents;
  Object.assign(a,{x:0,z:-26,vz:2});
  Object.assign(b,{x:0,z:-24,vz:-2});
  stepCrowd(crowd,frame,1/60);
  crowd.tick=6;
  const clone=structuredClone(crowd);
  stepCrowd(crowd,frame,0);
  assert.deepEqual(crowd,clone);
  stepCrowd(crowd,frame,1/60);
  stepCrowd(clone,{...frame,mode:'sandbox'},1/60);
  assert.equal(a.passing.task,'pass');
  assert.ok(a.vx<clone.agents[0].vx);
  assert.ok(Math.abs(a.x-clone.agents[0].x)<.01);
});

test('a passer uses the clear shoulder beside Turi, waits in a narrow gap and ignores other levels',()=>{
  const {a,b,world,crowd}=pair(1);
  a.vz=0;
  Object.assign(b,{x:-.95,z:-28,vz:0});
  const player={x:0,z:-24,vx:0,vz:-7.6};
  const sense=()=>readPassing(crowd,{player,blockers:world},1/60,(_c,observer,_r,visit)=>{
    if (observer===a) visit(b);
  },openContact);
  sense();
  assert.equal(a.passing.task,'pass');
  assert.ok(a.passing.offsetX>0);
  world.duel.walls.push({minX:.5,maxX:.6,minY:0,maxY:3,minZ:-32,maxZ:-26});
  sense();
  assert.equal(a.passing.task,'wait');
  assert.equal(Math.hypot(a.passing.offsetX,a.passing.offsetZ),0);
  player.level=1.2;
  sense();
  assert.equal(a.passing.task,'walk');
  player.level=0;
  world.duel.walls.push({minX:-2,maxX:2,minY:0,maxY:3,minZ:-26,maxZ:-25});
  sense();
  assert.equal(a.passing.task,'walk');
  world.duel.walls.length=0;
  player.vz=4;
  sense();
  assert.equal(a.passing.task,'walk');
  player.vz=-4;
  a.receiving=true;
  sense();
  assert.equal(a.passing.task,'walk');
});

function quietStreet(player) {
  const crowd=createCrowd(30,42,40,1,true);
  const a=crowd.agents.find(b=>b.side>0 && !b.helper && !b.baySide);
  // Isolate one real marcher at their gathering slot for a few seconds.
  Object.assign(a,{x:0,z:-30,offset:0,swayWidth:0,depth:0,pace:2.3});
  const frame={mode:'free',player,trucks:[],time:0,focus:{x:0,z:-32.04},stage:0,
    hazards:[],event:'gather',tension:40};
  function step(ticks) {
    for (let i=0;i<ticks;i++) {
      frame.time+=1/60;
      player.z+=player.vz/60;
      const before=a.x;
      stepCrowd(crowd,frame,1/60);
      assert.ok(Math.abs(a.x-before)<.04,'no teleport');
      assert.ok(Math.hypot(player.x-a.x,player.z-a.z)>.8,'clear of body contact');
    }
  }
  return {crowd,frame,a,step};
}

test('standing marcher takes a step before contact and returns after Turi walks past',()=>{
  const player={x:0,z:-25,vx:0,vz:-4.2};
  const {crowd,frame,a,step}=quietStreet(player);
  step(50);
  assert.equal(a.passing.task,'pass');
  assert.ok(Math.abs(a.x)>.4);
  const paused=structuredClone(a);
  stepCrowd(crowd,frame,0);
  assert.deepEqual(a,paused);
  step(106);
  assert.ok(Math.abs(a.x)<.16);
  assert.equal(a.passing.task,'walk');
  assert.equal(player.x,0);
  assert.equal(player.vz,-4.2);
});

test('a destination occupied by Turi causes a stable stop, then resumes when clear',()=>{
  const player={x:0,z:-30,vx:0,vz:0};
  const {a,step}=quietStreet(player);
  Object.assign(a,{z:-27,vz:-2});
  step(130);
  assert.equal(a.passing.task,'wait');
  assert.ok(Math.abs(a.vz)<.05);
  assert.equal(a.x,0);
  assert.deepEqual(player,{x:0,z:-30,vx:0,vz:0});
  player.x=4;
  step(90);
  assert.ok(Math.abs(a.z+30)<.16);
  assert.equal(a.passing.task,'walk');
});

test('a marcher passes a stationary player in one continuous arc without shaking between tasks',()=>{
  const player={x:0,z:-28,vx:0,vz:0};
  const {a,step}=quietStreet(player);
  Object.assign(a,{z:-25,vz:-2});
  const transitions=[];
  for (let i=0;i<185;i++) {
    step(1);
    if (a.passing.task!==transitions.at(-1)) transitions.push(a.passing.task);
  }
  assert.deepEqual(transitions,['walk','pass','walk']);
  assert.deepEqual(player,{x:0,z:-28,vx:0,vz:0});
  assert.ok(Math.hypot(a.x,a.z+30)<.16);
});
