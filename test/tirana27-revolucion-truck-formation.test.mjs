import assert from 'node:assert/strict';
import test from 'node:test';
import {begin} from '../webapp/src/games/tiranastreets-november/revolucion/campaign.mjs';
import {preset} from '../webapp/src/games/tiranastreets-november/revolucion/session.mjs';
import {toptaniIndex,toptaniPosts} from '../webapp/src/games/tiranastreets-november/revolucion/toptani.mjs';
import {stepLine} from '../webapp/src/games/tiranastreets-november/revolucion/supportLine.mjs';
import {mediaBay} from '../webapp/src/games/tiranastreets-november/revolucion/newsroom.mjs';
import {tick} from '../webapp/src/games/tiranastreets-november/revolucion/fixedClock.mjs';
import {scheduleWater,waveNotice} from '../webapp/src/games/tiranastreets-november/revolucion/waveCue.mjs';
import {districts,toWorld} from '../webapp/src/games/tiranastreets-november/revolucion/cityWalk.mjs';
import {collide} from '../webapp/src/games/tiranastreets-november/shared/engine.mjs';
import {MAPPED_TREES} from '../webapp/src/games/tirana-city-source/registry.mjs';
import {toLocal} from '../webapp/src/games/tiranastreets-november/revolucion/cityWalk.mjs';
import {
  moveTrucks,nextTruck,readyTruck,refillSpan,serviceSeconds,supplyWave,suspendTruck
} from '../webapp/src/games/tiranastreets-november/revolucion/waterCycle.mjs';

function setup(district=1) {
  const s=begin(0,false,{...preset('free'),count:60,district});
  const {crowd,director}=s.session;
  const frame={blockers:s,trucks:s.trucks,hazards:s.hazards,focus:director.focus};
  const rank=crowd.agents.filter(a=>a.unit==='fnsh' && a.fleetSlot<0);
  function advance(z,dt=tick) {
    frame.focus.z=z;
    for (const a of rank) a.z=z-2;
    moveTrucks(s.trucks,dt);
    stepLine(crowd,frame,dt);
  }
  return {s,crowd,frame,rank,advance};
}

test('mobile trucks follow the line, wait at blocked lanes and return smoothly',()=>{
  for (const district of districts.keys()) {
    if (district===toptaniIndex) continue;
    const {s,advance}=setup(district);
    const pair=s.trucks.slice(0,2), reserve=structuredClone(s.trucks.slice(2));
    const last=pair.map(t=>t.z);
    for (let i=0;i<60*60;i++) {
      const focus=-10-Math.min(42,1.6*Math.min(i,60*60-i)*tick);
      advance(focus);
      for (const [index,t] of pair.entries()) {
        const {front,rear,holding}=t.formation;
        assert.ok(Math.abs(t.z-last[index])<=3*tick+1e-9);
        last[index]=t.z;
        assert.ok(t.z>=rear-1e-9 && t.z<=front+1e-9);
        assert.equal(t.offStreet,holding);
        if (holding) {
          assert.equal(readyTruck(t),false);
          assert.ok(Math.abs(t.z-rear)<.02);
        } else if (readyTruck(t)) {
          // Even through a reversal, the tank remains alongside the rank.
          assert.ok(t.z-3.5<focus-2 && t.z+3.5>focus-2);
        }
        if (i===30*60 && rear<=focus-6) assert.ok(Math.abs(t.z-(focus-1.2))<.1);
      }
    }
    assert.ok(pair.every(t=>readyTruck(t) && t.water===1));
    assert.deepEqual(s.trucks.slice(2),reserve);
  }
});

test('the mobile lanes clear buildings and same-side reserves over the full refill span',()=>{
  for (const district of districts.keys()) {
    if (district===toptaniIndex) continue;
    const {s,advance}=setup(district);
    advance(-10);
    const trunks=MAPPED_TREES.map(p=>toLocal(district,p)).filter(p=>Math.abs(p.x)<14 && p.z< -8 && p.z> -74);
    for (const t of s.trucks.slice(0,2)) {
      const {front,rear}=t.formation;
      const reserve=s.trucks.find(r=>r.reserveUnit && r.x*t.x>0);
      if (reserve) assert.ok(rear-reserve.z>8);
      assert.ok(t.homeZ-refillSpan(t)>=rear);
      const c=Math.cos(t.yaw),sn=Math.sin(t.yaw);
      for (let z=front;z>=rear;z-=.5) {
        for (const tree of trunks) {
          const u=(tree.x-t.x)*c-(tree.z-z)*sn, v=(tree.x-t.x)*sn+(tree.z-z)*c;
          const gap=Math.hypot(Math.max(0,Math.abs(u)-1.28),Math.max(0,Math.abs(v)-3.5));
          assert.ok(gap>.3,district+' · '+t.id+' crosses a tree at '+z);
        }
        for (const dx of [-1.28,0,1.28]) for (const dz of [-3.5,0,3.5]) {
          const point=toWorld(district,{x:t.x+dx*c+dz*sn,z:z-dx*sn+dz*c});
          assert.equal(collide(point,.15),false,district+' · '+t.id+' at '+z);
        }
      }
    }
  }
});

