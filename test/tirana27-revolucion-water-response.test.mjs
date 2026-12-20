import assert from 'node:assert/strict';
import test from 'node:test';
import {begin,step} from '../webapp/src/games/tiranastreets-november/revolucion/campaign.mjs';
import {preset} from '../webapp/src/games/tiranastreets-november/revolucion/session.mjs';
import {tick} from '../webapp/src/games/tiranastreets-november/revolucion/fixedClock.mjs';
import {nearbyWave,waveNotice} from '../webapp/src/games/tiranastreets-november/revolucion/waveCue.mjs';
import {markStreet,statusLabel} from '../webapp/src/games/tiranastreets-november/revolucion/streetStatus.mjs';
import {moveTrucks,serviceSeconds} from '../webapp/src/games/tiranastreets-november/revolucion/waterCycle.mjs';
import {joinDistrict,walkOut} from '../webapp/src/games/tiranastreets-november/revolucion/cityTour.mjs';

const idle={x:0,y:0};
function game(range) {
  const s=begin(0,false,preset('free'));
  s.gearPickups=[];
  const t=s.trucks[1];
  if (range) {
    // With the two cabs together the opposite side is closer beyond
    // the centreline. Isolate the white source for its range checks.
    s.trucks[0].visible=false;
    Object.assign(s.player,{x:t.x-range,z:t.z});
  }
  return s;
}
function advance(s,frames,input=idle) {
  for (let i=0;i<frames;i++) step(s,input,tick);
}
// Place the wall across the actual bay in the starting district.
const bayZ=game().trucks[1].z;
const wall={minX:5,maxX:6,minY:0,maxY:4,minZ:bayZ-2,maxZ:bayZ+2,material:'glass'};

test('the meeting ring allows a call but does not shield a new attack',()=>{
  const s=begin(0,false,{...preset('free'),district:1});
  advance(s,1);
  Object.assign(s.player,{...s.session.target,vx:0,vz:0});
  assert.equal(nearbyWave(s),undefined);
  s.session.pushTime=.3;
  assert.equal(nearbyWave(s).truck,s.trucks[0]);
  s.session.pushTime=0;
  s.duel.player.action={kind:'chalk',phase:'active'};
  assert.equal(nearbyWave(s).truck,s.trucks[0]);
});

test('where the two marked areas overlap only the closest visible truck starts a wave',()=>{
  const s=game(9);
  const [black,white]=s.trucks;
  assert.equal(nearbyWave(s).truck,white);
  black.visible=true;
  assert.equal(nearbyWave(s).truck,black);
  advance(s,110);
  assert.equal(s.hazards.filter(h=>h.type==='water').length,1);
  assert.equal(s.hazards[0].source,black.model);
  assert.ok(black.water<1 && white.water===1);
  assert.ok(s.player.vx>0);
});

test('the moving line yields only pending water over a close encounter, never an active stream',()=>{
  // The forward cabs warn sooner. Sprint to the row while the cue is
  // still pending, then place its patch over the pair to test the overlap.
  const s=begin(0,false,{...preset('free'),seed:9});
  for (let i=0;i<300 && !s.contact.risk;i++) step(s,{x:0,y:1,sprint:true},tick);
  assert.ok(s.contact.risk && s.contact.ownerId>=0);
  const h=s.hazards.find(h=>h.type==='water');
  assert.ok(h.fixed && h.age<0);
  h.z=s.player.z;
  const far=structuredClone(s), flowing=structuredClone(s);
  far.hazards.find(h=>h.type==='water').x=-6;
  flowing.hazards.find(h=>h.type==='water').age=.1;
  advance(s,1);
  assert.ok(!s.hazards.some(h=>h.type==='water'));
  assert.equal(waveNotice(s),'');
  assert.equal(s.trucks.find(t=>t.model===h.source).water,1);
  advance(far,1);
  assert.ok(far.hazards.some(h=>h.type==='water' && h.age<0));
  advance(flowing,1);
  assert.ok(flowing.hazards.some(h=>h.type==='water' && h.hit));
  assert.ok(flowing.trucks.find(t=>t.model===h.source).water<1);
});

test('one fixed 1.8 s warning gives Turi time to step out of the foam',()=>{
  const s=game(7.5);
  advance(s,1);
  const h=s.hazards[0];
  const {x,z}=s.player;
  assert.ok(h.fixed);
  assert.match(waveNotice(s),/Valë uji · 1.8 s/);
  assert.equal(s.trucks[1].water,1);
  advance(s,75,{x:0,y:-1});
  advance(s,42);
  assert.equal(h.x,x);
  assert.equal(h.z,z);
  assert.ok(h.age>0 && s.trucks[1].water<1);
  assert.equal(h.hit,false);
  assert.equal(s.duel.player.health,100);
  assert.equal(s.tour.care.load,0);
  assert.equal(s.slip.age,-1);
});

