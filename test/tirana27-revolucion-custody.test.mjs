import {test} from 'node:test';
import assert from 'node:assert/strict';
import {begin, step, joinTour} from '../webapp/src/games/tiranastreets-november/revolucion/campaign.mjs';
import {continueTour, walkOut} from '../webapp/src/games/tiranastreets-november/revolucion/cityTour.mjs';
import {beginCustody, stepCustody, custodyStop} from '../webapp/src/games/tiranastreets-november/revolucion/custody.mjs';
import {preset} from '../webapp/src/games/tiranastreets-november/revolucion/session.mjs';
import {custodyBayFor,vanDoorway} from '../webapp/src/games/tiranastreets-november/revolucion/parkedVan.mjs';
import {tick, fixedClock} from '../webapp/src/games/tiranastreets-november/revolucion/fixedClock.mjs';
import {startBoarding,kerbZ,handoff} from '../webapp/src/games/tiranastreets-november/revolucion/vanBoarding.mjs';
import {legInjury} from '../webapp/src/games/tiranastreets-november/revolucion/evacuation.mjs';
const start=(district=1)=>begin(0,false,{...preset('free'),district,tension:78});
const idle={x:0,y:0};

test('a real arrest owns Turi until the separate door has shut, including after a first-person view',()=>{
  const s=start(),a=s.duel.actors[0],u=s.session;
  Object.assign(s.player,{x:a.x,z:a.z+.85});
  u.camera.kind='first';
  s.nextEffect=Infinity;
  for(let i=0;i<300 && !s.outcome;i++) step(s,{...idle,action:i===0},tick);
  assert.equal(s.outcome,'arrested');
  assert.equal(u.camera.kind,'follow');
  assert.equal(s.player.custodyPose.peerId,a.id);
  assert.equal(a.custodyPose.peerId,-1);
  const when=s.elapsed, health=s.duel.player.health;
  const van=s.duel.van.custody;
  s.events.length=0;
  let strike=false,impact=false,raised=false,through=false;
  for(let i=0;i<1700 && s.player.custodyPose;i++){
    step(s,{x:1,y:1,action:true,drive:true},tick);
    if (!s.player.custodyPose) break;
    const pose=s.player.custodyPose;
    strike ||= a.custodyPose.strike>.2;
    if (pose.impact>.4) {
      impact=true;
      assert.ok(strike && pose.grip>.9 && !van.doorOpen);
    }
    if (pose.rise>.1) {
      assert.ok(impact);
      raised=true;
    }
    if (pose.rise===vanDoorway.floor && van.doorOpen===1) {
      through=true;
      assert.ok(!u.inCustody);
    }
    if (u.inCustody) assert.equal(van.doorOpen,0);
    assert.ok(!s.duel.van.doorOpen);
  }
  assert.ok(raised && through && u.inCustody);
  assert.equal(s.player.custodyPose,null);
  assert.equal(a.custodyPose,null);
  assert.equal(s.elapsed,when);
  assert.equal(s.duel.player.health,health);
  assert.deepEqual(s.events,['hit','carDoor','carDoor']);
  assert.equal(u.crowd.takenIn,1);
  assert.equal(u.crowd.evacuated,0);
  assert.ok(continueTour(s));
  assert.ok(s.tour.walking && !s.session.inCustody);
  assert.ok(Math.abs(s.player.x)<8.7);
});

test('all seven gathering paths use the correct sliding door at 30 and 120 Hz',()=>{
  function replay(district,hz) {
    const s=start(district),p=s.player,a=s.duel.actors[0],clock=fixedClock();
    p.z=-21;
    s.outcome='arrested';
    beginCustody(s,a,p);
    let previous={x:p.x,z:p.z};
    for (let i=0;i<hz*23 && p.custodyPose;i++) clock(1/hz,dt=>{
      step(s,idle,dt);
      assert.ok(Math.hypot(previous.x-p.x,previous.z-p.z)<.06);
      previous={x:p.x,z:p.z};
    });
    const bay=custodyBayFor(district);
    assert.ok(s.session.inCustody);
    assert.ok(Math.hypot(p.x-bay.x,p.z-bay.z)<.6);
    assert.ok(!s.duel.van.doorOwner && s.duel.van.custody.doorOwner===undefined);
    return [p.x,p.z,s.events];
  }
  for(let i=0;i<7;i++) assert.deepEqual(replay(i,30),replay(i,120));
});