test('the press bay ahead of the cabs clears the crossing, trees and buildings',()=>{
  const {x,z,halfWidth:w,halfDepth:h}=mediaBay;
  assert.ok(z+h<-1.4);
  for (const district of districts.keys()) {
    for (const tree of MAPPED_TREES) {
      const p=toLocal(district,tree);
      assert.ok(Math.hypot(Math.max(0,Math.abs(p.x-x)-w),Math.max(0,Math.abs(p.z-z)-h))>.3);
    }
    for (const dx of [-w,0,w]) for (const dz of [-h,0,h])
      assert.equal(collide(toWorld(district,{x:x+dx,z:z+dz}),.15),false);
  }
});

test('Toptani regroups between the rails and the cab without taking its fixed posts along',()=>{
  const {s,crowd,advance}=setup(toptaniIndex);
  assert.equal(crowd.line.gate.name,'Kuvendi');
  assert.equal(s.trucks.length,3);
  for(const t of s.trucks) if(!t.reserveUnit) t.energy=1;
  let yielded=false;
  for(let i=0;i<22*60;i++) {
    advance(-41+Math.sin(i*tick));
    for(const [j,t] of s.trucks.entries()) {
      assert.equal(t.fixedPost,true);
      assert.equal(t.formation,null);
      assert.equal(t.guardRun,null);
      assert.equal(refillSpan(t),0);
      assert.deepEqual({x:t.x,z:t.z,yaw:t.yaw},toptaniPosts[j]);
    }
    for (const a of crowd.agents) if(a.fallingBack) {
      yielded=true;
      assert.ok(a.lineGoal.z>-49.5 && a.lineGoal.z< -45.2);
      assert.ok(!collide(toWorld(toptaniIndex,a.lineGoal),.34));
    }
  }
  assert.ok(yielded && !crowd.line.time);
});

test('the end of a blocked lane stays clear until a visitor leaves the bay',()=>{
  const {s,frame,advance}=setup(3);
  const t=s.trucks[1];
  for (let i=0;i<6*60;i++) advance(-30);
  assert.ok(t.offStreet);
  const z=t.z;
  frame.player={x:t.x,z};
  advance(-10);
  assert.ok(t.offStreet);
  frame.player.x=0;
  advance(-10);
  assert.ok(!t.offStreet && Math.abs(t.z-z)<3*tick);
});

test('a warning holds its source and endpoint while the opposite side follows FNSH',()=>{
  const {s,advance}=setup(3);
  const [left,right]=s.trucks;
  const start=right.z;
  scheduleWater(s,right,true,{x:2,z:-14});
  const h=s.hazards[0];
  assert.ok(waveNotice(s));
  for (let i=0;i<275;i++) {
    h.age+=tick;
    assert.ok(supplyWave(right,h.age,tick));
    advance(-24);
    assert.equal(right.z,start);
    assert.equal(h.z,-14);
    assert.equal(h.x,2);
    assert.equal(h.source,right.model);
  }
  assert.ok(right.state==='flow' && right.water<.1);
  assert.ok(Math.abs(left.z+25.2)<.1);
  assert.equal(waveNotice(s),'');
});

test('refill and repair rejoin a moving rank at the new bay without jumping to the old one',()=>{
  for (const repair of [false,true]) {
    // Travel on the unobstructed boulevard. The theatre's tree-lined
    // right bay now ends before this test's far turnaround.
    const {s,advance,frame}=setup(1);
    // Neighbouring gatherings also advance these vehicles without live input.
    frame.blockers=undefined;
    const t=s.trucks[1], start=t.z;
    if (repair) suspendTruck(t,s.hazards);
    else supplyWave(t,3,3);
    const duration=repair ? serviceSeconds : 17;
    let last=t.z;
    for (let i=0;i<(duration+.5)*60;i++) {
      advance(-10-Math.min(20,i*tick*1.5));
      assert.ok(Math.abs(t.z-last)<12*tick);
      last=t.z;
    }
    assert.equal(t.state,'parked');
    assert.equal(t.water,1);
    assert.equal(start,-11.15);
    assert.ok(Math.abs((start-t.z)-20.05)<.1 && Math.abs(t.z+31.2)<.1);
    assert.equal(t.z,t.homeZ);
  }
});

test('late escorts return with the rank and officers receiving assistance never set the vehicle goal',()=>{
  const {s,rank,frame,crowd,advance}=setup(1);
  const t=s.trucks[1];
  rank[0].limping=true;
  rank[0].z=-60;
  for (const a of rank.slice(1)) a.z=-22;
  stepLine(crowd,frame,tick);
  assert.equal(crowd.line.officersHurt,1);
  assert.ok(Math.abs(t.formation.goal+21.2)<.01);
  crowd.line.time=12;
  let previous=t.z;
  for (let i=0;i<13*60;i++) {
    advance(-20);
    assert.equal(rank[0].fallingBack,false);
    assert.ok(Math.abs(previous-t.z)<3.01*tick);
    if (i===60*4) {
      assert.ok(t.guardRun);
      assert.equal(nextTruck([t]),undefined);
    }
    previous=t.z;
  }
  assert.equal(t.guardRun,null);
  assert.equal(t.z,t.homeZ);
  assert.ok(Math.abs(t.z+21.2)<.1);
});
