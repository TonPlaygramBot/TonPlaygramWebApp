import {walkOut} from '../webapp/src/games/tiranastreets-november/revolucion/cityTour.mjs';
import assert from 'node:assert/strict';
import test from 'node:test';
import {begin,step,joinTour} from '../webapp/src/games/tiranastreets-november/revolucion/campaign.mjs';
import {preset} from '../webapp/src/games/tiranastreets-november/revolucion/session.mjs';
import {finishArcade} from '../webapp/src/games/tiranastreets-november/revolucion/arcade.mjs';
import {sampleStreetPose,streetPose} from '../webapp/src/games/tiranastreets-november/revolucion/ensemblePose.mjs';
import {sweep} from '../webapp/src/games/tiranastreets-november/revolucion/arcadePhysics.mjs';
import {stepLine} from '../webapp/src/games/tiranastreets-november/revolucion/supportLine.mjs';
import {tick} from '../webapp/src/games/tiranastreets-november/revolucion/fixedClock.mjs';
import {handoff,legInjury,knockDown} from '../webapp/src/games/tiranastreets-november/revolucion/evacuation.mjs';
import {vanBay,vanDoorway} from '../webapp/src/games/tiranastreets-november/revolucion/parkedVan.mjs';
import {canBoard,startBoarding} from '../webapp/src/games/tiranastreets-november/revolucion/vanBoarding.mjs';

const idle={x:0,y:0};
function setup() {
  const s=begin(0,false,{...preset('free'),count:30,tension:10});
  const d=s.duel, [p,l,r]=d.actors;
  for (const a of d.actors) a.visible=a.id<3;
  for (const [a,x,z] of [[p,0,-10],[l,-2,-11],[r,2,-11]]) Object.assign(a,{x,z,yaw:Math.PI});
  s.nextEffect=Infinity;
  s.session.director.duration=100;
  d.engaged=true;
  return s;
}
function shot(s,kind,y=1.64) {
  const d=s.duel;
  d.shots.push({kind,x:0,y,z:-9.1,vx:0,vy:0,vz:-65,age:0,gravity:0,life:1,
    action:{id:100,kind,author:-1,targets:[]}});
  finishArcade(s,tick);
}
function run(s,n) {
  for (let i=0;i<n;i++) step(s,idle,tick);
}

function cabinPosition(a,bay=vanBay) {
  const dx=a.x-bay.x, dz=a.z-bay.z, c=Math.cos(bay.yaw), sn=Math.sin(bay.yaw);
  return {x:c*dx-sn*dz,z:sn*dx+c*dz};
}