test('the escort waits at a blocked divider, respects pause and releases a skipped player outside',()=>{
  const s=start(),p=s.player,a=s.duel.actors[0];
  Object.assign(p,{x:0,z:-6});
  s.duel.walls.push({minX:-10,maxX:10,minY:0,maxY:3,minZ:-2,maxZ:-1.9,material:'wall'});
  beginCustody(s,a,p);
  s.outcome='arrested';
  for(let i=0;i<380;i++) step(s,idle,tick);
  assert.ok(p.z<-2 && !s.duel.van.custody.doorOpen);
  s.duel.walls.length=0;
  for(let i=0;i<500 && !s.duel.van.custody.doorOpen;i++)step(s,idle,tick);
  assert.ok(s.duel.van.custody.doorOpen);
  const snapshot=structuredClone(p);
  s.paused=true;
  step(s,idle,tick);
  assert.deepEqual(p,snapshot);
  s.paused=false;
  assert.ok(continueTour(s));
  assert.ok(s.tour.walking && !s.player.custodyPose && !a.boarding);
  assert.equal(s.session.crowd.transfers.length,0);
  assert.equal(s.duel.van.custody.doorOpen,0);
});

test('simultaneous rescue and crowd detention use different doors and persist on re-entry',()=>{
  const s=start(),{crowd}=s.session,{van}=s.duel;
  const [a,b,c]=crowd.agents.filter(a=>a.unit==='fnsh');
  const p=crowd.agents.find(a=>a.side>0 && !a.helper);
  legInjury(s,b);
  b.crew=[c.id];
  c.evac={patient:b.id,wing:1,grip:1};
  Object.assign(b,{x:handoff.x,z:kerbZ(van)});
  startBoarding(b,crowd.agents,van);
  Object.assign(p,custodyStop(custodyBayFor(van.district)));
  Object.assign(p,{held:true,heldTime:4.6});
  beginCustody(s,a,p);
  for(let i=0;i<125;i++) step(s,idle,tick);
  assert.ok(van.doorOpen>0 && van.custody.doorOpen>0);
  assert.equal(van.doorOwner,b.id);
  assert.equal(van.custody.doorOwner,a.id);
  assert.ok(walkOut(s) && joinTour(s));
  for(let i=0;i<260;i++) step(s,idle,tick);
  assert.ok(p.hidden && b.hidden && !a.boarding && !c.boarding);
  assert.equal(crowd.evacuated,1);
  assert.equal(crowd.takenIn,1);
  assert.equal(crowd.transfers.length,0);
  assert.ok(!van.doorOpen && !van.custody.doorOpen);
});

test('two detainees wait for a free door without claiming the medical van',()=>{
  const s=start(),{crowd}=s.session,{van}=s.duel;
  const [p,q]=crowd.agents.filter(a=>a.side>0 && !a.helper);
  const bay=custodyBayFor(van.district);
  const [a,b]=crowd.agents;
  Object.assign(p,custodyStop(bay));
  Object.assign(q,{x:0,z:-3});
  beginCustody(s,a,p);
  beginCustody(s,b,q);
  van.custody.litAt=0;
  const owners=new Set();
  for(let i=0;i<1200;i++){
    s.elapsed+=tick;
    stepCustody(s,tick);
    assert.ok(!van.doorOpen);
    if(s.elapsed<9)assert.ok(!van.custody.doorOpen);
    if(van.custody.doorOwner!=null)owners.add(van.custody.doorOwner);
  }
  assert.deepEqual([...owners],[a.id,b.id]);
  assert.ok(p.hidden && q.hidden && !van.custody.doorOpen);
  assert.equal(crowd.takenIn,2);
  assert.equal(crowd.evacuated,0);
});

test('bystanders on the Durrësit crossing make room for both walkers without starting new encounters',()=>{
  const s=start(6),a=s.duel.actors[0],p=s.player;
  Object.assign(p,{x:a.x,z:a.z+.85});
  s.nextEffect=Infinity;
  for(let i=0;i<300 && !s.outcome;i++) step(s,{...idle,action:i===0},tick);
  assert.equal(s.outcome,'arrested');
  assert.equal(p.custodyPose.peerId,a.id);
  const people=s.duel.actors.filter(b=>!b.boarding && !b.hidden && b.visible!==false);
  // The new bay lies beyond the formed ranks. Put a bystander directly
  // on the crossing so this continues to exercise the escort sidestep.
  const walker=people.find(b=>b.side>0 && !b.held && !b.paired && !b.injury && !b.aiding && !b.receiving && !b.duel.action);
  const stop=custodyStop(custodyBayFor(6));
  walker.x=(p.x+stop.x)/2;
  walker.z=(p.z+stop.z)/2;
  const from=people.map(b=>({x:b.x,z:b.z}));
  let closest=Infinity;
  for(let i=0;i<1500 && p.custodyPose;i++) {
    step(s,idle,tick);
    for(const b of people)
      closest=Math.min(closest,Math.hypot(b.x-p.x,b.z-p.z),Math.hypot(b.x-a.x,b.z-a.z));
  }
  assert.ok(s.session.inCustody);
  assert.ok(closest>.55);
  assert.ok(people.some((b,i)=>Math.hypot(b.x-from[i].x,b.z-from[i].z)>.35));
  assert.equal(s.session.crowd.takenIn,1);
});
