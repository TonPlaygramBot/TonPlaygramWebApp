import assert from 'node:assert/strict';
import test from 'node:test';
import { Group } from '../webapp/node_modules/three/build/three.module.js';
import { begin, distance, step } from '../webapp/src/games/tiranastreets-november/revolucion/campaign.mjs';
import { tick } from '../webapp/src/games/tiranastreets-november/revolucion/fixedClock.mjs';
import { crowdSizes, preset } from '../webapp/src/games/tiranastreets-november/revolucion/session.mjs';
import { starFade, starSprint, starStatus, stepStarMist } from '../webapp/src/games/tiranastreets-november/revolucion/starMist.mjs';
import { createStarMist } from '../webapp/src/games/tiranastreets-november/revolucion/starMistView.ts';

const start = (mode = 'free', options = {}) => begin(0, false, { ...preset(mode), ...options });
const idle = { x: 0, y: 0, action: false, sprint: false };
function visit(s, { x, z }) {
  Object.assign(s.player, {x, z, vx: 0, vz: 0});
  step(s, idle, tick);
}

test('the glove belongs to live Turi, separate from Story, bonus and worn protection', () => {
  for (const s of [begin(0), begin(0,true)]) {
    assert.equal(s.starMist,null);
    assert.equal(starStatus(s),'');
  }
  for (const s of [start(), start('sandbox'), start('sandbox',{practice:'panel'}),
    start('free',{mode:'police'}), start('sandbox',{police:true})]) {
    const {glove, stars} = s.starMist;
    visit(s,stars[0]);
    assert.equal(s.boost,0);
    assert.equal(stars[0].cleared,-1);
    visit(s,glove);
    assert.ok(glove.taken);
    assert.equal(s.gearPickups.length,5);
    assert.ok(s.gearPickups.every(p => !p.taken));
    assert.ok(!s.cheer.taken);
    assert.equal(s.session.item.phase,'loose');
    assert.match(s.gearNotice,/Clear the mist/);
    visit(s,glove);
    assert.equal(s.events.filter(e => e === 'pickup').length,1);
  }
});

test('star hints rotate with the view, and spectators and zero ticks cannot claim a pickup', () => {
  const s = start('sandbox');
  const {glove,stars} = s.starMist;
  const view = s.session.camera;
  assert.match(starStatus(s),/Glove.*↗/);
  view.yaw = Math.PI / 2;
  assert.match(starStatus(s),/Glove.*↖/);
  view.kind = 'spectator';
  visit(s,glove);
  assert.equal(glove.taken,false);
  assert.equal(starStatus(s),'');
  view.kind = 'first';
  const paused = structuredClone(s.starMist);
  stepStarMist(s,0);
  assert.deepEqual(s.starMist,paused);
  visit(s,glove);
  assert.match(starStatus(s),/Mjegull 0\/3/);
  view.kind = 'spectator';
  visit(s,stars[0]);
  assert.equal(s.starMist.score,0);
  assert.equal(s.boost,0);
});

test('each star clears once in any order, adds free sprint and resets on a new attempt', () => {
  const s = start();
  const {glove,stars} = s.starMist;
  visit(s,glove);
  s.boost = 1;
  for (const star of [stars[2],stars[0],stars[1]]) {
    const before = s.boost;
    visit(s,star);
    assert.equal(star.cleared,s.elapsed);
    assert.equal(s.boost, before - tick + starSprint);
    const freeze = structuredClone(star);
    visit(s,star);
    assert.deepEqual(star,freeze);
  }
  assert.equal(s.starMist.score,3);
  assert.match(starStatus(s),/3\/3.*clear/);
  assert.equal(s.events.filter(e => e === 'pickup').length,4);
  const fresh = start();
  assert.equal(fresh.starMist.score,0);
  assert.ok(!fresh.starMist.glove.taken);
  assert.equal(fresh.boost,0);
});

test('a local break uses the crowd FSM, recovers naturally and leaves the event director intact', () => {
  const s = start(), {agents} = s.session.crowd;
  visit(s,s.starMist.glove);
  const event = s.session.director.event;
  visit(s,s.starMist.stars[0]);
  const near = agents.filter(a => a.starBreak > 0);
  assert.ok(near.length && near.length < agents.length);
  assert.ok(agents.every(a => distance(a,s.starMist.stars[0]) <= 3.8 || !a.starBreak));
  for (let i = 0; i < 8; i++) step(s,idle,tick);
  assert.ok(near.every(a => a.dispersing));
  assert.ok(near.some(a => a.state === 'disperse'));
  assert.equal(s.session.director.event,event);
  for (let i = 0; i < 120; i++) step(s,idle,tick);
  assert.ok(near.every(a => !a.starBreak));
  assert.ok(near.some(a => !a.dispersing));
});

test('Turi can reach the glove and all three drifting stars on foot as the square fills', () => {
  for (const count of crowdSizes) {
    const s = start('sandbox',{count});
    const {glove,stars} = s.starMist;
    for (const p of [glove,...stars]) {
      for (let i = 0; i < 240 && !(p.taken || p.cleared >= 0); i++) {
        const gap = Math.max(1,distance(s.player,p));
        step(s,{...idle, sprint:true, x:(p.x-s.player.x)/gap, y:(s.player.z-p.z)/gap},tick);
      }
    }
    assert.ok(glove.taken);
    assert.equal(s.starMist.score,3,count + ' NPCs');
  }
});

test('drift is seed-repeatable, rendering reuses the street pool and hides expired or inactive effects', () => {
  const scene = new Group(), draw = createStarMist(scene);
  const s = start(), replay = start(), other = start('free',{seed:8});
  for (const state of [s,replay,other]) step(state,idle,tick);
  assert.deepEqual(s.starMist.stars,replay.starMist.stars);
  assert.notEqual(s.starMist.stars[0].x,other.starMist.stars[0].x);
  draw(begin(0),false,false);
  const root = scene.children[0];
  assert.ok(!root.visible && !root.children.length);
  draw(s,false,false);
  const pool = [...root.children], snapshot = structuredClone(s.starMist);
  assert.equal(pool.length,5);
  assert.equal(pool[4].visible,false);
  assert.ok(root.getObjectByName('Builder’s glove').geometry.attributes.color.count > 0);
  draw(s,true,false);
  assert.deepEqual(s.starMist,snapshot);
  visit(s,s.starMist.glove);
  visit(s,s.starMist.stars[0]);
  draw(s,false,false);
  assert.ok(!pool[0].visible && pool[1].visible);
  for (let i = 0; i <= starFade/tick; i++) step(s,idle,tick);
  draw(s,true,false);
  assert.ok(!pool[1].visible && pool[2].visible);
  assert.ok(pool.every((mesh,i) => mesh === root.children[i]));
  s.tour.walking = true;
  draw(s,true,false);
  assert.equal(root.visible,false);
  assert.equal(starStatus(s),'');
  draw(replay,false,true);
  assert.equal(root.visible,false);
  draw(replay,false,false);
  assert.ok(pool.slice(0,4).every(mesh => mesh.visible));
  assert.equal(pool[4].visible,false);
  Object.assign(replay.duel.light,{phase:'cloud',x:1,z:2,y:.78});
  draw(replay,true,false);
  assert.equal(pool[4].visible,true);
  assert.deepEqual(pool[4].position.toArray(),[1,.78,2]);
  replay.duel.light.phase='idle';
  draw(replay,false,false);
  assert.equal(pool[4].visible,false);
});