function checkPassage(s,p) {
  const van=s.duel.van, crowd=s.session.crowd;
  assert.ok(p.boarding && !p.delivered && !p.hidden);
  assert.ok(Math.hypot(p.x-handoff.x,p.z-handoff.z)<.26);
  assert.equal(crowd.evacuated,0);
  const crew=p.crew.map(id=>crowd.agents[id]);
  run(s,18);
  assert.ok(van.doorOpen>0 && van.doorOpen<1);
  const paused=[p.x,p.z,p.boarding,van.doorOpen];
  step(s,idle,0);
  assert.deepEqual([p.x,p.z,p.boarding,van.doorOpen],paused);
  let crossed=false;
  for (let i=0;i<220 && !p.boarded;i++) {
    const before=cabinPosition(p);
    const {x,z}=p;
    run(s,1);
    const after=cabinPosition(p);
    assert.ok(Math.hypot(p.x-x,p.z-z)<.06);
    assert.equal(van.doorOwner,p.id);
    assert.equal(p.cell,-1);
    for (const a of crew) {
      assert.ok(cabinPosition(a).x<vanDoorway.stepX);
      assert.ok(Math.hypot(p.x-a.x,p.z-a.z)>.53);
    }
    if (before.x<vanDoorway.x && after.x>=vanDoorway.x) {
      assert.equal(van.doorOpen,1);
      assert.ok(Math.abs(after.z-vanDoorway.z)<.01 && p.boardRise>.32);
      assert.ok(!p.hidden && !p.delivered);
      crossed=true;
    }
  }
  assert.ok(crossed && p.boarded && p.hidden && p.delivered);
  assert.ok(cabinPosition(p).x>vanDoorway.x+.6);
  assert.equal(p.boardRise,vanDoorway.floor);
  assert.equal(van.doorOpen,0);
  assert.equal(crowd.evacuated,1);
  run(s,115);
  assert.ok(p.boarded && !p.crew.length && crew.every(a=>!a.evac && !a.boarding));
  assert.equal(van.doorOwner,undefined);
  let outside=false;
  for (let i=0;i<550 && p.boarding;i++) {
    const {x,z}=p;
    run(s,1);
    assert.ok(Math.hypot(p.x-x,p.z-z)<.06);
    if (p.leaving && cabinPosition(p).x<vanDoorway.x && van.doorOpen===1) outside=true;
  }
  assert.ok(outside && !p.hidden && !p.boarded && !p.boarding && !p.extraction);
  assert.equal(p.boardRise,0);
  assert.equal(crowd.evacuated,1);
  assert.equal(van.doorOwner,undefined);
  assert.equal(van.doorOpen,0);
}
test('only a swept upper contact with a stone or sling pebble brings down an exposed officer',()=>{
  for (const k of ['chalk','ink']) {
    const s=setup(), p=s.duel.actors[0];
    shot(s,k);
    assert.equal(s.duel.last.head,true);
    assert.ok(p.knockedOut>5 && p.duel.fall>0);
    const body=setup();
    shot(body,k,1.24);
    assert.equal(body.duel.last.material,'body');
    assert.equal(body.duel.actors[0].knockedOut,0);
    const guard=setup();
    // Advance the actual ward to its hold phase before the swept segment.
    finishArcade(guard,tick);
    Object.assign(guard.duel.actors[0].duel.brain.ward,{active:true,age:.25,hold:.45});
    guard.duel.actors[0].duel.guard=1;
    guard.duel.actors[0].shield=1;
    shot(guard,k);
    assert.equal(guard.duel.last.material,'shield');
    assert.equal(guard.duel.actors[0].knockedOut,0);
  }
  const wall=setup();
  wall.duel.walls.push({minX:-1,maxX:1,minY:0,maxY:2,minZ:-9.36,maxZ:-9.35,material:'wall'});
  shot(wall,'chalk');
  assert.equal(wall.duel.last.material,'wall');
  assert.equal(wall.duel.actors[0].knockedOut,0);
  const miss=setup();
  assert.equal(sweep(miss,{x:.29,y:1.64,z:-9},{x:.29,y:1.64,z:-11},.09,-1,true),null);
  const elevated=setup();
  elevated.duel.actors[0].level=.65;
  shot(elevated,'ink');
  assert.equal(elevated.duel.actors[0].knockedOut,0);
});

