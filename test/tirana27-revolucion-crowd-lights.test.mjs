import test from 'node:test';
import assert from 'node:assert/strict';
import {begin,step} from '../webapp/src/games/tiranastreets-november/revolucion/campaign.mjs';
import {preset} from '../webapp/src/games/tiranastreets-november/revolucion/session.mjs';
import {stepCrowd} from '../webapp/src/games/tiranastreets-november/revolucion/crowdSim.mjs';
import {readLightCues,lightTarget,novaClearance} from '../webapp/src/games/tiranastreets-november/revolucion/crowdLights.mjs';
import {commandArcade} from '../webapp/src/games/tiranastreets-november/revolucion/arcade.mjs';
import {fixedClock,tick} from '../webapp/src/games/tiranastreets-november/revolucion/fixedClock.mjs';

const play = () => begin(0,false,{...preset('free'), count:30});
const idle = {x:0,y:0};
const wall = x => ({minX:x,maxX:x+.02,minZ:-38,maxZ:-24,minY:0,maxY:3,material:'wall'});

// A remote part of the street isolates two walkers from ordinary crowd flow.
// All positions, decisions and changes of state still go through stepCrowd.
function street() {
  const s = play();
  const [a,b] = s.duel.actors.filter(a=>a.faction==='marcher');
  Object.assign(a,{x:.7,z:-31,offset:0,depth:0});
  Object.assign(b,{x:-.7,z:-31,offset:0,depth:0});
  const frame = {player:s.player,blockers:s,focus:{x:0,z:-10},time:0,event:'gather',
    stage:0,trucks:s.trucks,hazards:[],tension:30};
  const run = n => {
    for(let i=0;i<n;i++) {
      frame.time+=tick;
      stepCrowd(s.session.crowd,frame,tick);
      for (const x of [...s.duel.effects,...s.duel.zones]) x.age+=tick;
    }
  };
  run(1);
  // Match an actor ID deliberately. A visual cue cannot exclude that actor.
  const light = {id:a.id,kind:'nova',x:0,y:1,z:-31,age:0};
  return {s,a,b,frame,run,light};
}

test('nearby bystanders flinch, retreat in different directions and resume their own goals',()=>{
  const {s,a,b,run,light,frame}=street();
  s.duel.effects.push(light);
  const start = a.x;
  run(1);
  assert.equal(a.state,'react');
  assert.notEqual(a.lightStep.start,b.lightStep.start);
  assert.deepEqual(s.duel.actors.filter(a=>a.lightStep).map(a=>a.id),[a.id,b.id]);
  const snapshot=structuredClone(s.session.crowd);
  stepCrowd(s.session.crowd,frame,0);
  assert.deepEqual(s.session.crowd,snapshot);
  const end = a.lightStep.end;
  for(let i=0;i<32;i++) {
    if(i%10===0)s.duel.effects.push({...light,id:1500+i,age:0});
    run(1);
    assert.equal(a.lightStep.end,end);
  }
  assert.equal(a.state,'disperse');
  assert.ok(a.x>start+.5 && b.x<-1.1);
  assert.equal(a.duel.health,100);
  assert.equal(a.duel.stun,0);
  const z = a.z;
  run(135);
  assert.equal(a.lightStep,undefined);
  assert.equal(a.dispersing,false);
  assert.ok(a.z > z+1);
});

test('a light cue respects walls, level, proximity, contact and recovery ownership',()=>{
  for (const reason of ['occluded','upper','remote','paired','held','recover','gesture','tour','sandbox','old']) {
    const {s,a,run,light} = street();
    if (reason==='occluded') s.duel.walls.push(wall(.3));
    if (reason==='upper') a.level=2;
    if (reason==='remote') light.z=-46;
    if (reason==='paired') a.paired=true;
    if (reason==='held') {a.held=true;a.heldTime=1;}
    if (reason==='recover') a.state='recover';
    if (reason==='gesture') a.duel.action={group:true};
    if (reason==='tour') s.tour.walking=true;
    if (reason==='sandbox') s.session.mode='sandbox';
    if (reason==='old') light.age=.5;
    s.duel.effects.push(light);
    run(1);
    assert.equal(a.lightStep,undefined,reason);
  }
});

test('a retreat slides along a wall without crossing it',()=>{
  const {s,a,b,run,light} = street();
  s.duel.walls.push(wall(1.55));
  s.duel.effects.push(light);
  for(let i=0;i<46;i++) {
    run(1);
    assert.ok(a.x<=1.55-.32);
  }
  assert.ok(a.x>1 && b.x<-1.45);
});

test('late arrivals give active rings space and recover as the ring expires',()=>{
  const {s,a,b,run,light} = street();
  const zone = {...light,kind:'flare',radius:1.8,y:.015,life:3,age:1.35};
  s.duel.walls.push(wall(-.36));
  s.duel.zones.push(zone);
  run(76);
  assert.equal(a.lightStep.ring,true);
  assert.equal(b.lightStep,undefined);
  assert.ok(Math.hypot(a.x-zone.x,a.z-zone.z)>zone.radius);
  run(110);
  assert.equal(a.lightStep,undefined);
  assert.equal(a.dispersing,false);
});

