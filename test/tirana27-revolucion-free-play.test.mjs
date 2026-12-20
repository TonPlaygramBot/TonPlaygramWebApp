import test from 'node:test';
import assert from 'node:assert/strict';
import { begin, step } from '../webapp/src/games/tiranastreets-november/revolucion/campaign.mjs';
import { preset } from '../webapp/src/games/tiranastreets-november/revolucion/session.mjs';
import { arcadeCamera, commandArcade } from '../webapp/src/games/tiranastreets-november/revolucion/arcade.mjs';
import { sweep } from '../webapp/src/games/tiranastreets-november/revolucion/arcadePhysics.mjs';
import { suspendTruck } from '../webapp/src/games/tiranastreets-november/revolucion/waterCycle.mjs';
import { moveDrone, markStreet, statusLabel, followBursts, droneRestY } from '../webapp/src/games/tiranastreets-november/revolucion/streetStatus.mjs';
import { stepLight, lightPrompt } from '../webapp/src/games/tiranastreets-november/revolucion/mistLight.mjs';
import { walkOut, joinDistrict } from '../webapp/src/games/tiranastreets-november/revolucion/cityTour.mjs';
const play = () => begin(0,false,preset('free'));
const idle = {x:0,y:0};
function advance(s,n) { for (let i=0;i<n;i++) step(s,idle,1/60); }
function tag(s,kind) {
  if (s.duel.player.selected!==kind) commandArcade(s,{type:'select',kind});
  commandArcade(s,{type:'down'});
  commandArcade(s,{type:'up'});
  advance(s,90);
}

test('Free Protest spends one charge per twenty-four-pulse display and restarts with nine',()=>{
  const s=play();
  assert.equal(s.duel.player.ammo.nova,9);
  tag(s,'nova');
  assert.equal(s.duel.player.ammo.nova,8);
  assert.ok(s.duel.player.action.pulses<24);
  advance(s,165);
  assert.equal(s.events.filter(x=>x==='novaPulse').length,24);
  assert.equal(s.duel.player.ammo.nova,8);
  assert.equal(play().duel.player.ammo.nova,9);
});

test('six actual Flaka contacts spend six throws, refresh one attached burst and disable one truck',()=>{
  const s=play(), t=s.trucks[0];
  s.nextEffect=Infinity;
  // Isolate the six real projectile sweeps from the director's surge,
  // which otherwise interrupts the last throw with a water knockdown.
  s.session.director.duration=30;
  Object.assign(t,{x:0,z:-6,yaw:0});
  assert.equal(statusLabel(s,arcadeCamera(s).center),'Ujë · 5/5');
  for(let hits=1;hits<=6;hits++) {
    tag(s,'flare');
    assert.equal(s.duel.last.vehicle,0);
    assert.equal(s.duel.last.result,'hit');
    assert.equal(t.flareContacts.length,hits);
    assert.equal(t.energy,hits<6 ? 5 : 0);
    assert.equal(t.state,hits<6 ? 'parked':'offline');
    if (hits<6) assert.equal(statusLabel(s,{vehicle:0}),'Ujë · Flaka '+hits+'/6');
    assert.equal(s.duel.zones.filter(z=>z.owner===t.id).length,1);
    assert.equal(s.duel.zones[0].id,s.duel.last.id);
  }
  assert.equal(t.state,'offline');
  assert.equal(s.duel.player.ammo.flare,0);
  assert.equal(s.duel.score,1);
  assert.ok(!s.hazards.some(h=>h.source===t.model));
  advance(s,550);
  assert.equal(s.duel.zones.length,0);
});

