import {test} from 'node:test';
import assert from 'node:assert/strict';
import {begin,effects,step} from '../webapp/src/games/tiranastreets-november/revolucion/campaign.mjs';
import {preset} from '../webapp/src/games/tiranastreets-november/revolucion/session.mjs';
import {stepField} from '../webapp/src/games/tiranastreets-november/revolucion/fieldTeams.mjs';
import {leaveGathering,resumeGathering} from '../webapp/src/games/tiranastreets-november/revolucion/districtLife.mjs';
import {stepSupportKart} from '../webapp/src/games/tiranastreets-november/revolucion/supportKart.mjs';
import {stepLine} from '../webapp/src/games/tiranastreets-november/revolucion/supportLine.mjs';
import {moveTrucks,serviceSeconds,supplyWave,suspendTruck} from '../webapp/src/games/tiranastreets-november/revolucion/waterCycle.mjs';
import {districts,toWorld} from '../webapp/src/games/tiranastreets-november/revolucion/cityWalk.mjs';
import {kerbZ} from '../webapp/src/games/tiranastreets-november/revolucion/vanBoarding.mjs';
import {toptaniIndex,toptaniFocus} from '../webapp/src/games/tiranastreets-november/revolucion/toptani.mjs';

const dt=1/60;
const live=(district=0)=>begin(0,false,{...preset('free'),district});
function advance(s,seconds) {
  for (let i=0;i<seconds*60;i++) stepSupportKart(s,dt);
}

test('a local shuttle yields to pedestrians, walls and parked vehicles before reaching its entrance bay',()=>{
  for (const district of districts.keys()) {
    const s=live(district),{field:f,director:d}=s.session;
    d.event='march';
    d.focus.z=-41;
    stepSupportKart(s,0);
    assert.equal(f.kart,undefined);
    stepSupportKart(s,dt);
    const k=f.kart;
    assert.ok(k.phase==='arrive' && k.speed<0);
    s.player.x=k.x;
    s.player.z=k.z-1.4;
    advance(s,1);
    assert.equal(k.phase,'yield');
    assert.equal(k.speed,0);
    s.player.x=0;
    const ride=s.tour.ride;
    ride.parked[0]={...ride.parked[0],...toWorld(district,{x:k.x,z:-5.6})};
    ride.near=[0];
    advance(s,3);
    assert.equal(k.phase,'yield');
    assert.ok(k.z>-3.4);
    ride.near=[];
    // Put the wall in the path even on Toptani's shorter approach.
    s.duel.walls.push({minX:-9,maxX:0,minY:0,maxY:3,minZ:-5.25,maxZ:-5.25,material:'wall'});
    advance(s,3);
    assert.equal(k.phase,'yield');
    assert.ok(k.z>-5);
    s.duel.walls.length=0;
    advance(s,6);
    assert.equal(k.phase,'support');
    // The theatre's attendant walks in the shuttle lane, too.
    const limit=district===4 ? -4.55 : Math.max(-15,s.trucks[0].homeZ+5.5);
    if (district===4) {
      // The foremost escort is .78 m ahead of the handoff. Include
      // shoulder clearance, the kart's end and the side street itself.
      assert.ok(k.z-1.05>kerbZ(s.duel.van)+.78+.34);
      assert.ok(k.z+1.05< -2.5-.34);
    }
    assert.ok(k.z-s.trucks[0].homeZ>=5.5);
    assert.equal(k.z,limit);
    assert.equal(k.distance,-1.8-limit);
    d.event='calm';
    advance(s,10);
    assert.equal(k.phase,'ready');
    assert.equal(k.distance,0);
  }
});

test('the Toptani karts hold clear of the crossing while the shuttle stays at the entrance',()=>{
  const s=live(toptaniIndex),{field,director}=s.session;
  director.event='march';
  stepSupportKart(s,dt);
  const pair=field.supportKarts;
  assert.deepEqual(pair.map(k=>k.x),[-5.8,5.3]);
  const parked=pair.map(k=>k.z);
  assert.ok(parked.every(z=>z+1.45< -53));
  for (const z of [-40,toptaniFocus]) {
    director.focus.z=z;
    advance(s,4);
    assert.deepEqual(pair.map(k=>k.z),parked);
    assert.ok(pair.every(k=>!k.speed && !k.distance));
    assert.equal(field.kart.z,-4.55);
    assert.ok(kerbZ(s.duel.van)<Math.min(...parked));
  }
});

