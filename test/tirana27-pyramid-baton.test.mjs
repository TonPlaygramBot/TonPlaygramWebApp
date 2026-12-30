import test from 'node:test';
import assert from 'node:assert/strict';
import { begin } from '../webapp/src/games/tiranastreets-november/revolucion/campaign.mjs';
import { preset } from '../webapp/src/games/tiranastreets-november/revolucion/session.mjs';
import { requestDispersalBaton as request, finishArcade, stepObservedBatons } from '../webapp/src/games/tiranastreets-november/revolucion/arcade.mjs';
import { batonFrame } from '../webapp/src/games/tiranastreets-november/revolucion/officerBaton.mjs';
import { Euler, Vector3 } from '../webapp/node_modules/three/build/three.module.js';

function pair() {
  const s=begin(0,false,{...preset('free'),career:true,district:1,count:60});
  s.session.pyramidOpening={phase:'disperse'};
  const o=s.duel.actors.find(a=>a.unit==='fnsh');
  const m=s.duel.actors.find(a=>a.faction==='marcher');
  for (const a of s.duel.actors) if (a!==o && a!==m) a.hidden=true;
  Object.assign(o,{x:0,z:-20});
  Object.assign(m,{x:0,z:-19});
  return {s,o,m};
}
function step(s,count,hz=60) {
  for(let i=0;i<count;i++) {
    s.elapsed+=1/hz;
    finishArcade(s,1/hz);
  }
}

test('three distinct contacts, never a single swing, produce a temporary collapse at different tick rates',()=>{
  for (const hz of [30,60,120]) {
    const {s,o,m}=pair();
    s.duel.engaged=true;
    for(let i=0;i<3;i++) {
      assert.ok(request(s,o,m));
      assert.equal(request(s,o,m),false);
      step(s,.2*hz,hz);
      assert.equal(m.duel.stun,0);
      step(s,.1*hz,hz);
      assert.ok(m.duel.stun>0);
      assert.equal(m.duel.fall>0,i===2);
      assert.equal(s.duel.sounds.filter(e=>e.target===m.id).length,i+1);
      step(s,.7*hz,hz);
    }
    assert.equal(request(s,o,m),false);
    step(s,2*hz,hz);
    assert.equal(m.duel.fall,0);
    assert.equal(request(s,o,m),false,'allow the recovered marcher to escape');
    assert.equal(s.duel.player.health,100);
  }
});

test('one committed swing cannot retarget, hit through cover or survive a scene change',()=>{
  for (const evade of [
    ({m})=>{m.z+=1;}, ({m})=>{m.x+=.6;}, ({m})=>{m.level=1;},
    ({m,o})=>{m.z=2;o.z=1;}, ({m})=>{m.inTransit=true;}, ({o})=>{o.evac=true;}, ({o})=>{o.retreating=true;},
    ({s})=>{s.session.pyramidOpening.phase='districts';},
    ({s})=>{Object.assign(s.player,{x:0,z:-19.5});},
    ({s})=>{s.duel.walls.push({minX:-1,maxX:1,minY:0,maxY:2,minZ:-19.6,maxZ:-19.4,material:'wall'});}
  ]) {
    const p=pair(),{s,o,m}=p;
    assert.ok(request(s,o,m));
    step(s,8);
    evade(p);
    step(s,14);
    assert.equal(m.duel.reaction,0);
    assert.equal(s.duel.player.reaction,0);
    assert.equal(s.duel.engaged,false);
  }
});

test('observed NPC gestures respect pause, immunity, unchanged player and Career-only boundaries',()=>{
  const {s,o,m}=pair();
  s.session.config.career=false;
  assert.equal(request(s,o,m),false);
  s.session.config.career=true;
  const second=s.duel.actors.find(a=>a.unit==='shqiponjat');
  Object.assign(second,{hidden:false,x:.35,z:o.z});
  assert.ok(request(s,o,m));
  assert.ok(request(s,second,m));
  s.paused=true;
  stepObservedBatons(s,.3);
  assert.equal(o.duel.action.age,0);
  s.paused=false;
  stepObservedBatons(s,.2);
  stepObservedBatons(s,.2);
  assert.equal(m.duel.batonContact.count,1);
  assert.equal(s.duel.engaged,false);
  assert.equal(s.duel.sounds.length,0);
  assert.equal(s.duel.score,0);
  assert.equal(s.duel.player.health,100);
  const late=pair();
  assert.ok(request(late.s,late.o,late.m));
  stepObservedBatons(late.s,1);
  assert.equal(late.o.duel.action,null);
  assert.equal(late.m.duel.reaction,0);
});

test('baton cap reaches three distinct simulated heights and returns to the same rest pose',()=>{
  let rest;
  for(const [batonZone,height] of [['leg',.66],['body',1.22],['head',1.61]]) {
    const a={batonZone,age:.23,wind:.16,active:.14,follow:.15,recovery:.35};
    const f=batonFrame({},a,false);
    const cap=new Vector3(0,.506,0).applyEuler(new Euler(f.pitch,f.yaw,f.roll,'YXZ'));
    assert.ok(Math.abs(f.y+cap.y-height)<.035);
    a.age=.8;
    rest??=batonFrame({},a,false);
    assert.deepEqual(batonFrame({},a,false),rest);
  }
});