test('moving drone uses the same clock and first-surface occlusion as the reticle',()=>{
  const s=play(), d=s.duel.drone;
  advance(s,25);
  assert.notEqual(d.x,0);
  const eye=arcadeCamera(s).eye;
  const c=sweep(s,eye,d);
  assert.ok(c.drone);
  assert.equal(statusLabel(s,c),'Dron · 3/3');
  s.duel.walls.push({minX:-8,maxX:8,minY:0,maxY:10,minZ:-2.1,maxZ:-2,material:'glass'});
  const blocked=sweep(s,eye,d);
  assert.equal(blocked.material,'glass');
  assert.ok(!blocked.drone);
  assert.equal(markStreet(s,{kind:'ink',author:-1},blocked),false);
  assert.equal(d.painted,false);
  s.duel.walls.pop();
  const before=d.x;
  s.elapsed++;
  moveDrone(s,1);
  assert.notEqual(d.x,before);
  // Legacy marks still have their original effect if restored.
  d.painted=true;
  assert.equal(statusLabel(s,c),'Dron · Me bojë');
  const copy={...d};
  s.elapsed++;
  moveDrone(s,1);
  assert.deepEqual(d,copy);
  d.painted=false;
  const fresh=sweep(s,eye,d);
  assert.ok(fresh.drone);
  assert.ok(markStreet(s,{kind:'ink',author:-1},fresh));
  assert.equal(statusLabel(s,fresh),'Dron · Po bie');
  assert.equal(d.painted,false);
  assert.equal(d.active,false);
  assert.ok(!sweep(s,eye,d)?.drone);
});

for (const kind of ['chalk','ink','nova']) test(kind+' contact retires one visible drone, with no repeated points',()=>{
  const s=play(), d=s.duel.drone;
  commandArcade(s,{type:'select',kind});
  advance(s,1);
  // Use the existing frozen legacy pose for a repeatable contact with
  // the real release, sweep, score, impact and message path.
  Object.assign(d,{painted:true,x:0,z:-8});
  s.session.camera.pitch=Math.atan2(d.y-arcadeCamera(s).eye.y,-d.z);
  const {center}=arcadeCamera(s);
  assert.ok(center.drone);
  commandArcade(s,{type:'down'});
  commandArcade(s,{type:'up'});
  for (let i=0; !s.duel.last && i<90; i++) advance(s,1);
  assert.equal(s.duel.last?.drone,true);
  assert.equal(s.duel.last.result,'hit');
  assert.equal(s.duel.message,'Dron · Po bie');
  assert.equal(d.energy,0);
  assert.equal(d.flight,'falling');
  assert.equal(s.duel.score,1);
  const atContact={...d};
  assert.equal(markStreet(s,{kind,author:-1},center),false);
  moveDrone(s,0);
  assert.deepEqual(d,atContact);
  advance(s,24);
  assert.ok(d.y<atContact.y && d.y>droneRestY);
  assert.equal(d.landedAt,-Infinity);
  assert.equal(d.x,atContact.x);
  assert.equal(d.z,atContact.z);
  advance(s,30);
  assert.equal(d.flight,'settling');
  const contactTime=d.landedAt;
  assert.ok(contactTime<=s.elapsed && contactTime>=s.elapsed-.04);
  advance(s,20);
  assert.equal(d.y,droneRestY);
  assert.equal(d.landedAt,contactTime);
  assert.equal(d.flight,'grounded');
  assert.equal(statusLabel(s,center),'Dron · Në tokë');
  const grounded={...d};
  advance(s,45);
  assert.deepEqual(d,grounded);
  assert.equal(s.duel.score,1);
});

test('district departure during descent preserves location and finishes landing on the tour clock',()=>{
  const s=play(), d=s.duel.drone;
  advance(s,12);
  assert.ok(markStreet(s,{kind:'chalk',author:-1},{drone:true}));
  advance(s,23);
  const departure={...d};
  assert.equal(walkOut(s),true);
  assert.equal(joinDistrict(s,begin),true);
  assert.deepEqual(s.duel.drone,departure);
  assert.equal(walkOut(s,1),true);
  advance(s,90);
  assert.equal(joinDistrict(s,begin),true);
  const landed=s.duel.drone;
  assert.equal(landed.flight,'grounded');
  assert.equal(landed.y,droneRestY);
  assert.equal(landed.x,departure.x);
  assert.equal(landed.z,departure.z);
  assert.equal(s.duel.score,1);
  assert.equal(play().duel.drone.flight,'hover');
});

