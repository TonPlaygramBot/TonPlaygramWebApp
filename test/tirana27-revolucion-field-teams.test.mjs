import assert from 'node:assert/strict';
import { test } from 'node:test';
import { begin, effects, step } from '../webapp/src/games/tiranastreets-november/revolucion/campaign.mjs';
import { preset } from '../webapp/src/games/tiranastreets-november/revolucion/session.mjs';
import { aidLabel, noPatient, stepField } from '../webapp/src/games/tiranastreets-november/revolucion/fieldTeams.mjs';
import { clearPath } from '../webapp/src/games/tiranastreets-november/revolucion/arcadePhysics.mjs';
import { keepByVan, mediaBay } from '../webapp/src/games/tiranastreets-november/revolucion/newsroom.mjs';
import { waterContact } from '../webapp/src/games/tiranastreets-november/revolucion/waterCycle.mjs';
import { leaveGathering, resumeGathering } from '../webapp/src/games/tiranastreets-november/revolucion/districtLife.mjs';

const live=(count=30)=>begin(0,false,{...preset('free'),count});
const dt=1/60;
const idle={x:0,y:0};
function advance(s,n) {
  for (let i=0;i<n;i++) {
    stepField(s,dt,effects);
    s.session.crowd.tick++;
  }
}

test('the crew has its own identity, volunteers use existing marcher slots, and old modes remain isolated',()=>{
  for (const [size,expected] of [[30,2],[60,3],[100,4]]) {
    const {session:{crowd,field}}=live(size);
    assert.equal(crowd.agents.length,size);
    assert.equal(field.press.crew.length,3);
    assert.equal(new Set(field.helpers).size,expected);
    for (const a of crowd.agents) {
      assert.equal(a.helper,field.helpers.includes(a.id));
      if (a.helper) assert.equal(a.faction,'marcher');
    }
    assert.deepEqual(live(size).session.field.helpers,field.helpers);
  }
  assert.equal(begin(0,false,preset('sandbox')).session.field,null);
  assert.ok(!begin(0).session);
});

test('one volunteer waits for retreat, continuous contact, then one capped recovery with no replay',()=>{
  const s=live(),{field:f,crowd}=s.session,p=f.player;
  s.resolve=92;
  s.stamina=54;
  for (const id of f.helpers) Object.assign(crowd.agents[id],{x:1,z:-2});
  s.slip.age=.2;
  advance(s,7);
  assert.equal(p.injury>0,true);
  assert.match(aidLabel(s),/ekuilibrin/);
  s.slip.age=-1;
  advance(s,12);
  assert.ok(p.retreat);
  assert.match(aidLabel(s),/Largohu/);
  assert.equal(crowd.agents.filter(a=>a.patient===-1).length,1);
  s.player.z=-2;
  advance(s,40);
  assert.equal(p.retreat,false);
  assert.ok(p.help>.5);
  assert.match(aidLabel(s),/%/);
  s.player.vx=2;
  advance(s,1);
  assert.equal(p.help,0);
  s.player.vx=0;
  advance(s,66);
  assert.equal(f.assisted,0);
  advance(s,10);
  assert.equal(f.assisted,1);
  assert.equal(p.assigned,-1);
  assert.equal(p.injury,0);
  assert.equal(s.stamina,76);
  assert.equal(s.resolve,100);
  assert.match(aidLabel(s),/Ndihma/);
  advance(s,100);
  assert.equal(f.assisted,1);
  assert.equal(s.events.filter(e=>e==='pickup').length,1);
});

test('eye irritation, blocked assistance, level checks, reassignment and timed recovery',()=>{
  const s=live(),{field:f,crowd}=s.session;
  const h=crowd.agents[f.helpers[0]],other=crowd.agents[f.helpers[1]];
  const p=crowd.agents.find(a=>a.side>0&&!a.helper);
  Object.assign(p,{x:-.5,z:-4});
  for (const a of crowd.agents) if (a!==p) a.immune=1;
  Object.assign(h,{x:.5,z:-4});
  Object.assign(other,{x:1,z:-4,level:2});
  Object.assign(s.duel.light,{phase:'cloud',x:p.x,y:.22,z:p.z});
  s.duel.walls.push({minX:0,maxX:0,minY:0,maxY:3,minZ:-5,maxZ:-3,material:'wall'});
  advance(s,30);
  assert.ok(p.eyeSting);
  assert.equal(p.assigned,-1);
  s.duel.walls.length=0;
  s.duel.light.phase='idle';
  advance(s,9);
  assert.equal(p.assigned,h.id);
  h.state='stumble';
  other.level=0;
  advance(s,10);
  assert.equal(h.patient,noPatient);
  assert.equal(p.assigned,other.id);
  other.held=true;
  advance(s,340);
  assert.equal(p.eyeSting,0);
  assert.equal(p.assigned,-1);
});

