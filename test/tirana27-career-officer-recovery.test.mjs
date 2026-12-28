import assert from 'node:assert/strict';
import test from 'node:test';
import { CareerMarch } from '../webapp/src/games/tiranastreets-november/street-career/city/careerMarch.mjs';
import { step } from '../webapp/src/games/tiranastreets-november/revolucion/campaign.mjs';
import { toWorld } from '../webapp/src/games/tiranastreets-november/revolucion/cityWalk.mjs';
import { finishArcade } from '../webapp/src/games/tiranastreets-november/revolucion/arcade.mjs';
import { tick } from '../webapp/src/games/tiranastreets-november/revolucion/fixedClock.mjs';
import { requestRescue, stepRescues } from '../webapp/src/games/tiranastreets-november/revolucion/fieldRescue.mjs';
import { pressureOfficer, recoverOfficer } from '../webapp/src/games/tiranastreets-november/revolucion/officerCondition.mjs';
import { stepOfficerFire } from '../webapp/src/games/tiranastreets-november/revolucion/officerFire.mjs';
import { openContact } from '../webapp/src/games/tiranastreets-november/revolucion/crowdSim.mjs';
import { unavailableOfficer } from '../webapp/src/games/tiranastreets-november/revolucion/evacuation.mjs';
import { sampleStreetPose, streetPose } from '../webapp/src/games/tiranastreets-november/revolucion/ensemblePose.mjs';
import { handoff } from '../webapp/src/games/tiranastreets-november/revolucion/vanBoarding.mjs';

const position=toWorld(0,{x:0,z:-3});
const flare={id:9,kind:'flare',author:-1};
const idle={x:0,y:0};
function scene() {
  const march=new CareerMarch({district:0,serial:27,phase:'riot'},30);
  assert.ok(march.join(position,0,0));
  const s=march.state, d=s.duel, {field,crowd}=s.session, [p]=d.actors;
  s.nextEffect=Infinity;
  s.session.director.duration=100;
  for (const a of d.actors) if (!a.mounted) a.visible=a===p;
  Object.assign(p,{x:0,z:-11,yaw:Math.PI});
  d.engaged=true;
  return {march,s,d,field,crowd,p};
}

for (const [side,kind,height] of [[-1,'chalk',.54],[1,'ink',.24]]) {
  test('Career '+kind+' keeps the contacted leg on a depleted officer through solo withdrawal',()=>{
    const {s,d,p,crowd,march}=scene();
    if (kind==='ink') p.unit='shqiponjat';
    p.x=handoff.x+1.8;
    p.z=handoff.z+.3;
    Object.assign(p.duel,{health:1,armor:0,facing:-p.yaw});
    d.shots.push({kind,x:p.x-.17*side,y:height,z:p.z+.9,vx:0,vy:0,vz:-65,age:0,gravity:0,life:1,
      action:{id:++d.serial,kind,author:-1,targets:[]}});
    finishArcade(s,tick);
    assert.equal(p.legHit?.side,side);
    assert.ok(p.limping && !p.knockedOut && !p.duel.fall);
    let moving=false;
    const cue=streetPose();
    for (let i=0;i<600 && !p.withdrawn;i++) {
      step(s,idle,tick,true);
      assert.ok(!p.crew.length);
      if (!p.boarding && p.motion.limpDistance>.1) {
        sampleStreetPose(cue,p,d.actors,s.contact,s.elapsed,tick,false);
        moving ||= cue.bend>0 && cue.hop>0 && !cue.supportGrip;
      }
    }
    assert.ok(moving && p.boarded && p.delivered && p.hidden);
    for (let i=0;i<60;i++) step(s,idle,tick,true);
    assert.equal(d.van.doorOwner,undefined);
    assert.equal(crowd.evacuated,1);
    march.leave();
    for (let i=0;i<70;i++) march.observe(.2,position,false);
    assert.ok(march.join(position,0,0));
    assert.equal(crowd.agents[p.id],p);
    assert.ok(p.withdrawn && p.hidden && unavailableOfficer(p) && !p.duel.rejoin);
    assert.equal(crowd.evacuated,1);
  });
}

test('Career tanker follows a prolonged fire and the same ambulance completes pickup after leaving',()=>{
  const {s,p,d,field,crowd,march}=scene();
  const count=d.actors.length;
  assert.ok(pressureOfficer(s,p,flare,false));
  const riders=d.actors.filter(a=>a.mounted);
  assert.equal(riders.length,4);
  let crew=false,jet=false;
  for (let i=0;i<365;i++) {
    step(s,idle,tick,true);
    crew ||= riders.some(a=>a.extinguishing);
    const sources=s.trucks.filter(t=>t.rescueJet?.patient===p.id);
    assert.ok(sources.length<=1);
    if (sources.length) {
      assert.ok(s.elapsed>=3-1e-8);
      assert.ok(Math.hypot(sources[0].rescueJet.x-p.x,sources[0].rescueJet.z-p.z)<.12);
      jet=true;
    }
  }
  assert.ok(!crew && jet && !p.duel.flareCue);
  assert.ok(s.trucks.some(t=>t.water<1) && s.trucks.every(t=>!t.rescueJet));
  assert.ok(!s.hazards.some(h=>h.type==='water'));
  assert.deepEqual(field.patients,[p.id]);
  assert.equal(field.ambulance.patient,p.id);
  assert.ok(unavailableOfficer(p));
  march.leave();
  let aboard=false,carried=false;
  for (let i=0;i<50;i++) {
    march.observe(.2,position,false);
    carried ||= field.ambulance.cot.carrying;
    aboard ||= p.hidden && p.rescue==='aboard';
  }
  assert.ok(carried && aboard && march.join(position,0,0));
  assert.equal(d.actors.length,count);
  assert.equal(field.transported,1);
  assert.equal(crowd.evacuated,1);
  assert.ok(!field.patients.length && p.withdrawn && p.hidden && !p.rescue);
});

test('no phantom jet, immediate replacement or transport through a blocked street',()=>{
  const {s,p,d,field,crowd}=scene();
  assert.ok(pressureOfficer(s,p,flare,false));
  for (const t of s.trucks) t.energy=0;
  for (let i=0;i<360;i++) {
    recoverOfficer(p,tick);
    stepOfficerFire(crowd,{blockers:s},tick,openContact);
    assert.ok(s.trucks.every(t=>!t.rescueJet && t.water===1));
  }
  assert.deepEqual(field.patients,[p.id]);
  assert.equal(requestRescue(s,p.id,'burn'),false);
  d.walls.push({minX:-8,maxX:8,minY:0,maxY:5,minZ:-30,maxZ:1});
  stepRescues(s,tick);
  assert.equal(p.rescue,'waiting');
  assert.ok(!p.hidden && !p.withdrawn && !field.transported);
  d.walls.length=0;
  for (let i=0;i<600;i++) stepRescues(s,tick);
  assert.equal(field.transported,1);
  assert.ok(p.hidden && p.withdrawn);
});
