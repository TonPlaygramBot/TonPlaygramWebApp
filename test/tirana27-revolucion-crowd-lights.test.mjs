import test from 'node:test';
import assert from 'node:assert/strict';
import {begin,step} from '../webapp/src/games/tiranastreets-november/revolucion/campaign.mjs';
import {preset} from '../webapp/src/games/tiranastreets-november/revolucion/session.mjs';
import {stepCrowd} from '../webapp/src/games/tiranastreets-november/revolucion/crowdSim.mjs';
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
