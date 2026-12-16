import test from 'node:test';
import assert from 'node:assert/strict';
import { begin, joinTour, step } from '../webapp/src/games/tiranastreets-november/revolucion/campaign.mjs';
import { walkOut } from '../webapp/src/games/tiranastreets-november/revolucion/cityTour.mjs';
import { toLocal, toWorld, districts } from '../webapp/src/games/tiranastreets-november/revolucion/cityWalk.mjs';
import { clearBays, visibleDistricts } from '../webapp/src/games/tiranastreets-november/revolucion/districtLife.mjs';
import { departureFrame, trafficReadings } from '../webapp/src/games/tiranastreets-november/revolucion/cityTraffic.mjs';
import { preset } from '../webapp/src/games/tiranastreets-november/revolucion/session.mjs';
import { fixedClock, tick } from '../webapp/src/games/tiranastreets-november/revolucion/fixedClock.mjs';

const play = (district, count=30) => begin(0,false,{...preset('free'),district,count});
const idle = {x:0,y:0};
function run(s,n,input=idle) {
  for (let j=0;j<n;j++) step(s,input,tick);
}
function transform(frame, local) {
  const c=Math.cos(frame.yaw), sn=Math.sin(frame.yaw);
  return {x:frame.x+c*local.x+sn*local.z, z:frame.z-sn*local.x+c*local.z};
}
const gap = (a,b) => Math.hypot(a.x-b.x,a.z-b.z);

test('a marked walk through a dense gathering opens a path without moving Turi or starting local play',()=>{
  for (const sprint of [false,true]) {
    const s=play(0,100);
    assert.ok(walkOut(s,3));
    const crowd=s.tour.life.records[0].crowd;
    const marchers=crowd.agents.filter(a=>a.side>0);
    const previous=marchers.map(({x,z})=>({x,z}));
    for (let i=0;i<(sprint ? 90 : 150);i++) {
      step(s,{x:0,y:1,sprint},tick);
      assert.ok(Math.abs(s.player.x)<1e-6);
      assert.equal(crowd.metrics.nearby,0);
      assert.equal(crowd.metrics.pressure,0);
      for (const [j,a] of marchers.entries()) {
        assert.ok(gap(a,s.player)>.65,'walked through a marcher');
        assert.ok(gap(a,previous[j])<.34,'marcher snapped sideways');
        previous[j].x=a.x;
        previous[j].z=a.z;
      }
    }
    assert.ok(s.player.z < -10 && s.tour.walking);
    assert.equal(s.tour.destination,3);
    assert.equal(s.tour.joinSerial,0);
    assert.deepEqual(s.tour.completed,[]);
  }
});

test('a marcher in a rotated district anticipates a passing walker and returns to the same place',()=>{
  const s=play(0);
  assert.ok(walkOut(s,3));
  const start=toLocal(0,toWorld(3,{x:0,z:-25}));
  Object.assign(s.player,{x:start.x,z:start.z});
  s.tour.y=start.y;
  s.session.camera.yaw=districts[0].yaw-districts[3].yaw;
  run(s,1);
  const {crowd,director}=s.tour.life.records[3];
  // Give one real marcher an unoccupied slot on the route in Teatri.
  const a=crowd.agents.find(a=>a.side>0 && !a.helper);
  Object.assign(a,{x:0,z:-30,depth:0,offset:0,swayWidth:0,pace:2.3});
  director.event='gather';
  director.focus.z=director.target.z=-32.04;
  const forward={x:0,y:1};
  run(s,48,forward);
  assert.equal(a.passing.task,'pass');
  assert.ok(Math.abs(a.x)>.25 && a.gait.stride>.5);
  const paused=structuredClone(a);
  step(s,idle,0);
  assert.deepEqual(a,paused);
  for (let i=0;i<140;i++) {
    step(s,forward,tick);
    const p=toLocal(3,toWorld(0,s.player));
    assert.ok(Math.abs(p.x)<1e-6 && gap(p,a)>.8);
  }
  assert.equal(a.passing.task,'walk');
  assert.ok(gap(a,{x:0,z:-30})<.16);
  assert.equal(a.gait.stride,0);
  assert.equal(s.tour.district,0);
});

test('all seven gatherings keep the same moving people, poses and fleet while leaving and coming back',()=>{
  for (const [i] of districts.entries()) {
    const s=play(i);
    run(s,12);
    const u=s.session, groups=u.crowd.agents, officer=groups[0], trucks=s.trucks;
    const before=groups.map(({x,z})=>({x,z}));
    const pose=officer.duel;
    officer.duel.withdraw=officer.duel.flareCue=5.6;
    trucks[0].water=.56;
    trucks[0].energy=3;
    const bystander=groups.at(-1);
    bystander.lightStep={x:0,z:-5,radius:3,start:s.elapsed,end:s.elapsed+.7,ready:s.elapsed+1};
    assert.ok(walkOut(s));
    const origin=visibleDistricts(s).find(row=>row.index===i);
    assert.equal(origin.crowd,u.crowd);
    assert.equal(origin.trucks,trucks);
    run(s,36);
    assert.equal(s.tour.walking,true);
    assert.ok(groups.some((actor,j)=>gap(before[j],actor)>.05));
    assert.ok(pose.flareCue<5.6 && pose.flareCue>4.9);
    const snapshot=structuredClone(origin);
    step(s,idle,0);
    assert.deepEqual(origin,snapshot);
    assert.ok(joinTour(s));
    assert.equal(s.session.crowd,u.crowd);
    assert.equal(s.duel.actors,groups);
    assert.equal(s.duel.actors[0].duel,pose);
    assert.equal(s.trucks,trucks);
    assert.equal(s.trucks[0].water,.56);
    assert.equal(s.trucks[0].energy,3);
    assert.ok(!visibleDistricts(s).some(row=>row.index===i));
    assert.equal(s.session.director,u.director);
    assert.ok(s.duel.engaged);
    const reset=play(i);
    assert.equal(reset.tour.life.records[i],null);
    assert.notEqual(reset.trucks,s.trucks);
  }
});

