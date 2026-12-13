import assert from 'node:assert/strict';
import test from 'node:test';
import {begin,step,effects} from '../webapp/src/games/tiranastreets-november/revolucion/campaign.mjs';
import {preset} from '../webapp/src/games/tiranastreets-november/revolucion/session.mjs';
import {leaveGathering} from '../webapp/src/games/tiranastreets-november/revolucion/districtLife.mjs';
import {stepField,noPatient} from '../webapp/src/games/tiranastreets-november/revolucion/fieldTeams.mjs';
import {fixedClock,tick} from '../webapp/src/games/tiranastreets-november/revolucion/fixedClock.mjs';

const idle={x:0,y:0};
const live=()=>{
  const s=begin(0,false,{...preset('free'),count:30,tension:30});
  s.nextEffect=Infinity;
  const {field,crowd}=s.session;
  const [a,b]=crowd.agents.filter(p=>p.side>0 && !p.helper);
  const [first,last]=field.helpers.map(id=>crowd.agents[id]);
  return {s,field,crowd,a,b,first,last};
};
const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
function advance(s,n) {
  for(let i=0;i<n;i++) step(s,idle,tick);
}

test('a volunteer treats the nearer reachable neighbour even if a further volunteer has an earlier slot',()=>{
  const {s,a,b,first,last,field}=live();
  Object.assign(a,{x:-3,z:-6,injury:7});
  Object.assign(b,{x:3,z:-6,injury:7});
  Object.assign(first,{x:3,z:-5});
  Object.assign(last,{x:-3,z:-5});
  stepField(s,tick,effects);
  assert.equal(a.assigned,last.id);
  assert.equal(b.assigned,first.id);
  assert.ok(a.receiving && b.receiving);
  assert.equal(field.assisted,0);
  last.held=true;
  last.heldTime=4;
  stepField(s,tick,effects);
  assert.equal(a.assigned,-1);
  assert.equal(a.receiving,false);
  assert.equal(last.patient,noPatient);
  assert.equal(a.help,0);
  assert.equal(b.assigned,first.id);
  a.injury=0;
  a.condition.remaining=0;
  advance(s,100);
  assert.equal(field.assisted,1);
  assert.ok(!b.injury && !b.receiving && b.careRest>0);
});

test('a tired marcher and one available peer meet face to face and resume walking without a medical award',()=>{
  function replay(hz) {
    const {s,a,field,crowd}=live(), simulate=fixedClock();
    a.duel.health=29;
    let other,firstTogether=0,lastTogether=0,rest=false;
    for(let i=0;i<hz*5;i++) simulate(1/hz,dt=>{
      step(s,idle,dt);
      if(a.together) {
        const b=crowd.agents[a.companion];
        assert.equal(b.supportFor,a.id);
        assert.equal(b.together,a.together);
        assert.ok(!b.helper && !b.chanting && !b.closing);
        assert.equal(crowd.agents.filter(p=>p.supportFor===a.id).length,1);
        firstTogether ||= crowd.tick;
        lastTogether=crowd.tick;
        other=b;
        if (a.together>.65) {
          assert.ok(distance(a,b)<1.5);
          assert.ok(Math.cos(a.yaw-b.yaw)<-.8);
        }
      }
      if(a.careRest>0)rest=true;
    });
    assert.ok(other && rest);
    assert.equal(other.supportFor,-1);
    assert.equal(other.careRest,0);
    assert.equal(a.companion,-1);
    assert.ok(a.duel.health>48 && !a.relocating && a.regroupRest>0);
    assert.equal(field.assisted,0);
    return [firstTogether,lastTogether,other.id,a.x,a.z];
  }
  assert.deepEqual(replay(30),replay(120));
});

test('a surface, a new volunteer or leaving the district releases both ends of a companion visit',()=>{
  const {s,a}=live();
  a.duel.health=30;
  advance(s,110);
  assert.ok(a.together>0);
  const frozen=structuredClone(s);
  step(s,idle,0);
  assert.deepEqual(s,frozen);
  for (const event of ['wall','aid','leave']) {
    const t=structuredClone(s),p=t.duel.actors[a.id],b=t.duel.actors[p.companion];
    if(event==='leave') leaveGathering(t);
    else {
      if(event==='wall') {
        const z=(p.z+b.z)/2;
        t.duel.walls.push({minX:-10,maxX:10,minY:0,maxY:3,minZ:z,maxZ:z,material:'wall'});
      } else {
        const h=t.duel.actors[t.session.field.helpers[0]];
        p.assigned=h.id;
        p.injury=4;
        h.patient=p.id;
      }
      advance(t,1);
    }
    assert.equal(p.companion,-1,event);
    assert.equal(b.supportFor,-1,event);
    assert.equal(p.together+b.together,0,event);
  }
});

test('a moving visit stays with one volunteer as the street settles, and interruption clears progress',()=>{
  const {s,a,crowd,field,first,last}=live();
  Object.assign(a,{x:0,z:-4,injury:5});
  Object.assign(first,{x:1,z:-4});
  last.held=true;
  s.session.director.event='disperse';
  for (let i=0;i<9;i++) {
    stepField(s,tick,effects);
    crowd.tick++;
  }
  assert.ok(field.mobile && a.help>0 && !a.receiving);
  const progress=a.help;
  s.session.director.event='gather';
  stepField(s,tick,effects);
  assert.equal(a.assigned,first.id);
  assert.ok(!field.mobile && a.receiving && a.help>progress);
  a.divert=.3;
  stepField(s,tick,effects);
  assert.equal(a.help,0);
  assert.equal(a.receiving,false);
  assert.equal(field.assisted,0);
});
