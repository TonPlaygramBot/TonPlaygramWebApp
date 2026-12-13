import test from 'node:test';
import assert from 'node:assert/strict';
import { begin, step } from '../webapp/src/games/tiranastreets-november/revolucion/campaign.mjs';
import { preset } from '../webapp/src/games/tiranastreets-november/revolucion/session.mjs';
import { conditionStride, noteIncident, stepRecovery, recoveryLabel, tickCondition } from '../webapp/src/games/tiranastreets-november/revolucion/recovery.mjs';
import { AID_POST } from '../webapp/src/games/tiranastreets-november/revolucion/aidPost.mjs';
import { toLocal } from '../webapp/src/games/tiranastreets-november/revolucion/cityWalk.mjs';
import { walkOut } from '../webapp/src/games/tiranastreets-november/revolucion/cityTour.mjs';
import { fixedClock, tick } from '../webapp/src/games/tiranastreets-november/revolucion/fixedClock.mjs';
import { liveContact } from '../webapp/src/games/tiranastreets-november/revolucion/contact.mjs';
import { clearPath } from '../webapp/src/games/tiranastreets-november/revolucion/arcadePhysics.mjs';
import { resolveObstacles, updateObstacles } from '../webapp/src/games/tiranastreets-november/revolucion/streetObstacles.mjs';
import { createStreetObstaclesView } from '../webapp/src/games/tiranastreets-november/revolucion/streetObstaclesView.ts';

const free=(district=0)=>begin(0,false,{...preset('free'),district,tension:78});
const incident={target:-1,result:'hit',material:'body',points:1,y:.5};
const idle={x:0,y:0};

test('only accepted body contacts start a bounded and independent recovery without double damage',()=>{
  const s=free(), c=s.tour.care;
  for (const omit of [{result:'blocked'},{result:'miss'},{points:0},{material:'shield'},{kind:'bloom'}])
    noteIncident(s,{...incident,...omit});
  assert.equal(c.remaining,0);
  noteIncident(s,incident);
  assert.equal(c.kind,'limp');
  assert.ok(conditionStride(c)<1);
  assert.equal(s.duel.player.health,100);
  const a=s.duel.actors[0];
  noteIncident(s,{...incident,target:a.id,y:1});
  assert.equal(a.condition.kind,'strain');
  assert.equal(s.duel.actors[1].condition.kind,'');
  tickCondition(c,{},4.5);
  noteIncident(s,incident);
  assert.equal(c.remaining,1.5);
  tickCondition(c,{},1.5);
  assert.equal(conditionStride(c),1);
  assert.equal(a.condition.remaining,4);
  assert.equal(begin(0,false,preset('sandbox')).tour?.care ?? null,null);
});

function bay() {
  const s=free(2);
  s.duel.player.health=62;
  noteIncident(s,incident);
  assert.ok(walkOut(s));
  assert.equal(s.tour.care.kind,'limp');
  assert.match(recoveryLabel(s),/Rinia/);
  Object.assign(s.player,toLocal(2,AID_POST),{vx:0,vz:0});
  s.tour.leftLane=true;
  return s;
}
test('ambulatory care at Rinia is continuous, interruptible and accessible in the walking update',()=>{
  const s=bay(), c=s.tour.care;
  stepRecovery(s,1);
  assert.match(recoveryLabel(s),/50%/);
  s.paused=true;
  stepRecovery(s,1);
  assert.equal(c.treatment,1);
  s.paused=false;
  for (const key of ['vx','distance','risk','reaction','ride']) {
    stepRecovery(s,.5);
    s.player.vx=key==='vx' ? 1 : 0;
    s.player.x+=key==='distance' ? 5 : 0;
    s.contact.risk=key==='risk' ? .2 : 0;
    s.duel.player.reaction=key==='reaction' ? .1 : 0;
    s.tour.ride.active=key==='ride' ? 0 : -1;
    stepRecovery(s,tick);
    assert.equal(c.treatment,0,key);
    s.player.vx=s.contact.risk=s.duel.player.reaction=0;
    s.player.x=toLocal(2,AID_POST).x;
    s.tour.ride.active=-1;
  }
  for(let i=0;i<130;i++) step(s,idle,tick);
  assert.equal(c.visits,1);
  assert.equal(c.remaining,0);
  assert.equal(s.duel.player.health,100);
  assert.match(recoveryLabel(s),/Ndihma u dha/);
  assert.equal(free(2).tour.care.visits,0);
});

test('identical fixed simulation produces one completion across different display rates',()=>{
  for(const hz of [30,60,120]) {
    const s=bay(), clock=fixedClock();
    for(let frame=0;frame<3*hz;frame++) clock(1/hz,dt=>stepRecovery(s,dt));
    assert.equal(s.tour.care.visits,1);
    assert.equal(s.events.filter(e=>e==='pickup').length,1);
  }
});

test('the approach respects obstructions and distance and cannot create remote progress',()=>{
  const start=d=>{
    const s=free(), a=s.duel.actors.find(a=>a.unit==='fnsh');
    Object.assign(s.player,{x:a.x,z:a.z+d});
    step(s,idle,tick);
    return {a,s};
  };
  assert.equal(start(3.2).s.contact.approachId,-1);
  const {s,a}=start(2.75);
  assert.equal(s.contact.approachId,a.id);
  assert.equal(s.contact.ownerId,-1);
  assert.equal(s.contact.risk,0);
  const z=(a.z+s.player.z)/2;
  s.duel.walls.push({minX:-9,maxX:9,minY:0,maxY:3,minZ:z,maxZ:z,material:'wall'});
  liveContact(s,tick);
  assert.equal(s.contact.approachId,-1);
  s.duel.walls.length=0;
  for(let i=0;i<60;i++) step(s,idle,tick);
  assert.equal(s.contact.ownerId,a.id);
  assert.equal(s.contact.phase,'warn');
  assert.ok(Math.hypot(a.x-s.player.x,a.z-s.player.z)<1.5);
});

test('a busy street reserves and clears a single curb row, each solid bin blocks its own footprint',()=>{
  const s=free(), view=createStreetObstaclesView();
  try {
    for (const t of [3,12,9]) updateObstacles(s,t);
    const bins=s.duel.obstacles;
    assert.equal(bins.length,3);
    assert.equal(new Set(bins.map(b=>b.id)).size,3);
    view.update(s,false);
    updateObstacles(s,2);
    view.update(s,false);
    let visible=0;
    view.group.traverseVisible(o=>{if(o.name==='Street bin') visible++;});
    assert.equal(visible,3);
    for (const b of bins) {
      assert.ok(b.active && Math.abs(b.x)>3);
      assert.equal(clearPath(s,{x:b.x-1,z:b.z,y:1},{x:b.x+1,z:b.z,y:1}),false);
      Object.assign(s.player,{x:b.x+.6,z:b.z,vx:-1});
      resolveObstacles(s,tick);
      assert.ok(s.player.x-b.x>1);
    }
    updateObstacles(s,10);
    view.update(s,false);
    assert.equal(view.group.visible,false);
    assert.equal(bins.length,0);
  } finally {view.dispose();}
  assert.equal(view.group.children.length,0);
});