test('the aid shuttle leaves the entire left truck approach clear through refill and repair',()=>{
  for (const repair of [false,true]) {
    const s=live(),{field,crowd,director}=s.session;
    const t=s.trucks[0], front=t.homeZ;
    // Isolate the moving fleet from temporary stops for people.
    for (const p of [...crowd.agents,...field.press.crew]) p.hidden=true;
    director.event='march';
    director.focus.z=-41;
    const frame={trucks:s.trucks,hazards:s.hazards,focus:director.focus};
    function run(seconds) {
      for(let i=0;i<seconds*60;i++) {
        const last=field.kart?.z ?? -1.8;
        moveTrucks(s.trucks,dt);
        stepLine(crowd,frame,dt);
        stepSupportKart(s,dt);
        const k=field.kart;
        assert.ok(k.z-t.z>=5.5-1e-8);
        assert.ok(k.z-front>=5.5-1e-8);
        assert.ok(Math.abs(k.z-last)<=3.71*dt);
      }
    }
    run(8);
    assert.ok(t.z<front-10);
    assert.equal(field.kart.z,front+5.5);
    if (repair) suspendTruck(t,s.hazards);
    else supplyWave(t,3,3);
    run(10);
    assert.equal(t.state,'refill');
    assert.equal(field.kart.z,front+5.5);
    director.focus.z=-10;
    // Give the eased final approach time to settle after leaving service.
    run((repair ? serviceSeconds : 17)-10+10);
    assert.equal(t.state,'parked');
    assert.ok(Math.abs(t.z-front)<.01);
    assert.equal(field.kart.phase,'support');
    director.event='calm';
    run(5);
    assert.equal(field.kart.phase,'ready');
    assert.equal(field.kart.distance,0);
  }
});

test('the passenger supports a current volunteer, respects walls, and leaves treatment and credit to that volunteer',()=>{
  const s=live(),{field:f,crowd}=s.session,p=f.player;
  s.resolve=70;
  s.stamina=40;
  p.injury=9;
  Object.assign(s.player,{x:0,z:-6});
  p.x=0;p.z=-6;
  for (const id of f.helpers) Object.assign(crowd.agents[id],{x:.9,z:-6});
  advance(s,4);
  assert.equal(f.kart.signal,1);
  assert.equal(p.help,0);
  const tick=()=>{
    stepField(s,dt,effects);
    stepSupportKart(s,dt);
    crowd.tick++;
  };
  s.duel.walls.push({minX:-3,maxX:-3,minY:0,maxY:3,minZ:-10,maxZ:0,material:'wall'});
  for (let i=0;i<8;i++) tick();
  assert.equal(f.kart.supporting,0);
  assert.ok(f.helpers.includes(p.assigned));
  const h=crowd.agents[p.assigned];
  const prior=p.help;
  s.duel.walls.length=0;
  tick();
  assert.equal(f.kart.supporting,1);
  assert.ok(Math.abs(p.help-prior-1.5*dt)<1e-6);
  assert.equal(h.patient,-1);
  s.player.vx=2;
  tick();
  assert.equal(f.kart.supporting,0);
  assert.equal(p.help,0);
  s.player.vx=0;
  for (let i=0;i<51;i++) tick();
  assert.equal(p.injury,0);
  assert.equal(p.assigned,-1);
  for (let i=0;i<100;i++) tick();
  assert.equal(f.assisted,1);
  assert.equal(s.resolve,82);
  assert.equal(s.stamina,62);
  assert.equal(s.events.filter(e=>e==='pickup').length,1);
  assert.equal(f.kart.signal,0);
});

test('Free Protest runs the service on the fixed clock, keeps the district state, and isolates other sessions',()=>{
  const s=live(),f=s.session.field;
  let signalled=false, supported=false;
  for(let i=0;i<960;i++){
    step(s,{x:0,y:0},dt);
    signalled ||= f.kart.signal>0;
    supported ||= f.kart.supporting>0;
  }
  assert.ok(signalled && supported && f.assisted>0);
  const snapshot=structuredClone(f.kart);
  stepSupportKart(s,0);
  s.tour.walking=true;
  advance(s,2);
  assert.deepEqual(f.kart,snapshot);
  leaveGathering(s);
  const next=live();
  assert.equal(next.session.field.kart,undefined);
  resumeGathering(next,s.tour.life.records[0]);
  assert.equal(next.session.field.kart,f.kart);
  for (const other of [begin(0),begin(0,true),begin(0,false,preset('sandbox'))]) {
    stepSupportKart(other,dt);
    assert.equal(other.session?.field?.kart,undefined);
  }
});