test('the press van is solid scenery and the camera crew follows the most recent event',()=>{
  const s=live(),press=s.session.field.press;
  const p={x:mediaBay.x,z:mediaBay.z};
  assert.equal(clearPath(s,{x:5,z:p.z},p),false);
  keepByVan(p);
  assert.ok(p.x<mediaBay.x-mediaBay.halfWidth);
  s.duel.effects.push({age:.07,result:'hit',x:2.8,z:-8});
  advance(s,1);
  assert.equal(press.story,'contact');
  assert.deepEqual(press.focus,{x:2.8,z:-8});
  const prev=structuredClone(press);
  stepField(s,0,effects);
  assert.deepEqual(press,prev);
});

test('reporter and sideline camera can miss a take, slip once and return after the patch ends',()=>{
  for (const index of [0,2]) {
    const s=live(),op=s.session.field.press.crew[index];
    s.hazards.push({type:'water',age:.1,x:op.x,z:op.z});
    advance(s,15);
    assert.equal(op.falls,1);
    assert.ok(op.wet && op.injury && !op.filming);
    s.hazards.length=0;
    advance(s,580);
    assert.ok(!op.wet && !op.injury && op.filmTime>0 && op.filming);
    assert.equal(op.falls,1);
  }
});

test('on the live clock, a scheduled wave splits the crowd and interrupts filming before assistance',()=>{
  const s=live(),{field:f,crowd}=s.session;
  const [reporter,left,right]=f.press.crew;
  let moved=false,interrupted=false,footage=0,helping=false,fringe=false;
  for(let i=0;i<960;i++){
    // Pressure advances before the press moves. Check the new foam at
    // the previous camera position, before the slip pushes it away.
    const {x,z,filming}=left;
    step(s,idle,dt);
    const wave=s.hazards.find(h=>h.type==='water' && !h.fixed);
    if (wave) moved ||= crowd.agents.some(a=>a.divert>0);
    if (wave && !interrupted && waterContact({x,z},wave,effects.water)==='slip') {
      assert.ok(filming && left.slipAge>=0 && !left.filming);
      interrupted=true;
      footage=left.filmTime;
    }
    fringe ||= reporter.wet>0 && reporter.filming;
    if (interrupted) helping ||= crowd.agents.some(a=>a.helper && a.id===left.assigned && a.aiding>0);
  }
  assert.ok(moved,'the crowd diverted during the wave');
  assert.ok(interrupted,'the moving foam reached the left camera');
  assert.ok(helping,'a volunteer assisted the same crew member');
  assert.ok(f.assisted>0);
  assert.equal(left.falls,1);
  assert.ok(left.filming && left.filmTime>footage);
  assert.ok(fringe && reporter.falls===0 && reporter.filming);
  assert.ok(reporter.filmTime>0 && right.filmTime>0);
});

test('leaving a district releases live patients and preserves the local story, restart starts fresh',()=>{
  const s=live(),{field:f,crowd}=s.session;
  s.slip.age=.1;
  advance(s,10);
  f.assisted=3;
  f.press.crew[1].filmTime=9;
  leaveGathering(s);
  const next=live();
  resumeGathering(next,s.tour.life.records[s.tour.district]);
  assert.equal(next.session.field.assisted,3);
  assert.equal(next.session.field.press.crew[1].filmTime,9);
  assert.equal(next.session.field.player.injury,0);
  assert.ok(crowd.agents.every(a=>a.patient===noPatient && a.assigned===-1));
  assert.equal(live().session.field.assisted,0);
});
