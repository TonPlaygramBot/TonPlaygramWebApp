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
import {vanBay} from '../webapp/src/games/tiranastreets-november/revolucion/parkedVan.mjs';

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
  for (let i=0;i<1000 && !p.delivered;i++) {
    const x=p.x,z=p.z;
    run(s,1);
    assert.ok(Math.hypot(p.x-x,p.z-z)<.06);
    assert.ok(p.knockedOut && p.crew.length===2);
  }
  assert.ok(p.delivered && Math.hypot(p.x-handoff.x,p.z-handoff.z)<.26);
  assert.ok(Math.hypot(p.x-vanBay.x,p.z-vanBay.z)<4.3);
  assert.equal(s.session.crowd.evacuated,1);
  assert.equal(s.session.crowd.kit.drops[0].z,-10);
  run(s,115);
  assert.ok(!p.duel.fall && !p.knockedOut && !a.evac && !b.evac && !p.crew.length);
  assert.ok(!p.equipmentDropped);
  assert.ok(p.duel.rejoin>0);
  assert.equal(setup().duel.actors[0].knockedOut,0);
});

test('a walking patient uses one shoulder, keeps the kit and receives care beside the van',()=>{
  const s=setup(), [p]=s.duel.actors;
  legInjury(s,p);
  run(s,120);
  assert.ok(p.limping && !p.knockedOut && !p.duel.fall && p.supportGrip>.9);
  assert.equal(p.crew.length,1);
  assert.equal(s.session.crowd.kit.drops.length,0);
  const escort=s.duel.actors[p.crew[0]];
  assert.equal(escort.evac.patient,p.id);
  for (let i=0;i<1000 && !p.delivered;i++) run(s,1);
  assert.ok(p.delivered && p.limping && p.crew.length===1);
  assert.ok(Math.hypot(p.x-handoff.x,p.z-handoff.z)<.26);
  run(s,115);
  assert.ok(!p.limping && !escort.evac && !p.supportGrip && p.duel.rejoin>0);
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
  for (let i=0;i<1800 && p.extraction && !s.outcome;i++) run(s,1);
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