test('the fall waits for both helpers, holds through extraction and releases all three rigs',()=>{
  const s=setup(), [p,a,b]=s.duel.actors;
  shot(s,'chalk');
  run(s,18);
  assert.ok(p.knockedOut && p.z===-10);
  assert.deepEqual(p.crew,[1,2]);
  run(s,80);
  assert.ok(p.z<-10.5 && p.duel.fall>.7);
  for (const rescuer of [a,b]) {
    const cue=sampleStreetPose(streetPose(),rescuer,s.duel.actors,s.contact,s.elapsed,tick,false);
    assert.ok(cue.active && cue.assist>.95 && cue.assistSpan>.3);
    assert.equal(rescuer.evac.patient,0);
    assert.ok(Math.hypot(p.x-rescuer.x,p.z-rescuer.z)<1.25);
  }
  assert.ok(a.x<p.x && b.x>p.x);
  const z=p.z,remaining=p.knockedOut;
  step(s,idle,0);
  assert.equal(p.knockedOut,remaining);
  assert.equal(p.z,z);
  // The old pull stopped after a few metres. The two escorts now turn
  // together and carry the same patient across to the van's kerb.
  assert.ok(p.equipmentDropped);
  assert.equal(s.session.crowd.kit.drops.length,1);
  for (let i=0;i<1000 && !p.boarding;i++) {
    const x=p.x,z=p.z;
    run(s,1);
    assert.ok(Math.hypot(p.x-x,p.z-z)<.06);
    assert.ok(p.knockedOut && p.crew.length===2);
  }
  assert.ok(Math.hypot(p.x-vanBay.x,p.z-vanBay.z)<4.3);
  checkPassage(s,p);
  assert.equal(s.session.crowd.kit.drops[0].z,-10);
  assert.ok(!p.duel.fall && !p.knockedOut && !a.evac && !b.evac && !p.crew.length);
  assert.ok(!p.equipmentDropped);
  assert.ok(p.duel.rejoin>0);
  assert.equal(setup().duel.actors[0].knockedOut,0);
});

test('a walking patient uses one shoulder, keeps the kit and receives care inside the van',()=>{
  const s=setup(), [p]=s.duel.actors;
  legInjury(s,p);
  run(s,120);
  assert.ok(p.limping && !p.knockedOut && !p.duel.fall && p.supportGrip>.9);
  assert.equal(p.crew.length,1);
  assert.equal(s.session.crowd.kit.drops.length,0);
  const escort=s.duel.actors[p.crew[0]];
  assert.equal(escort.evac.patient,p.id);
  for (let i=0;i<1000 && !p.boarding;i++) run(s,1);
  assert.ok(p.limping && p.crew.length===1);
  checkPassage(s,p);
  assert.ok(!p.limping && !escort.evac && !p.supportGrip && p.duel.rejoin>0);
  assert.equal(p.legHit,null);
  assert.equal(p.motion.limpDistance,0);
  assert.equal(s.session.crowd.evacuated,1);
});

test('one officer cannot transport a peer, and a new barrier breaks a live grip',()=>{
  const s=setup(),[p,l,r]=s.duel.actors;
  r.visible=false;
  shot(s,'ink');
  run(s,70);
  assert.ok(!l.evac && !p.crew.length && p.z===-10);
  r.visible=true;
  run(s,96);
  assert.equal(p.crew.length,2);
  const z=p.z;
  s.duel.walls.push({minX:p.x+.41,maxX:p.x+.42,minY:0,maxY:1.95,minZ:z-1,maxZ:z+1,material:'wall'});
  run(s,1);
  assert.ok(!l.evac && !r.evac && !p.crew.length);
  assert.ok(Math.abs(p.z-z)<.05);
  run(s,240);
  assert.ok(!p.duel.fall && !p.knockedOut);
});

test('six distinct concurrent casualties trigger each side independently, with no timer extension',()=>{
  const s=begin(0,false,{...preset('free'),count:60});
  const crowd=s.session.crowd, line=crowd.line;
  const f={blockers:s,trucks:s.trucks,hazards:s.hazards,focus:s.session.director.focus};
  const police=crowd.agents.filter(a=>a.side<0), protesters=crowd.agents.filter(a=>a.side>0&&!a.helper);
  for (const team of [police,protesters]) for (const a of team.slice(0,5)) {
    a.condition.load=.8;
    a.duel.health=30;
  }
  stepLine(crowd,f,1);
  assert.equal(line.officersHurt,5);
  assert.equal(line.marchersHurt,5);
  assert.ok(!line.time && !line.regroup);
  protesters[5].injury=2;
  stepLine(crowd,f,tick);
  assert.ok(line.regroup && !line.time && protesters[7].retreating);
  assert.ok(protesters[7].lineGoal.z>protesters[7].z);
  police[5].condition.load=.42;
  stepLine(crowd,f,tick);
  assert.ok(line.time>0 && line.regroup>0);
  assert.ok(police.some(a=>a.fallingBack));
  assert.ok(police.some(a=>a.unit!=='fnsh' && a.fallingBack));
  f.trucks=[];
  stepLine(crowd,f,tick);
  assert.ok(police.some(a=>a.fallingBack && a.lineGoal.z<f.focus.z));
  for(let i=0;i<22;i++) stepLine(crowd,f,1);
  assert.ok(!line.time && !line.regroup && !protesters.some(a=>a.retreating));
  assert.ok(!line.recallPatrols && !police.some(a=>a.fallingBack));
});

