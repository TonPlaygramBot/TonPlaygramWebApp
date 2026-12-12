import test from 'node:test';
import assert from 'node:assert/strict';
import { begin, step } from '../webapp/src/games/tiranastreets-november/revolucion/campaign.mjs';
import { preset } from '../webapp/src/games/tiranastreets-november/revolucion/session.mjs';
import { arcadeCamera, commandArcade } from '../webapp/src/games/tiranastreets-november/revolucion/arcade.mjs';
import { sweep } from '../webapp/src/games/tiranastreets-november/revolucion/arcadePhysics.mjs';
import { suspendTruck } from '../webapp/src/games/tiranastreets-november/revolucion/waterCycle.mjs';
import { moveDrone, markStreet, statusLabel, followBursts } from '../webapp/src/games/tiranastreets-november/revolucion/streetStatus.mjs';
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

test('Free Protest spends one charge per twenty-pulse display and restarts with nine',()=>{
  const s=play();
  assert.equal(s.duel.player.ammo.nova,9);
  tag(s,'nova');
  assert.equal(s.duel.player.ammo.nova,8);
  assert.ok(s.duel.player.action.pulses<20);
  advance(s,165);
  assert.equal(s.events.filter(x=>x==='novaPulse').length,20);
  assert.equal(s.duel.player.ammo.nova,8);
  assert.equal(play().duel.player.ammo.nova,9);
});

test('Free Protest vehicle meter, one attached burst, retirement and no repeated point',()=>{
  const s=play(), t=s.trucks[0];
  s.nextEffect=Infinity;
  Object.assign(t,{x:0,z:-6,yaw:0});
  assert.equal(statusLabel(s,arcadeCamera(s).center),'Ujë · 5/5');
  for(const energy of [2,0,0,0]) {
    tag(s,'flare');
    assert.equal(s.duel.last.vehicle,0);
    assert.equal(s.duel.last.result,'hit');
    assert.equal(t.energy,energy);
    assert.equal(s.duel.zones.filter(z=>z.owner===t.id).length,1);
    assert.equal(s.duel.zones[0].id,s.duel.last.id);
  }
  assert.equal(t.state,'offline');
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
  markStreet(s,{kind:'ink',author:-1},c);
  assert.equal(statusLabel(s,c),'Dron · 2/3');
  assert.equal(d.painted,false);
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
  assert.equal(lightPrompt(s),'Merr yllin');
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
