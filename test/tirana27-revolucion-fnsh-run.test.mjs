import assert from 'node:assert/strict';
import test from 'node:test';
import {begin,step} from '../webapp/src/games/tiranastreets-november/revolucion/campaign.mjs';
import {preset} from '../webapp/src/games/tiranastreets-november/revolucion/session.mjs';
import {fixedClock,tick} from '../webapp/src/games/tiranastreets-november/revolucion/fixedClock.mjs';
import {stepRun} from '../webapp/src/games/tiranastreets-november/revolucion/fnshRun.mjs';
import {commandArcade} from '../webapp/src/games/tiranastreets-november/revolucion/arcade.mjs';

const idle={x:0,y:0};
function street() {
  const s=begin(0,false,{...preset('free'),district:1,count:60});
  s.nextEffect=Infinity;
  const d=s.session.director;
  Object.assign(d,{event:'gather',duration:99,target:{...d.focus}});
  for(let i=0;i<5;i++) step(s,idle,tick);
  return s;
}
const advance=(s,clear=()=>true)=>stepRun(s.session.crowd,
  {blockers:s,time:s.elapsed,event:s.session.director.event},tick,clear);

test('a periodic FNSH run moves existing actors, opens space and releases a genuine contact to the arrest clock',()=>{
  const s=street(), {agents,run}=s.session.crowd, c=s.contact;
  assert.equal(run.count,0);
  const starts=agents.map(a=>a.z);
  run.next=tick;
  step(s,idle,tick);
  const group=agents.filter(a=>a.rush?.role==='run');
  assert.ok(group.length>=2 && group.every(a=>a.unit==='fnsh'));
  assert.equal(c.marcherRisk,0);
  assert.equal(c.detained,0);
  let forward=0,retreat=0,returned=0,peak=0,paired=-1;
  const phases=new Set();
  for(let i=0;i<390;i++) {
    step(s,idle,tick);
    for(const a of agents) {
      if(a.rush?.role==='yield') retreat=Math.max(retreat,a.z-starts[a.id]);
      if(a.rush?.role==='run') {
        forward=Math.max(forward,a.z-starts[a.id]);
        peak=Math.max(peak,a.motion.sprint);
      }
      if(a.rush?.role==='return') returned=Math.max(returned,-a.vz);
    }
    if(c.attendingId>=0) {
      const officer=agents[c.attendingId], walker=agents[c.marcherId];
      if(paired<0) {
        paired=c.attendingId;
        assert.ok(group.includes(officer));
        assert.ok(officer.touching && walker.touching);
      } else assert.equal(officer.rush,undefined);
      phases.add(c.marcherPhase);
      assert.ok(Math.hypot(officer.x-walker.x,officer.z-walker.z)<=1.5);
    }
  }
  assert.ok(forward>3 && retreat>2 && returned>2 && peak>.7);
  assert.deepEqual([...phases],['warn','reach','hold']);
  assert.equal(c.detained,1);
  assert.equal(c.risk,0);
  assert.ok(group.some(a=>a.id!==paired && Math.hypot(a.x-a.goal.x,a.z-a.goal.z)<1));
  assert.equal(run.members.length,0);
  assert.ok(run.rest>0 && run.next>run.rest);
  s.contact.incidentAt=s.elapsed;
  step(s,idle,tick);
  assert.equal(run.count,1);
});

test('a confirmed attack starts a faster, larger run on the same clock across display rates',()=>{
  function sample(reactive,hz) {
    const s=street(), {run,agents}=s.session.crowd, clock=fixedClock();
    if(reactive) s.contact.incidentAt=s.elapsed;
    else run.next=tick;
    let peak=0,count=0;
    for(let i=0;i<hz;i++) clock(1/hz,dt=>{
      step(s,idle,dt);
      const active=agents.filter(a=>a.rush?.role==='run');
      count=Math.max(count,active.length);
      for(const a of active) peak=Math.max(peak,Math.hypot(a.vx,a.vz));
    });
    assert.equal(run.reactive,reactive);
    assert.equal(run.count,1);
    return {peak,count,positions:agents.map(a=>[a.x,a.z])};
  }
  const normal=sample(false,60), response=sample(true,30);
  assert.ok(response.peak>normal.peak+.45 && response.count>normal.count);
  assert.deepEqual(sample(true,120),response);
});

test('a blocked shot starts a group run without redirecting the officers responding to Turi',()=>{
  const s=begin(0,false,{...preset('free'),district:1,count:100});
  const {agents,run}=s.session.crowd;
  s.nextEffect=Infinity;
  Object.assign(s.player,{x:0,z:-7.65});
  for(const input of [{type:'select',kind:'ink'},{type:'down'},{type:'up'}]) commandArcade(s,input);
  for(let i=0;i<75 && !run.count;i++) step(s,idle,tick);
  assert.equal(s.duel.last.result,'blocked');
  assert.ok(run.reactive && s.contact.responders.length>0);
  assert.ok(agents.filter(a=>a.rush?.role==='run').length>=2);
  for(const r of s.contact.responders) assert.equal(agents[r.id].rush,undefined);
});

test('a second incident cannot keep accelerating a group or postpone its return',()=>{
  const s=street(), {run,agents}=s.session.crowd;
  run.next=0;
  advance(s);
  const a=agents.find(a=>a.rush?.role==='run');
  const speed=a.rush.speed;
  s.contact.incidentAt=s.elapsed;
  advance(s);
  assert.ok(a.rush.speed>speed);
  const fast=a.rush.speed;
  for(let i=0;i<150;i++) {
    s.elapsed+=tick;
    s.contact.incidentAt=s.elapsed;
    advance(s);
    assert.equal(a.rush.speed,fast);
  }
  for(let i=0;i<18;i++) advance(s);
  assert.ok(!a.rush || a.rush.role==='return');
  assert.equal(run.count,1);
});

test('occlusion prevents a launch and ongoing rescue, custody and paired actors leave the run immediately',()=>{
  const s=street(), {run,agents}=s.session.crowd;
  run.next=0;
  advance(s,()=>false);
  assert.equal(run.count,0);
  s.contact.incidentAt=s.elapsed;
  advance(s);
  const group=agents.filter(a=>a.rush?.role==='run');
  assert.ok(group.length>=4);
  group[0].evac={patient:1,wing:-1,grip:0};
  group[1].custodyPose={};
  group[2].paired=true;
  group[3].knockedOut=2;
  advance(s);
  assert.ok(group.slice(0,4).every(a=>!a.rush));
  assert.equal(group[0].evac.patient,1);
  assert.equal(group[2].paired,true);
  s.session.director.event='calm';
  advance(s);
  assert.equal(run.members.length,0);
  assert.ok(agents.every(a=>!a.rush));
  assert.equal(s.contact.marcherRisk,0);
});
