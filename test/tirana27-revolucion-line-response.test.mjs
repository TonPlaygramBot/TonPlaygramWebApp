import test from 'node:test';
import assert from 'node:assert/strict';
import { begin, step } from '../webapp/src/games/tiranastreets-november/revolucion/campaign.mjs';
import { preset } from '../webapp/src/games/tiranastreets-november/revolucion/session.mjs';
import { signalLine, thinkArcade } from '../webapp/src/games/tiranastreets-november/revolucion/arcadeMind.mjs';
import { lineWeight, bodyFrame } from '../webapp/src/games/tiranastreets-november/revolucion/responseBeat.mjs';
import { streetPose, sampleStreetPose } from '../webapp/src/games/tiranastreets-november/revolucion/ensemblePose.mjs';
import { tick } from '../webapp/src/games/tiranastreets-november/revolucion/fixedClock.mjs';

function gathering() {
  const s = begin(0,false,{...preset('free'), count:30});
  s.nextEffect = Infinity;
  return s;
}

test('a local push cues two staggered steps, without assigning extra encounters',()=>{
  const s = gathering(), actors = s.duel.actors, source = actors[0];
  Object.assign(s.player,{x:source.x,z:source.z+.85});
  step(s,{x:0,y:0,action:true},tick);
  assert.equal(s.contact.ownerId,source.id);
  const line = actors.filter(a=>a.duel.brain?.stepAt>0);
  assert.equal(line.length,2);
  const times = line.map(a=>a.duel.brain.stepAt).sort((x,y)=>x-y);
  assert.ok(times[0]>s.elapsed && times[1]-times[0]>.05);
  for(const a of line) {
    assert.equal(a.faction,'police');
    assert.equal(a.duel.action,null);
    const t = a.duel.brain.stepAt;
    assert.equal(lineWeight(a,t),0);
    assert.equal(lineWeight(a,t+.6),1);
    assert.equal(lineWeight(a,t+1.7),0);
    const pose = streetPose();
    sampleStreetPose(pose,a,actors,s.contact,t+.6,tick,false);
    assert.ok(pose.advance>0);
    const saved = {...pose};
    sampleStreetPose(pose,a,actors,s.contact,t+.6,0,false);
    assert.deepEqual(saved,pose);
    a.duel.withdraw = 1;
    assert.equal(lineWeight(a,t+.6),0);
    a.duel.withdraw = 0;
    signalLine(s,a);
  }
  signalLine(s,source);
  assert.deepEqual(actors.map(a=>a.duel.brain?.stepAt).filter(t=>t>0).sort((x,y)=>x-y),times);
  Object.assign(s.session.director,{event:'calm',age:0,duration:3});
  step(s,{x:0,y:0},tick);
  assert.ok(line.every(a=>a.duel.brain.stepAt<0));
});

test('the line cue stops at a wall and excludes injured and busy actors',()=>{
  const s = gathering(), actors = s.duel.actors;
  // Isolate the line from the officers by the trucks before building the grid.
  const [source,injured,busy,blocked] = actors;
  [source,injured,busy,blocked].forEach((a,i)=>Object.assign(a,{x:i*.9,z:-24}));
  step(s,{x:0,y:0},tick);
  injured.injury = 1;
  busy.held = true;
  const x = (busy.x+blocked.x)*.5;
  s.duel.walls.push({minX:x,maxX:x+.02,minY:0,maxY:4,minZ:-32,maxZ:0,material:'wall'});
  signalLine(s,source);
  assert.ok(actors.every(a=>!(a.duel.brain?.stepAt>0)));
  s.duel.walls.pop();
  s.elapsed += 3;
  signalLine(s,source);
  assert.deepEqual(actors.filter(a=>a.duel.brain?.stepAt>0).map(a=>a.id),[blocked.id]);
});

test('a helping, injured or eye-stung marcher yields control of a previously active turn',()=>{
  for (const key of ['helper','injury','eyeSting']) {
    const s = gathering();
    s.duel.engaged = true;
    const a = s.duel.actors.find(a=>a.faction==='marcher');
    thinkArcade(s,tick,()=>false);
    const b = a.duel.brain;
    Object.assign(b,{moving:true,looking:true,target:0,mode:'approach'});
    a[key] = 1;
    thinkArcade(s,tick,()=>false);
    assert.equal(b.target,null);
    assert.equal(b.moving,false);
    assert.equal(b.mode,'recover');
  }
});

test('body contact settles after the hand cue, leaving panel and fall poses in control',()=>{
  const v = {reaction:.3,contactSpan:.4,softContact:false};
  const body = bodyFrame({},v,false);
  assert.ok(body.lift>body.catch && body.catch>0);
  assert.ok(bodyFrame({},{...v,softContact:true},false).lift<body.lift);
  const calm = bodyFrame({},v,true);
  assert.ok(calm.lift>0 && calm.lift<body.lift && !calm.catch && !calm.settle);
  const rebound = bodyFrame({},{...v,reaction:.1},false);
  assert.ok(rebound.settle>0 && !rebound.lift);
  for (const override of [{panelHit:.12},{fall:.4},{reaction:0}]) {
    assert.deepEqual(bodyFrame(body,{...v,...override},false),{lift:0,catch:0,settle:0});
  }
});
