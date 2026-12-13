import assert from 'node:assert/strict';
import test from 'node:test';
import { begin, step, joinTour } from '../webapp/src/games/tiranastreets-november/revolucion/campaign.mjs';
import { preset, startSession } from '../webapp/src/games/tiranastreets-november/revolucion/session.mjs';
import { liveContact, warningTime } from '../webapp/src/games/tiranastreets-november/revolucion/contact.mjs';
import { tick } from '../webapp/src/games/tiranastreets-november/revolucion/fixedClock.mjs';

import { walkOut } from '../webapp/src/games/tiranastreets-november/revolucion/cityTour.mjs';
import { districts, toLocal } from '../webapp/src/games/tiranastreets-november/revolucion/cityWalk.mjs';

const idle = {x:0,y:0};
function closeToGroup() {
  const s = begin(0,false,{...preset('free'),district:0,count:30,tension:48});
  s.nextEffect = Infinity;
  Object.assign(s.player,{x:0,z:-8.63});
  return s;
}

function run(s,n) {
  for (let i=0; i<n; i++) step(s,idle,tick);
}

test('Free Protest preserves every FNSH identity with distinct return positions and separate city roles',()=>{
  for (const count of [30,60,100]) for (let district=0;district<7;district++) {
    const roster = mode=>startSession({...preset(mode),district,count}).crowd.agents;
    const free = roster('free'), legacy = roster('sandbox');
    assert.equal(free.some(a=>a.unit==='operacionalja'),false);
    assert.ok(legacy.some(a=>a.unit==='operacionalja'));
    const group = actors=>actors.filter(a=>a.unit==='fnsh');
    assert.deepEqual(group(free).map(a=>a.id),group(legacy).map(a=>a.id));
    const slots = new Set();
    for (const a of group(free)) slots.add(a.postX+','+a.postDepth);
    assert.equal(slots.size,group(free).length);
  }
});

test('the collective stance follows a visible member, fades on departure and creates no shared arrest',()=>{
  const s = closeToGroup();
  const {agents,barrier} = s.session.crowd;
  run(s,1);
  assert.deepEqual(agents.filter(a=>a.stance>0).map(a=>a.id),[barrier.observer]);
  run(s,32);
  assert.ok(agents.filter(a=>a.stance>.72 && a.shield>.6).length>=4);
  assert.ok(agents.every(a=>!a.stance || a.unit==='fnsh'));
  assert.equal(s.contact.ownerId,-1);
  assert.equal(s.contact.risk,0);
  const before = structuredClone(s);
  step(s,idle,0);
  assert.deepEqual(s,before);
  s.player.z = 0;
  run(s,45);
  assert.equal(barrier.observer,-1);
  assert.ok(agents.every(a=>!a.stance));
});

test('no group cue through an opaque surface and no borrowed effort from a returning member',()=>{
  const s = closeToGroup();
  const {agents,barrier} = s.session.crowd;
  s.duel.walls.push({minX:-9,maxX:9,minY:0,maxY:2,minZ:-10,maxZ:-10,material:'wall'});
  run(s,25);
  assert.equal(barrier.observer,-1);
  assert.ok(agents.every(a=>!a.stance));
  s.duel.walls.pop();
  agents[4].duel.rejoin = 2;
  run(s,24);
  assert.ok(barrier.observer>=0);
  assert.equal(agents[4].stance,0);
});

test('return to the group interrupts the pending encounter and clears its hand pose',()=>{
  const s = closeToGroup(), {agents,metrics} = s.session.crowd, a = agents[0];
  Object.assign(s.player,{x:a.x,z:a.z+.94});
  metrics.pushedId = a.id;
  liveContact(s,warningTime+.15);
  assert.equal(s.contact.ownerId,a.id);
  assert.ok(a.duel.reach>0);
  a.duel.rejoin = .6;
  liveContact(s,tick);
  assert.equal(a.duel.reach,0);
  assert.equal(s.contact.ownerId,-1);
  assert.equal(s.contact.risk,0);
});

test('streamed districts keep the same two roles before and after joining',()=>{
  const s = closeToGroup();
  assert.ok(walkOut(s,1));
  Object.assign(s.player,toLocal(0,districts[1]));
  run(s,12);
  const record = s.tour.life.records[1];
  assert.ok(record);
  assert.ok(record.crowd.agents.every(a=>a.unit!=='operacionalja'));
  if (s.tour.walking) assert.ok(joinTour(s));
  assert.equal(s.session.crowd,record.crowd);
});
