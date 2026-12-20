import test from 'node:test';
import assert from 'node:assert/strict';
import { begin,step } from '../webapp/src/games/tiranastreets-november/revolucion/campaign.mjs';
import { preset } from '../webapp/src/games/tiranastreets-november/revolucion/session.mjs';
import { lightPrompt, lightReadings, mistLifetime, sampleLight, starGesture, stepLight } from '../webapp/src/games/tiranastreets-november/revolucion/mistLight.mjs';
import { walkOut } from '../webapp/src/games/tiranastreets-november/revolucion/cityTour.mjs';
import { tick } from '../webapp/src/games/tiranastreets-november/revolucion/fixedClock.mjs';

function start() {
  const s=begin(0,false,preset('free'));
  s.starMist.glove.taken=true;
  s.nextEffect=Infinity;
  return s;
}

test('the drone cue descends from the air and the capsule can be collected during its final approach',()=>{
  const s=start(), l=s.duel.light;
  stepLight(s,{},8.6);
  assert.equal(lightReadings(s).source,'Dron');
  assert.ok(l.y<s.duel.drone.y);
  stepLight(s,{},.4);
  const point={};
  let last=l.fromY;
  for(let i=0;i<=100;i++) {
    sampleLight(l,i*1.65/100,point);
    assert.ok(point.y<=last && point.y>=.22-1e-8);
    last=point.y;
  }
  assert.ok(Math.abs(last-.22)<1e-8);
  stepLight(s,{},.99);
  // Reach sideways with the glove instead of putting Turi's torso
  // directly in the drop path before the catch window opens.
  Object.assign(s.player,{x:l.x+.6,z:l.z});
  assert.equal(lightPrompt(s),'');
  stepLight(s,{},.42);
  assert.equal(lightPrompt(s),'Kap kapsulën');
  const before={...l};
  assert.equal(stepLight(s,{use:true},tick).use,false);
  assert.equal(l.phase,'held');
  assert.ok(Math.hypot(before.x-l.x,before.y-l.y,before.z-l.z)<.12);
  stepLight(s,{},.25);
  assert.equal(starGesture(l,-1),1);
  assert.equal(l.y,1.12);
  const snapshot=structuredClone(l);
  stepLight(s,{use:true},0);
  assert.deepEqual(l,snapshot);
  s.session.camera.yaw=-Math.PI/2;
  stepLight(s,{use:true},tick);
  assert.equal(l.phase,'return');
  assert.ok(l.toX<l.fromX);
  assert.equal(s.boost,2);
  stepLight(s,{},.4);
  assert.equal(starGesture(l,-1),0);
  stepLight(s,{},.42);
  assert.equal(lightReadings(s),null);
});

test('only the selected, visible presenter gets a pose, and an unavailable drone does not skip another whole turn',()=>{
  const s=start(), {light:l,drone,actors}=s.duel;
  drone.active=false;
  const [one,two]=actors.filter(a=>a.unit==='fnsh');
  one.bayIndex=0;
  two.hidden=true;
  stepLight(s,{},8.88);
  const actor=actors[l.emitter];
  assert.ok(actor && actor!==one && actor!==two);
  assert.equal(actor.id,l.emitterId);
  assert.ok(starGesture(l,actor.id)>.95);
  assert.equal(starGesture(l,one.id),0);
  assert.equal(starGesture(l,-1),0);
  assert.equal(lightReadings(s).source,'FNSH');
  const heading=lightReadings(s).heading;
  s.session.camera.yaw+=.4;
  assert.ok(Math.abs(heading-lightReadings(s).heading-.4)<1e-6);
  stepLight(s,{},.13);
  assert.equal(l.phase,'arrive');
  assert.equal(l.y,2.14);
  stepLight(s,{},.5);
  assert.equal(starGesture(l,actor.id),0);
  assert.ok(walkOut(s));
  assert.equal(l.emitterId,-1);
  assert.equal(l.chime,null);
  assert.equal(lightReadings(s),null);
});

test('a blocked crystal cannot be collected through a pane and interrupted carries preserve the remaining time',()=>{
  const s=start(), l=s.duel.light;
  Object.assign(l,{phase:'cloud',x:0,y:.78,z:-1.5,age:5});
  s.duel.walls.push({minX:-2,maxX:2,minY:0,maxY:2,minZ:-.72,maxZ:-.7,material:'wall'});
  assert.equal(lightPrompt(s),'');
  s.duel.walls.length=0;
  assert.equal(lightPrompt(s),'Merr kapsulën');
  stepLight(s,{use:true},tick);
  stepLight(s,{},.5);
  s.duel.player.selected='chalk';
  stepLight(s,{},tick);
  assert.equal(l.phase,'cloud');
  assert.ok(l.age>5.5);
  assert.equal(s.boost,0);
  assert.equal(l.x,s.player.x);
  s.duel.player.selected=null;
  stepLight(s,{use:true},tick);
  s.session.camera.kind='spectator';
  stepLight(s,{},tick);
  assert.equal(lightReadings(s),null);
  assert.equal(l.phase,'cloud');
  stepLight(s,{},mistLifetime-5.5);
  assert.equal(l.phase,'idle');
});

test('arrival opens a short local gap, then the original goals resume while the mist is still visible',()=>{
  const s=start(), l=s.duel.light;
  const idle={x:0,y:0};
  step(s,idle,tick);
  const walkers=s.session.crowd.agents.filter(a=>a.faction==='marcher');
  const near=walkers[0], far=walkers.at(-1);
  Object.assign(l,{phase:'arrive',age:1.64,fromY:3,toX:near.x,toZ:near.z+.65});
  const focus={...s.session.director.focus};
  step(s,idle,tick);
  assert.equal(l.phase,'cloud');
  assert.ok(near.lightStep && near.lightStep.ring);
  assert.ok(!far.lightStep);
  assert.deepEqual(s.session.director.focus,focus);
  for(let i=0;i<110;i++)step(s,idle,tick);
  assert.ok(!near.lightStep || near.lightStep.end<s.elapsed);
  assert.equal(l.phase,'cloud');
});