function replay(kind,hz) {
  const s=play(), clock=fixedClock(), participants=new Set(), replies=new Set();
  for (const cmd of [{type:'select',kind},{type:'down'},{type:'up'}]) commandArcade(s,cmd);
  for (let i=0;i<hz*2;i++) clock(1/hz,dt=>{
    step(s,idle,dt);
    for (const a of s.duel.actors) if (a.lightStep) {
      assert.equal(a.faction,'marcher');
      participants.add(a.id);
    }
    for (const e of s.duel.sounds.splice(0)) if (e.group && e.kind===kind) replies.add(e.author);
  });
  return {participants,replies,crowd:s.session.crowd};
}

test('release and contact cues are fixed-clock local events, chalk keeps its group responses',()=>{
  for (const kind of ['flare','nova','chalk']) {
    const sample=replay(kind,60);
    assert.ok(sample.replies.size>=2,kind);
    if(kind==='chalk') assert.equal(sample.participants.size,0);
    else assert.ok(sample.participants.size>=2);
    for(const hz of [30,120]) assert.deepEqual(sample,replay(kind,hz));
  }
});

test('the actual first Nova pulse clears the centre and responders launch from both sides',()=>{
  const s=play(), d=s.duel;
  for(const cmd of [{type:'select',kind:'nova'},{type:'down'},{type:'up'}]) commandArcade(s,cmd);
  for(let i=0;i<30 && !d.shots.length;i++){
    step(s,idle,tick);
    assert.ok(!d.actors.some(a=>a.lightStep?.lane));
  }
  const first=d.shots[0];
  assert.equal(first.action.author,-1);
  const members=d.chorus.members.map(id=>d.actors[id]);
  assert.equal(members.length,3);
  assert.deepEqual(new Set(members.map(a=>Math.sign(a.x))),new Set([-1,1]));
  assert.ok(members.every(a=>Math.abs(a.x)>novaClearance && a.duel.ammo.nova && a.duel.action.group));
  step(s,idle,tick);
  const moving=d.actors.filter(a=>a.lightStep?.lane);
  assert.ok(moving.length>=4 && moving.some(a=>a.z<-7));
  assert.ok(moving.every(a=>!members.includes(a) && a.lightStep.lane.round===first.action.volley.id));
  const old=moving.map(a=>({x:a.x,z:a.z,start:a.lightStep.start,...a.lightStep.lane}));
  for(let i=0;i<32;i++)step(s,idle,tick);
  for(const [i,a] of moving.entries()){
    const p=old[i];
    assert.equal(a.lightStep.start,p.start);
    assert.ok((a.x-p.x)*p.nx+(a.z-p.z)*p.nz>.18);
  }
  assert.ok(members.every(a=>a.duel.action?.pulses>0 && !a.lightStep));
  for(let i=0;i<225;i++)step(s,idle,tick);
  assert.ok(moving.every(a=>!a.lightStep?.lane));
});

test('the swept corridor stops at a wall, respects height and reacts to a turn without flipping sides',()=>{
  const s=play(), actors=s.duel.actors.filter(a=>a.faction==='marcher' && !a.helper);
  const [a,b,behind,upper,covered,rescuer,down]=actors;
  // East-facing release with a wall six metres away. A fresh grid samples
  // the first tick directly, so no out-of-date cell assignments are needed.
  const shot={kind:'nova',age:0,life:2.4,x:-4,y:1.28,z:-31,vx:20,vy:0,vz:0,
    action:{author:-1,radius:.075,volley:{id:42}}};
  s.duel.shots.push(shot);
  s.duel.walls.push(wall(2));
  for(const actor of actors) Object.assign(actor,{x:0,z:-31});
  a.z-=.3;
  b.z+=.3;
  behind.x=-5;
  upper.level=3;
  covered.x=3;
  rescuer.evac={};
  down.knockedOut=true;
  const frame={blockers:s,time:1};
  const read=()=>readLightCues(s.session.crowd,frame,()=>assert.fail('unexpected grid lookup'));
  read();
  for(const actor of [behind,upper,covered,rescuer,down]) assert.ok(!actor.lightStep);
  assert.ok(lightTarget(a,1.12).z<a.z);
  assert.ok(lightTarget(b,1.12).z>b.z);
  const start=a.lightStep.start;
  frame.time+=.18;
  shot.z=a.z-.01;
  read();
  assert.equal(a.lightStep.start,start);
  assert.ok(lightTarget(a,1.22).z<a.z);
  Object.assign(shot,{x:-.25,z:-29,vx:0,vz:-20});
  frame.time+=.18;
  read();
  assert.ok(lightTarget(a,1.41).x>a.x);
});
