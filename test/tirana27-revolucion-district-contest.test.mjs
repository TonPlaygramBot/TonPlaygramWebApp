import {test} from 'node:test';
import assert from 'node:assert/strict';
import {begin, step, joinTour} from '../webapp/src/games/tiranastreets-november/revolucion/campaign.mjs';
import {preset} from '../webapp/src/games/tiranastreets-november/revolucion/session.mjs';
import {scoreTour,continueTour,walkOut,cityReadings} from '../webapp/src/games/tiranastreets-november/revolucion/cityTour.mjs';
import {districts,toLocal} from '../webapp/src/games/tiranastreets-november/revolucion/cityWalk.mjs';
import {fixedClock,tick} from '../webapp/src/games/tiranastreets-november/revolucion/fixedClock.mjs';

const free=(count=60)=>begin(0,false,{...preset('free'),count});
const idle={x:0,y:0};
function visit(s,district) {
  assert.equal(walkOut(s,district),true);
  const p=toLocal(s.tour.district,districts[district]);
  Object.assign(s.player,p);
  assert.equal(joinTour(s),true);
  assert.equal(s.tour.district,district);
}

test('the first four distinct victories settle the city, keep the same tour, and do not repeat',()=>{
  const s=free(), t=s.tour;
  for(const id of [0,3,4,6]) {
    if(id) visit(s,id);
    s.session.rounds=2;
    step(s,idle,tick);
    assert.equal(s.outcome,id===6?'win':'');
    assert.equal(t.contest.zones[id].owner,'marchers');
    scoreTour(s,tick);
  }
  assert.deepEqual(t.completed,[0,3,4,6]);
  assert.equal(t.contest.winner,'marchers');
  assert.equal(s.events.filter(e=>e==='win').length,1);
  const time=s.elapsed;
  step(s,idle,tick);
  assert.equal(s.elapsed,time);
  assert.ok(continueTour(s));
  assert.equal(continueTour(s),false);
  visit(s,2);
  s.duel.score=5;
  step(s,idle,tick);
  assert.equal(s.outcome,'');
  assert.equal(s.tour,t);
  assert.equal(s.events.filter(e=>e==='win').length,0);
  assert.ok(cityReadings(s).contest.acknowledged);
  assert.equal(free().tour.contest.winner,'');
});

test('exhaustion counts once per district, never awards both sides, and can give police the city',()=>{
  const s=free();
  for(const id of [0,1,2,3]) {
    if(id) visit(s,id);
    s.duel.player.health=0;
    s.duel.player.fall=.6;
    step(s,idle,tick);
    s.duel.player.health=90;
    s.session.rounds=2;
    scoreTour(s);
  }
  assert.equal(s.outcome,'dispersed');
  assert.equal(s.tour.contest.winner,'police');
  assert.deepEqual(s.tour.completed,[]);
  assert.deepEqual(cityReadings(s).contest.police,[0,1,2,3]);
  assert.equal(continueTour(s),true);
  step(s,idle,tick);
  assert.equal(s.outcome,'');
});

test('arrest on a contested street permits a walk to the next gathering without a fresh game',()=>{
  const s=free();
  s.outcome='arrested';
  s.contact.risk=1;
  scoreTour(s,tick);
  assert.deepEqual(s.tour.contest.police,[0]);
  assert.ok(continueTour(s));
  assert.ok(s.tour.walking);
  assert.equal(s.contact.risk,0);
  assert.equal(s.outcome,'');
  visit(s,3);
  assert.deepEqual(s.tour.contest.police,[0]);
});

test('local control reacts symmetrically to withdrawals, independently of faction sizes and display rate',()=>{
  for(const count of [30,60,100]) for(const sign of [-1,1]) for(const hz of [30,60,120]) {
    const s=free(count),clock=fixedClock(),zone=s.tour.contest.zones[0];
    const u=s.session;
    u.near=true;
    for(const a of u.crowd.agents) {
      a.morale=a.resolve=100;
      a.relocating=a.side===sign;
    }
    for(let f=0;f<3*hz;f++) clock(1/hz,dt=>scoreTour(s,dt));
    assert.equal(zone.owner,sign<0?'marchers':'police');
    assert.equal(zone.reason,'control');
    assert.equal(zone.lead,-sign);
  }
});

