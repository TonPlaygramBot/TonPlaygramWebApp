import assert from 'node:assert/strict';
import test from 'node:test';
import {begin,step} from '../webapp/src/games/tiranastreets-november/revolucion/campaign.mjs';
import {preset} from '../webapp/src/games/tiranastreets-november/revolucion/session.mjs';
import {tick,fixedClock} from '../webapp/src/games/tiranastreets-november/revolucion/fixedClock.mjs';
import {nextTruck, supplyWave, suspendTruck, refillSpan} from '../webapp/src/games/tiranastreets-november/revolucion/waterCycle.mjs';
import {stepLine,stepGathering} from '../webapp/src/games/tiranastreets-november/revolucion/supportLine.mjs';
import {nearbyActors, openContact} from '../webapp/src/games/tiranastreets-november/revolucion/crowdSim.mjs';
import {stepLight,signalDuration} from '../webapp/src/games/tiranastreets-november/revolucion/mistLight.mjs';
import {nextWave} from '../webapp/src/games/tiranastreets-november/revolucion/waveCue.mjs';

const idle={x:0,y:0};
function game(district=1,count=60) {
  const s=begin(0,false,{...preset('free'),district,count});
  s.nextEffect=Infinity;
  return s;
}
const frame=s=>({blockers:s,player:s.player,action:s.session.action,time:s.elapsed,
  hazards:s.hazards,trucks:s.trucks,focus:s.session.director.focus,event:s.session.director.event});
function run(s,ticks) {
  for(let i=0;i<ticks;i++) step(s,idle,tick);
}

test('the same vehicles and moving FNSH back up together, hold, then return without refilling or teleporting',()=>{
  const s=game(), crowd=s.session.crowd;
  const [a,b]=s.trucks;
  a.energy=b.energy=2;
  a.water=.38;
  run(s,60);
  assert.ok(crowd.line.time>0);
  assert.equal(crowd.line.gate.name,'Kryeministria');
  assert.equal(a.z,a.homeZ);
  assert.equal(nextTruck(s.trucks),undefined);
  assert.equal(supplyWave(a,.1,tick),false);
  for(let i=0;i<9*60;i++) {
    const z=a.z;
    step(s,idle,tick);
    assert.ok(Math.abs(a.z-z)<3.01*tick);
  }
  for(const t of [a,b]) {
    assert.ok(t.z<t.homeZ-6 && t.z>=t.homeZ-refillSpan(t));
    assert.ok(crowd.agents.some(p=>p.unit==='fnsh' && p.fallingBack &&
      Math.hypot(p.x-t.x,p.z-t.z)<5));
  }
  assert.ok(crowd.agents.every(p=>p.unit==='fnsh' || !p.fallingBack));
  run(s,11*60);
  assert.equal(a.water,.38);
  assert.equal(a.energy,2);
  assert.equal(a.z,a.homeZ);
  assert.equal(a.guardRun,null);
  assert.equal(crowd.line.time,0);
  assert.ok(crowd.agents.every(p=>!p.fallingBack));
  assert.ok(nextTruck(s.trucks));
  assert.equal(game().session.crowd.line.time,0);
});

test('a single injury is local, a depleted line falls back, and service supersedes the retreat',()=>{
  const s=game(1), c=s.session.crowd, f=frame(s);
  const crew=c.agents.filter(a=>a.unit==='fnsh');
  crew[0].duel.health=30;
  stepLine(c,f,1);
  assert.equal(c.line.time,0);
  for (const a of crew) a.condition.load=.7;
  crew[1].paired=true;
  stepLine(c,f,0);
  assert.equal(c.line.time,0);
  stepLine(c,f,.25);
  assert.equal(c.line.gate.name,'Kryeministria');
  assert.equal(crew[1].fallingBack,false);
  const t=s.trucks[1];
  assert.ok(t.guardRun);
  stepLine(c,f,4);
  assert.ok(t.z<t.homeZ);
  suspendTruck(t,s.hazards);
  const z=t.z;
  stepLine(c,f,tick);
  assert.equal(t.z,z);
  assert.equal(t.state,'offline');
  assert.equal(t.guardRun,null);
});

test('the bounded rollback replays at different refresh rates in all seven player districts',()=>{
  for(let i=0;i<7;i++) {
    function check(hz) {
      const s=game(i), c=s.session.crowd,f=frame(s),clock=fixedClock();
      for(const t of s.trucks) if(!t.reserveUnit) t.energy=1;
      for(let j=0;j<hz*9;j++) clock(1/hz,dt=>stepLine(c,f,dt));
      assert.ok(c.line.gate.name);
      for(const t of s.trucks) {
        if(t.reserveUnit || t.fixedPost) assert.equal(t.z,t.homeZ);
        else assert.ok(t.z<t.homeZ && t.homeZ-t.z<=refillSpan(t));
      }
      return [c.line.time,...s.trucks.map(t=>t.z)];
    }
    assert.deepEqual(check(30),check(120));
  }
});

test('incident cues advance existing warnings once and cannot manufacture a water source',()=>{
  const s=game(), l=s.duel.light;
  s.elapsed=3;
  s.nextEffect=20;
  l.age=3;
  assert.equal(nextWave(s),false);
  s.contact.incidentAt=s.elapsed;
  assert.equal(nextWave(s),true);
  step(s,idle,tick);
  assert.equal(s.hazards[0].age,-1.8+tick);
  assert.equal(nextWave(s),false);
  assert.equal(l.phase,'idle');
  for(let i=0;i<76;i++)stepLight(s,idle,tick);
  assert.equal(l.phase,'signal');
  assert.ok(l.age<signalDuration);
  const gone=game();
  gone.trucks.length=0;
  gone.nextEffect=4;
  gone.contact.incidentAt=gone.elapsed;
  step(gone,idle,tick);
  assert.equal(gone.hazards.length,0);
  for (const kind of ['spectator','overview']) {
    const other=game();
    other.session.camera.kind=kind;
    other.contact.incidentAt=other.elapsed;
    other.nextEffect=6;
    assert.equal(nextWave(other),false);
  }
});

test('a call joins nearby groups with stable slots on foot, respects line of sight and ends when released',()=>{
  const s=game(0), u=s.session, c=u.crowd;
  Object.assign(s.player,{x:0,z:-7.6});
  run(s,6);
  assert.equal(u.near,true);
  const f=frame(s);
  f.action=u.action=u.calling=true;
  stepGathering(c,f,nearbyActors,()=>false);
  assert.equal(c.line.party.length,0);
  f.action=false;
  stepGathering(c,f,nearbyActors,openContact);
  f.action=true;
  stepGathering(c,f,nearbyActors,openContact);
  const participants=c.line.party.map(id=>c.agents[id]);
  assert.ok(participants.length>1 && participants.length<=6);
  assert.ok(participants.every(a=>a.side>0 && !a.helper && a.joining));
  const targets=participants.map(a=>({...a.lineGoal}));
  const before=participants.reduce((sum,a)=>sum+Math.hypot(a.x-a.lineGoal.x,a.z-a.lineGoal.z),0);
  run(s,68);
  assert.deepEqual(participants.map(a=>a.lineGoal),targets);
  assert.ok(participants.reduce((sum,a)=>sum+Math.hypot(a.x-a.lineGoal.x,a.z-a.lineGoal.z),0)<before);
  step(s,{...idle,actionTap:true},tick);
  assert.equal(c.line.party.length,0);
  assert.ok(participants.every(a=>!a.joining));
});
