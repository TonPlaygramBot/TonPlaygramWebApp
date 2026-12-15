import assert from 'node:assert/strict';
import test from 'node:test';
import {begin,effects,step} from '../webapp/src/games/tiranastreets-november/revolucion/campaign.mjs';
import {preset} from '../webapp/src/games/tiranastreets-november/revolucion/session.mjs';
import {stepField,noPatient} from '../webapp/src/games/tiranastreets-november/revolucion/fieldTeams.mjs';
import {tick,fixedClock} from '../webapp/src/games/tiranastreets-november/revolucion/fixedClock.mjs';

function live(count=30) {
  const s=begin(0,false,{...preset('free'),count,tension:30});
  const {field,crowd}=s.session;
  const patients=crowd.agents.filter(p=>p.side>0&&!p.helper);
  const helpers=field.helpers.map(id=>crowd.agents[id]);
  return {s,field,crowd,patients,helpers};
}

function advance(s,n=1) {
  for (let i=0;i<n;i++) {
    stepField(s,tick,effects);
    s.session.crowd.tick++;
  }
}

function constrained() {
  const visit=live();
  const {s,patients:[a,b],helpers:[first,last]}=visit;
  s.nextEffect=Infinity;
  Object.assign(first,{x:0,z:-4});
  Object.assign(last,{x:0,z:-7});
  Object.assign(a,{x:0,z:-5,injury:7});
  Object.assign(b,{x:3,z:-4,injury:7});
  s.duel.walls.push({minX:1.5,maxX:1.5,minY:0,maxY:3,minZ:-6,maxZ:-5,material:'wall'});
  return visit;
}

test('both volunteers walk to reachable neighbours and finish once on the active Free Protest clock',()=>{
  function replay(hz) {
    const {s,patients:[a,b],helpers:[first,last],field,crowd}=constrained();
    const simulate=fixedClock(), completions=[];
    for (let i=0;i<4*hz;i++) simulate(1/hz,dt=>{
      step(s,{x:0,y:0},dt);
      if (crowd.tick===1) {
        assert.equal(a.assigned,last.id);
        assert.equal(b.assigned,first.id);
        assert.equal(a.help+b.help,0);
      }
      if (field.assisted>completions.length) completions.push(crowd.tick);
    });
    assert.equal(field.assisted,2);
    assert.equal(first.patient,noPatient);
    assert.equal(last.patient,noPatient);
    assert.equal(a.injury+b.injury,0);
    return completions;
  }
  assert.deepEqual(replay(30),replay(120));
});

test('a moving wave still assigns both reachable visits without stopping the walkers',()=>{
  const {s,patients:[a,b],helpers:[first,last]}=constrained();
  s.session.director.event='disperse';
  advance(s);
  assert.equal(a.assigned,last.id);
  assert.equal(b.assigned,first.id);
  last.z=-6;
  first.x=2;
  advance(s);
  assert.ok(a.help>0 && b.help>0 && !a.receiving && !b.receiving);
});

test('a recovering or withdrawing helper leaves the visit to an available teammate',()=>{
  const {s,patients:[p],helpers:[first,last]}=live();
  Object.assign(first,{x:-.8,z:-5});
  Object.assign(last,{x:1.2,z:-5});
  Object.assign(p,{x:0,z:-5,injury:6});
  first.condition.remaining=1;
  last.duel.withdraw=1;
  advance(s,6);
  assert.equal(p.assigned,-1);
  last.duel.withdraw=0;
  advance(s);
  assert.equal(p.assigned,last.id);
});

test('shorter total routes win while ongoing treatment survives a change in volunteer distances',()=>{
  const {s,patients:[a,b],helpers:[first,last]}=live();
  Object.assign(first,{x:0,z:-4});
  Object.assign(last,{x:-1.2,z:-4});
  Object.assign(a,{x:-.2,z:-4,injury:7});
  Object.assign(b,{x:1,z:-4,injury:7});
  advance(s,6);
  assert.equal(a.assigned,last.id);
  assert.equal(b.assigned,first.id);
  first.x=-.1;
  last.x=.8;
  advance(s);
  assert.equal(a.assigned,last.id);
  assert.equal(b.assigned,first.id);
  assert.ok(a.help>6*tick && b.help>6*tick);
});

test('blocked elevated visit is reassigned on the same dispatch with fresh progress',()=>{
  const {s,patients:[p],helpers:[first,last]}=live();
  Object.assign(first,{x:-.8,z:-5,level:2});
  Object.assign(last,{x:1.2,z:-5,level:2});
  Object.assign(p,{x:0,z:-5,level:2,injury:6});
  const wall={minX:-.4,maxX:-.4,minY:0,maxY:1.5,minZ:-6,maxZ:-4,material:'wall'};
  s.duel.walls.push(wall);
  advance(s,6);
  assert.equal(p.assigned,first.id);
  assert.ok(p.help>tick);
  wall.minY=2;
  wall.maxY=4;
  advance(s);
  assert.equal(p.assigned,last.id);
  assert.equal(first.patient,noPatient);
  assert.equal(p.help,tick);
});

test('four available helpers give the player priority without double booking a patient',()=>{
  const {s,patients,helpers,field}=live(100);
  for (const h of helpers) Object.assign(h,{x:0,z:-4});
  for (const p of patients.slice(0,4)) Object.assign(p,{x:.5,z:-4,injury:6});
  field.player.injury=6;
  advance(s);
  const booked=helpers.map(h=>h.patient);
  assert.equal(new Set(booked).size,4);
  assert.ok(booked.includes(-1) && !booked.includes(noPatient));
  assert.equal(patients.filter(p=>p.assigned!==-1).length,3);
  assert.equal(field.player.assigned,helpers.find(h=>h.patient===-1).id);
});