test('spectator, idle observers and dormant districts cannot earn territory. Sandbox keeps its own rules',()=>{
  const s=free();
  for(const a of s.duel.actors) if (a.side<0) a.held=true;
  for(let i=0;i<360;i++) scoreTour(s,tick);
  assert.equal(s.tour.contest.zones[0].lead,0);
  s.session.near=true;
  s.session.camera.kind='spectator';
  for(let i=0;i<360;i++) scoreTour(s,tick);
  assert.equal(s.tour.contest.zones[0].lead,0);
  s.session.camera.kind='first';
  scoreTour(s,tick);
  const partial=s.tour.contest.zones[0].lead;
  assert.ok(partial>0);
  visit(s,4);
  for(let i=0;i<8;i++)step(s,idle,tick);
  assert.equal(s.tour.contest.zones[0].lead,partial);
  visit(s,0);
  assert.equal(s.tour.contest.zones[0].lead,partial);
  const sandbox=begin(0,false,preset('sandbox'));
  assert.equal(sandbox.tour.contest,null);
  assert.equal(begin(0).tour,null);
});

for(const side of [-1,1]) test('an injured actor withdraws and joins nearby allies on side '+side,()=>{
  const s=free();
  const a=s.duel.actors.find(p=>p.side===side && !p.helper && !p.baySide);
  const before={x:a.x,z:a.z};
  a.duel.health=30;
  step(s,idle,tick);
  assert.equal(a.relocating,true);
  assert.equal(a.surge,0);
  assert.equal(a.dispersing,true);
  let found=false;
  for(let i=0;i<435 && a.relocating;i++){
    step(s,idle,tick);
    if(a.companion>=0){
      const b=s.duel.actors[a.companion];
      assert.notEqual(a,b);
      assert.equal(b.side,a.side);
      found=true;
    }
  }
  assert.ok(found);
  assert.ok(Math.hypot(a.x-before.x,a.z-before.z)>.5);
  assert.equal(a.relocating,false);
  assert.ok(a.regroupRest>0);
  assert.ok(a.duel.health>=48 && a.duel.health<100);
});

test('a last arrest announces the result only once, even if Turi is arrested again',()=>{
  const s=free();
  for (let i=0;i<5;i++) {
    if(i) visit(s,i);
    s.outcome='arrested';
    scoreTour(s,tick);
    const board=cityReadings(s).contest;
    assert.equal(board.winner,i>=3?'police':'');
    assert.equal(board.acknowledged,i>3);
    assert.equal(continueTour(s),true);
  }
});

test('exhaustion precedes passive recovery and a single fall cannot cost two streets',()=>{
  const s=free();
  s.resolve=0;
  step(s,idle,tick);
  assert.deepEqual(s.tour.contest.police,[0]);
  assert.ok(s.resolve>0);
  visit(s,3);
  s.duel.player.health=0;
  s.duel.player.fall=.75;
  step(s,idle,tick);
  visit(s,2);
  step(s,idle,tick);
  assert.ok(s.duel.player.health>0);
  assert.deepEqual(s.tour.contest.police,[0,3]);
});

test('both sides pay once on a contact stumble and leave the encounter to recover',()=>{
  const s=free(30);
  const pair=[-1,1].map(side=>s.duel.actors.find(a=>a.side===side && !a.helper && !a.baySide));
  for(const a of pair){
    Object.assign(a,{x:0,z:-8+a.side*.18,vx:0,vz:-a.side*2,balance:1,stamina:65});
    a.duel.health=42;
  }
  step(s,idle,tick);
  for(const a of pair){
    assert.equal(a.state,'stumble');
    assert.equal(a.duel.health,32);
  }
  for(let i=0;i<12;i++)step(s,idle,tick);
  for(const a of pair){
    assert.ok(a.relocating);
    assert.equal(a.duel.health,32);
  }
});

test('a depleted group can concede a zone on the full fixed clock without calls or tags',()=>{
  for (const side of [-1,1]) {
    const s=free(30);
    const u=s.session;
    Object.assign(s.player,{x:u.director.focus.x,z:u.director.focus.z});
    for (const a of s.duel.actors) if(a.side===side) a.duel.health=25;
    for(let i=0;i<176;i++) step(s,idle,tick);
    assert.equal(u.rounds,0);
    assert.equal(s.duel.score,0);
    assert.equal(s.tour.contest.zones[0].reason,'control');
    assert.equal(s.tour.contest.zones[0].owner,side<0?'marchers':'police');
  }
});
