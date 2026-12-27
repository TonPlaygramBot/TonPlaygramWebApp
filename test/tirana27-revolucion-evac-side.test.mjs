import assert from 'node:assert/strict';
import test from 'node:test';
import {begin,step} from '../webapp/src/games/tiranastreets-november/revolucion/campaign.mjs';
import {preset} from '../webapp/src/games/tiranastreets-november/revolucion/session.mjs';
import {tick} from '../webapp/src/games/tiranastreets-november/revolucion/fixedClock.mjs';
import {knockDown,legInjury,rescueVelocity,stepRescue} from '../webapp/src/games/tiranastreets-november/revolucion/evacuation.mjs';
import {pressureOfficer} from '../webapp/src/games/tiranastreets-november/revolucion/officerCondition.mjs';
import {stepRegroup} from '../webapp/src/games/tiranastreets-november/revolucion/regroup.mjs';
import {walkOut} from '../webapp/src/games/tiranastreets-november/revolucion/cityTour.mjs';
import {advanceDistrict} from '../webapp/src/games/tiranastreets-november/revolucion/districtLife.mjs';
import {finishArcade} from '../webapp/src/games/tiranastreets-november/revolucion/arcade.mjs';

function scene(z=-10) {
  const s=begin(0,false,{...preset('free'),count:30,tension:10});
  const {crowd,director}=s.session;
  // The isolated rescue ticks below use a custom visitor, so the first
  // full district tick must see an empty previous spatial grid.
  crowd.heads.fill(-1);
  director.duration=100;
  s.nextEffect=Infinity;
  s.duel.engaged=true;
  for (const a of crowd.agents) {
    a.visible=a.id<3;
    if (a.visible) Object.assign(a,{x:[0,-1.4,1.4][a.id],z,yaw:Math.PI});
  }
  const frame={blockers:s,focus:director.focus};
  const visit=(crowd,p,radius,fn)=>crowd.agents.forEach(a=>{if (a!==p) fn(a);});
  function advance() {
    stepRescue(crowd,frame,tick,visit,()=>true);
    for (const a of crowd.agents) if ((a.evac || a.extraction) && !a.boarding) {
      rescueVelocity(a,frame,tick);
      a.x+=a.vx*tick;
      a.z+=a.vz*tick;
    }
    crowd.tick++;
  }
  return {s,crowd,frame,advance,visit};
}

for (const limp of [false,true]) test((limp?'Walking':'Carried')+' officer recovers behind a march that has passed its van',()=>{
  const {s,crowd,frame,advance}=scene(-36);
  const p=crowd.agents[0];
  frame.focus.z=-30;
  crowd.rankGap=5.45;
  if (limp) legInjury(s,p);
  else knockDown(s,p);
  for (let i=0;i<750 && p.extraction;i++) {
    if (i===110) frame.focus.z=-36;
    const before=p.z;
    advance();
    assert.ok(p.z<=before);
    assert.ok(!p.boarding && !p.delivered);
  }
  assert.ok(p.z<-41.45 && p.duel.rejoin);
  assert.equal(crowd.evacuated,0);
  assert.ok(!p.extraction && !p.crew.length && !crowd.agents.some(a=>a.evac));
});

test('a crew crossing to the kerb braces at the doorway without sliding past it or advancing on pause',()=>{
  const {crowd,frame}=scene(-21.39);
  const p=crowd.agents[0];
  Object.assign(p,{knockedOut:2.3,extraction:2.3,supportGrip:1,vz:-1.5});
  Object.assign(p.lineGoal,{x:-8.29,z:p.z});
  rescueVelocity(p,frame,0);
  assert.equal(p.vz,-1.5);
  rescueVelocity(p,frame,tick);
  assert.equal(p.vz,0);
  assert.ok(p.vx<0);
});

test('a wounded shoulder releases the carry before movement, then a replacement can take the patient',()=>{
  const {s,crowd,advance}=scene();
  const [p,left,right,spare]=crowd.agents;
  knockDown(s,p);
  for (let i=0;i<320;i++) advance();
  assert.equal(p.supportGrip,1);
  assert.equal(p.extraction,2.3);
  const before=p.z;
  Object.assign(spare,{visible:true,x:p.x-2,z:p.z-1});
  left.duel.gripHit={head:true,legHit:null};
  advance();
  assert.equal(p.z,before);
  assert.ok(!p.supportGrip && !p.crew.length && !left.evac && !right.evac);
  assert.ok(left.knockedOut && !left.duel.gripHit && !left.crew.length);
  assert.equal(crowd.kit.drops.length,2);
  for (let i=0;i<120;i++) advance();
  assert.deepEqual(p.crew.slice().sort(),[right.id,spare.id]);
  assert.ok(p.supportGrip && p.z<before-.3);
  assert.equal(crowd.kit.drops.length,2);
});

test('simultaneous hits detach both helpers once and preserve the injured leg',()=>{
  const {s,crowd,advance}=scene();
  const [p,left,right]=crowd.agents;
  knockDown(s,p);
  for (let i=0;i<90;i++) advance();
  const legHit={side:-1,height:.41,angle:0};
  left.duel.gripHit={head:false,legHit};
  right.duel.gripHit={head:true,legHit:null};
  advance();
  assert.ok(!p.crew.length && !left.evac && !right.evac);
  assert.ok(left.limping && left.legHit===legHit && right.knockedOut);
  assert.equal(crowd.kit.drops.length,2);
  for (let i=0;i<420;i++) advance();
  assert.ok(!crowd.agents.some(a=>a.evac || a.extraction || a.duel.gripHit));
  assert.equal(crowd.kit.drops.length,2);
});

test('a hit just before walking out transfers to the same helper in the neighbouring street',()=>{
  const {s,crowd,advance}=scene();
  const [p,left]=crowd.agents;
  knockDown(s,p);
  for (let i=0;i<90;i++) advance();
  s.duel.shots.push({kind:'chalk',x:left.x,y:1.64,z:left.z+.9,vx:0,vy:0,vz:-65,age:0,gravity:0,life:1,
    action:{id:++s.duel.serial,kind:'chalk',author:-1,targets:[]}});
  finishArcade(s,tick);
  assert.ok(left.duel.gripHit?.head && left.evac);
  assert.ok(walkOut(s));
  const record=s.tour.life.records[s.tour.district];
  advanceDistrict(record,s.elapsed,1/15,s.player,false);
  assert.ok(!left.evac && !left.duel.gripHit && left.knockedOut);
  assert.ok(!p.crew.length && !p.supportGrip);
  assert.equal(crowd.kit.drops.length,2);
});

test('an exhausted officer never follows a recovery partner back into the gathering',()=>{
  const {crowd,frame,visit}=scene();
  const [a,b,c]=crowd.agents;
  c.visible=false;
  a.duel.health=30;
  b.z=-12;
  stepRegroup(crowd,frame,1.3,visit,()=>true);
  assert.equal(a.companion,b.id);
  const rear=a.regroupGoal.z;
  a.z=rear;
  b.z=-8;
  stepRegroup(crowd,frame,tick,visit,()=>true);
  assert.ok(a.regroupGoal.z<=rear);
});

test('a fatigued officer already behind the initial line drops forward momentum and withdraws',()=>{
  const {s,crowd}=scene(-32);
  const a=crowd.agents[0];
  a.resolve=30;
  a.vz=3;
  assert.ok(pressureOfficer(s,a,{kind:'chalk',author:-1},false));
  for(let i=0;i<90;i++) {
    const before=a.z;
    step(s,{x:0,y:0},tick);
    assert.ok(a.z<=before);
  }
  assert.ok(a.z<-32.5);
});