test('a full Piramida crowd can unload a team at the van even when one shoulder meets the kerb',()=>{
  const s=begin(0,false,{...preset('free'),count:100,tension:20});
  run(s,30);
  const p=s.duel.actors[4];
  knockDown(s,p);
  for (let i=0;i<2600 && p.extraction && !s.outcome;i++) run(s,1);
  assert.ok(p.delivered && !p.extraction && !p.crew.length);
  assert.equal(s.session.crowd.evacuated,1);
});

test('a live recovery keeps the same identities and kit when the player walks out and back',()=>{
  const s=setup(), [p]=s.duel.actors;
  const {kit}=s.session.crowd;
  shot(s,'chalk');
  run(s,90);
  const left=p.crew[0], right=p.crew[1], before=p.z;
  assert.ok(p.supportGrip && p.knockedOut && p.duel.fall && kit.drops.length===1);
  assert.ok(walkOut(s));
  run(s,32);
  assert.ok(p.z<before && p.knockedOut && p.duel.fall);
  assert.ok(joinTour(s));
  assert.equal(s.session.crowd.agents[p.id],p);
  assert.deepEqual(p.crew,[left,right]);
  assert.equal(s.session.crowd.kit,kit);
  assert.equal(kit.drops.length,1);
});

test('one sliding door serves two patients in order and a new street visit cannot duplicate them',()=>{
  const s=setup(), {crowd}=s.session, van=s.duel.van;
  const [p,left,q,right]=crowd.agents;
  right.visible=true;
  function arrive(patient,helper) {
    legInjury(s,patient);
    Object.assign(patient,handoff,{yaw:Math.PI/2});
    Object.assign(helper,{x:handoff.x,z:handoff.z+.78,evac:{patient:patient.id,wing:1,grip:1}});
    patient.crew.push(helper.id);
    patient.supportGrip=1;
    patient.routeAge=1;
    patient.extraction=4;
  }
  arrive(p,left);
  startBoarding(p,crowd.agents,van);
  run(s,100);
  arrive(q,right);
  run(s,8);
  assert.equal(van.doorOwner,p.id);
  assert.ok(!q.boarding && !q.delivered);
  assert.ok(walkOut(s));
  run(s,55);
  assert.ok(joinTour(s));
  assert.equal(s.duel.van,van);
  assert.equal(s.session.crowd,crowd);
  assert.equal(van.doorOwner,p.id);
  run(s,125);
  assert.ok(p.hidden && q.boarding && !q.hidden);
  assert.equal(van.doorOwner,q.id);
  run(s,200);
  assert.ok(p.hidden && q.hidden);
  assert.equal(crowd.evacuated,2);
  van.litAt=s.elapsed;
  run(s,370);
  assert.ok(p.hidden && q.hidden && !van.doorOpen);
  assert.equal(canBoard(van,s.elapsed),false);
  run(s,630);
  assert.ok(!p.hidden && !q.hidden && !p.boarding && !q.boarding);
  assert.equal(van.doorOwner,undefined);
  assert.equal(crowd.evacuated,2);
  const fresh=setup();
  assert.equal(fresh.session.crowd.evacuated,0);
  assert.ok(!fresh.duel.van.doorOpen && !fresh.duel.actors.some(a=>a.boarding || a.hidden));
});