test('a visible foam contact scales by range, spends armour once and pushes away from its own source',()=>{
  for (const [range,cost,vest] of [[4,38,0],[5,38,10],[7.5,31,0],[10,24,0]]) {
    const s=game(range), p=s.duel.player;
    // The doors are level with FNSH. Keep this a measured distance test
    // without a shoulder pushing Turi across a damage threshold.
    for (const a of s.duel.actors) a.hidden=true;
    advance(s,107);
    assert.equal(p.health,100);
    assert.equal(s.tour.care.load,0);
    // Isolate the remaining vest at impact from earlier crowd contact.
    s.armor=p.armor=vest;
    advance(s,3);
    const {x,z,vx,vz}=s.player, t=s.trucks[1];
    assert.ok(vx*(x-t.x)+vz*(z-t.z)>0);
    assert.equal(s.armor,0);
    assert.equal(p.health,100-cost+vest);
    assert.equal(s.tour.care.source,'water');
    assert.ok(s.tour.care.load>.7 && s.session.field.player.injury>9);
    assert.ok(s.slip.age>=0);
    advance(s,35);
    assert.equal(p.health,100-cost+vest);
    assert.equal(s.events.filter(e=>e==='splash').length,1);
    assert.equal(s.hazards.length,1);
  }
});

test('range, cover, observers, a missing source and leaving the core all prevent injury',()=>{
  for (const edit of [
    s=>s.player.x=s.trucks[1].x-10.01,
    s=>s.duel.walls.push(wall),
    s=>s.session.camera.kind='spectator',
    s=>s.trucks[1].visible=false,
    s=>s.player.z+=1.3
  ]) {
    const s=game(9);
    advance(s,1);
    const h=s.hazards[0];
    edit(s);
    h.age=-.001;
    advance(s,1);
    assert.equal(h.hit,false);
    assert.equal(s.duel.player.health,100);
    assert.equal(s.slip.age,-1);
    assert.equal(s.tour.care.load,0);
  }
  assert.equal(nearbyWave(game(10.01)),undefined);
  const blocked=game(7);
  blocked.duel.walls.push(wall);
  assert.equal(nearbyWave(blocked),undefined);
});

test('an advancing marcher draws a warning, then only exposed marchers inside the patch fall once',()=>{
  const s=game(), t=s.trucks[1];
  const [a,b]=s.duel.actors.filter(a=>a.side>0 && !a.helper);
  const officer=s.duel.actors.find(a=>a.side<0);
  const spot={x:t.x-6,z:t.z};
  Object.assign(a,spot);
  assert.equal(nearbyWave(s),undefined);
  a.surge=1;
  advance(s,1);
  const h=s.hazards[0];
  assert.equal(h.source,t.model);
  assert.equal(h.x,spot.x);
  assert.equal(a.duel.health,100);
  h.age=-.001;
  Object.assign(a,spot);
  Object.assign(b,spot,{x:spot.x-1});
  Object.assign(officer,spot,{x:spot.x+1});
  advance(s,1);
  assert.deepEqual([...h.struck].sort(),[a.id,b.id].sort());
  assert.equal(a.duel.health,65);
  assert.equal(b.duel.health,68);
  assert.equal(a.condition.source,'water');
  assert.ok(a.injury>0 && a.slipAge===0 && a.vx<0);
  assert.equal(officer.slipAge,-1);
  assert.equal(s.duel.player.health,100);
  a.slipAge=-1;
  Object.assign(a,spot);
  advance(s,1);
  assert.equal(a.duel.health,65);
});

test('only distinct direct player Flakas count on one truck across re-entry and service',()=>{
  const s=game();
  const shot=(id,vehicle=1,action={},material='metal')=>markStreet(s,
    {id,kind:'flare',author:-1,...action},{vehicle,material});
  const author=s.duel.actors.find(a=>a.side>0).id;
  for (const id of [1,2,3,3,1,4]) shot(id);
  shot(5,0);
  shot(6,1,{author,group:true,round:6});
  shot(7,1,{author});
  shot(8,1,{},'wall');
  shot(9,1,{resolved:true});
  assert.equal(statusLabel(s,{vehicle:1}),'Ujë · Flaka 4/6');
  assert.ok(walkOut(s));
  assert.ok(joinDistrict(s,begin));
  const t=s.trucks[1];
  shot(10,1,{},'glass');
  assert.deepEqual(t.flareContacts,[1,2,3,4,10]);
  assert.equal(s.trucks[0].flareContacts.length,1);
  assert.equal(t.recovery,0);
  Object.assign(s.player,{x:t.x-7,z:t.z});
  advance(s,1);
  assert.equal(s.hazards[0].source,t.model);
  shot(11);
  assert.equal(t.energy,0);
  assert.equal(t.state,'offline');
  assert.equal(t.recovery,serviceSeconds);
  assert.equal(s.hazards.length,0);
  assert.equal(waveNotice(s),'');
  assert.equal(s.duel.score,1);
  moveTrucks([t],1);
  shot(12);
  assert.equal(t.recovery,serviceSeconds-1);
  assert.equal(t.flareContacts.length,6);
  moveTrucks([t],serviceSeconds-1);
  assert.equal(t.flareContacts.length,0);
  assert.equal(t.state,'parked');
  assert.equal(t.water,1);
  for(let id=13;id<=18;id++) shot(id);
  assert.equal(t.state,'offline');
  assert.equal(s.duel.score,1);
});