test('a kart enters Piramida with the same world-space cast and vehicles it saw on the approach',()=>{
  const s=play(2,100);
  run(s,1,{...idle,drive:true});
  run(s,780,{...idle,gas:true});
  const view=visibleDistricts(s);
  assert.equal(view[0].index,1);
  assert.ok(view.some(r=>r.index===2));
  const next=view[0];
  assert.ok(next.crowd.tick>10);
  const people=next.crowd.agents;
  assert.equal(people.length,100);
  for (const a of [...people,...next.trucks]) {
    const local=transform(next,a);
    assert.ok(gap(toWorld(2,local),toWorld(1,a))<1e-6);
  }
  run(s,1,{...idle,drive:true});
  run(s,68);
  assert.equal(s.tour.district,1);
  assert.equal(s.tour.walking,false);
  assert.equal(s.duel.actors,people);
  assert.equal(s.trucks,next.trucks);
  assert.ok(people.every(a=>a.duel && Number.isFinite(a.x+a.z)));
  assert.ok(visibleDistricts(s).some(row=>row.index===2));
});

test('departure finishes an existing pass in the old street frame with no remote stamps',()=>{
  const s=play(0);
  assert.ok(walkOut(s,3));
  run(s,100);
  const t=s.tour.traffic, car=t.car;
  assert.ok(car);
  const world=toWorld(0,car);
  Object.assign(s.player,toLocal(0,districts[3]));
  assert.ok(joinTour(s));
  assert.equal(t.car,null);
  assert.equal(t.leaving,car);
  assert.equal(trafficReadings(s),null);
  assert.ok(gap(world,toWorld(3,transform(departureFrame(s.tour),car)))<1e-6);
  const start=car.distance;
  run(s,2,{...idle,stamp:true});
  assert.ok(car.distance>start);
  assert.equal(car.colour,0);
  run(s,540);
  assert.equal(t.leaving,null);
});

test('occupied street bays are solid when passing through another district',()=>{
  const s=play(2);
  walkOut(s,1);
  run(s,1);
  const truck=s.tour.life.records[1].trucks[0];
  const local=(x,z)=>toLocal(2,toWorld(1,{x,z}));
  const a=local(-5.75,truck.z), b=local(-6,truck.z);
  assert.ok(gap(clearBays(s.tour,a,b,true),a)<.1);
  truck.state='refill';
  assert.deepEqual(clearBays(s.tour,a,b,true),b);
});

test('streamed movement is deterministic across rendering rates, far districts sleep and legacy sessions are isolated',()=>{
  function replay(hz) {
    const s=play(0,60), clock=fixedClock();
    walkOut(s);
    for (let i=0;i<2*hz;i++) {
      clock(1/hz,()=>step(s,idle,tick));
      visibleDistricts(s);
    }
    assert.equal(s.tour.life.records[6],null);
    return s.tour.life.records.map(r=>r?.crowd.agents.map(a=>[a.x,a.z,a.state]));
  }
  assert.deepEqual(replay(30),replay(60));
  assert.deepEqual(replay(120),replay(60));
  assert.equal(begin(0).tour,null);
  assert.equal(begin(0,false,preset('sandbox')).tour.life,null);
});

test('Turi and the kart slide past the rotated van while walking out of an event', async ()=>{
  const {vanBay:bay} = await import('../webapp/src/games/tiranastreets-november/revolucion/parkedVan.mjs');
  const s=play(0);
  const a=s.duel.actors[0];
  Object.assign(a,{nearId:4,contactId:4,contactTime:.27,playerPress:.4,playerTouch:true});
  assert.ok(walkOut(s));
  assert.equal(a.playerPress,0);
  assert.equal(a.contactId,-1);
  assert.equal(a.contactTime,0);
  assert.equal(a.nearId,-1);
  assert.ok(!a.playerTouch);
  const at=(x,z)=>transform({...bay}, {x,z});
  for(const kart of [false,true]){
    const side=bay.halfWidth+(kart?.78:.34);
    const from=at(-side-.12,0), into=at(-side+.18,.05);
    const stop=clearBays(s.tour,from,into,kart);
    assert.ok(gap(stop,at(-side,.05))<1e-6);
    const outside=at(-side-.13,.1);
    assert.equal(clearBays(s.tour,stop,outside,kart),outside);
    assert.equal(clearBays(s.tour,into,outside,kart),outside);
  }
});