test('a walk and immediate re-entry do not rewind a flying drone',()=>{
  const s=play();
  assert.equal(walkOut(s,1),true);
  advance(s,60);
  const visible={...s.duel.drone};
  assert.notEqual(visible.x,0);
  assert.equal(joinDistrict(s,begin),true);
  assert.deepEqual(s.duel.drone,visible);
});

test('pebble contact uses the Guri condition meter, while legacy marks survive district re-entry',()=>{
  const s=play(), t=s.trucks[0];
  s.nextEffect=Infinity;
  Object.assign(t,{x:0,z:-6,yaw:0});
  s.hazards.push({source:t.model,type:'water',age:-1.8,x:0,z:t.z,hit:false});
  tag(s,'ink');
  assert.equal(s.duel.last.pebble,true);
  assert.equal(s.duel.last.paint,undefined);
  assert.equal(t.painted,false);
  assert.equal(t.energy,3);
  assert.equal(t.state,'parked');
  assert.equal(s.hazards.length,1);
  t.painted=true;
  suspendTruck(t,s.hazards);
  assert.equal(s.hazards.length,0);
  s.duel.drone.painted=true;
  s.duel.actors[0].duel.painted=true;
  const serial=s.duel.serial;
  assert.equal(walkOut(s),true);
  assert.equal(joinDistrict(s,begin),true);
  assert.equal(s.duel.serial,serial);
  assert.ok(s.duel.actors[0].duel.painted && s.trucks[0].painted && s.duel.drone.painted);
  assert.equal(s.trucks[0].state,'offline');
  assert.ok(!play().trucks[0].painted);
});

test('one bin burst follows the visible bin, expires on removal and never affects people',()=>{
  const s=play(),d=s.duel;
  const bin={id:1,x:1,z:-2,active:true};
  d.obstacles.push(bin);
  for (const id of [3,4]) markStreet(s,{author:-1,kind:'flare',id},{obstacle:bin.id});
  assert.equal(d.zones.length,1);
  assert.equal(d.zones[0].id,4);
  assert.equal(d.zones[0].cosmetic,true);
  bin.x=3;
  followBursts(d,s.trucks);
  assert.equal(d.zones[0].x,3);
  bin.active=false;
  followBursts(d,s.trucks);
  assert.equal(d.zones[0].age,d.zones[0].life);
});

test('glove and camera-directed star use exclusive F input, then yield to the rally ball',()=>{
  const s=play(), l=s.duel.light;
  const use={...idle,use:true};
  s.session.director.event='gather';
  stepLight(s,idle,9);
  assert.equal(l.phase,'arrive');
  stepLight(s,idle,1.7);
  assert.equal(l.phase,'cloud');
  Object.assign(s.player,{x:l.x,z:l.z});
  assert.equal(lightPrompt(s),'');
  s.starMist.glove.taken=true;
  assert.equal(lightPrompt(s),'Merr kapsulën');
  assert.equal(stepLight(s,use,1/60).use,false);
  assert.equal(l.phase,'held');
  s.session.camera.yaw=Math.PI/2;
  stepLight(s,idle,1/60);
  const {x,z}=l;
  assert.equal(stepLight(s,use,1/60).use,false);
  assert.equal(l.phase,'return');
  stepLight(s,idle,.9);
  assert.equal(l.phase,'idle');
  assert.ok(l.x>x && Math.abs(l.z-z)<1e-6);
  assert.equal(s.boost,2);
  assert.equal(stepLight(s,use,.01),use);
  assert.equal(l.source,'fnsh');
  stepLight(s,idle,9);
  assert.equal(l.phase,'arrive');
  assert.equal(walkOut(s),true);
  assert.equal(l.phase,'idle');
});
