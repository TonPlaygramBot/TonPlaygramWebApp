import assert from 'node:assert/strict';
import test from 'node:test';
import {begin} from '../webapp/src/games/tiranastreets-november/revolucion/campaign.mjs';
import {toWorld} from '../webapp/src/games/tiranastreets-november/revolucion/cityWalk.mjs';
import {createCrowd,stepCrowd} from '../webapp/src/games/tiranastreets-november/revolucion/crowdSim.mjs';
import {tick} from '../webapp/src/games/tiranastreets-november/revolucion/fixedClock.mjs';
import {preset} from '../webapp/src/games/tiranastreets-november/revolucion/session.mjs';
import {direct} from '../webapp/src/games/tiranastreets-november/revolucion/director.mjs';
import {toptaniIndex,toptaniFocus} from '../webapp/src/games/tiranastreets-november/revolucion/toptani.mjs';
import {createTrucks} from '../webapp/src/games/tiranastreets-november/revolucion/waterCycle.mjs';
import {stepSupportKart} from '../webapp/src/games/tiranastreets-november/revolucion/supportKart.mjs';
import {custodyBayFor,vanBayFor} from '../webapp/src/games/tiranastreets-november/revolucion/parkedVan.mjs';
import {mediaBay} from '../webapp/src/games/tiranastreets-november/revolucion/newsroom.mjs';
import {collide} from '../webapp/src/games/tiranastreets-november/shared/engine.mjs';

const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);

test('at frame zero the live crew starts on its own side of the cab, leaving a staffed row',()=>{
  for (let district=0;district<7;district++) for (const count of [30,56,60,75,85,100]) {
    const s=begin(0,false,{...preset('free'),district,count});
    const actors=s.session.crowd.agents, officers=actors.filter(a=>a.unit==='fnsh');
    if (officers.length>2)
      assert.ok(officers.some(a=>a.fleetSlot<0 && !a.baySide && Math.abs(a.z-s.session.director.focus.z)<3.5));
    for (const a of officers) {
      assert.equal(s.duel.actors[a.id],a);
      assert.ok(!collide(toWorld(district,a),.34));
      if (a.baySide) {
        assert.equal(a.fleetSlot,-1);
        assert.equal(Math.sign(a.x),a.baySide);
      }
      if (a.fleetSlot>=0) {
        const t=s.trucks[a.fleetSlot];
        assert.ok(!t.reserveUnit && t.x*a.offset>0);
      }
    }
    // Both sides are staffed even where the district has just two FNSH.
    for (const index of [0,1]) {
      const t=s.trucks[index];
      const a=officers.find(a=>a.fleetSlot===index) ?? officers.find(a=>a.baySide===Math.sign(t.x));
      assert.ok(a,`district ${district}, count ${count}, missing bay ${index}`);
      assert.ok(a.x*t.x>0 && Math.abs(a.x)<8.3);
      if (district===toptaniIndex) {
        // Measure from the actual flank or nose of the turned truck.
        if (index===0) assert.ok(a.z<t.z);
        const c=Math.cos(t.yaw),sn=Math.sin(t.yaw);
        const u=(a.x-t.x)*c-(a.z-t.z)*sn,v=(a.x-t.x)*sn+(a.z-t.z)*c;
        const gap=Math.hypot(Math.max(0,Math.abs(u)-1.28),Math.max(0,Math.abs(v)-3.5));
        assert.ok(gap>.6 && gap<1.55);
      } else {
        assert.ok(distance(a,t)<3.6);
        assert.ok(Math.abs(a.x)<Math.abs(t.x)-2.7);
      }
      assert.equal(distance(a,a.motion),0);
      assert.equal(distance(a,a.goal),0);
      assert.ok(actors.every(b=>a===b || distance(a,b)>.78));
    }
  }
});

test('Free Protest starts either side of the Toptani rails and keeps the march at the corner',()=>{
  const district=toptaniIndex;
  for(const count of [30,60,100]) {
    const u=begin(0,false,{...preset('free'),district,count}).session;
    const {focus,target}=u.director;
    assert.equal(focus.z,toptaniFocus);
    assert.equal(target.z,toptaniFocus);
    for(const a of u.crowd.agents) {
      assert.ok(a.side<0 ? a.z< -45.2 : a.z>toptaniFocus);
      assert.ok(!a.baySide && a.bayIndex===-1);
      if(a.side<0 && a.fleetSlot<0) assert.ok(a.z>-49.5);
    }
    // A neighbouring district sees the player's config until the join.
    const neighbour={...u,index:district,config:{...u.config,district:0}};
    let moved=false;
    for(let i=0;i<240;i++) {
      direct(i%2 ? u : neighbour,undefined,.5);
      for(const p of [focus,target]) assert.ok(p.z>=toptaniFocus && p.z<=-40);
      if(focus.z>toptaniFocus+.5) moved=true;
    }
    assert.ok(moved);
  }
  const sandbox=begin(0,false,{...preset('sandbox'),district}).session;
  assert.equal(sandbox.director.focus.z,-10);
  assert.ok(sandbox.crowd.agents.some(a=>Math.abs(a.z+10)<2));
});

test('the mobile cabs lead the officers and both patrol karts and vans stage behind FNSH',()=>{
  for (let district=0;district<7;district++) for (const count of [30,60,100]) {
    const s=begin(0,false,{...preset('free'),district,count});
    const row=s.session.crowd.agents.filter(a=>a.unit==='fnsh');
    for (const van of [vanBayFor(district),custodyBayFor(district)])
      assert.ok(row.every(a=>a.z>van.z+van.halfDepth+.4));
    stepSupportKart(s,tick);
    const karts=s.session.field.supportKarts;
    assert.equal(karts.length,2);
    for (const [i,t] of s.trucks.slice(0,2).entries()) {
      const k=karts[i];
      assert.ok(row.every(a=>a.z>k.z+2.5));
      assert.ok(k.x*t.x>0);
      if (district===toptaniIndex) {
        assert.ok(k.z+1.45< -53);
        assert.ok(Math.abs(k.x-.33-t.x)>1.28+.995);
        assert.ok(!collide(toWorld(district,k),1));
        continue;
      }
      // The whole cab leads, even at the smaller gatherings where both
      // officers stand at the flanks. The press van stays clear in front.
      assert.ok(row.every(a=>a.z<t.z-.25),district+' · '+count+' · '+t.id);
      assert.ok(t.z+3.73<mediaBay.z-mediaBay.halfDepth-.5);
      // Include the side seat, mirrors and the rotated body corners.
      const inside=Math.abs(t.x)-1.28*Math.abs(Math.cos(t.yaw))-3.5*Math.abs(Math.sin(t.yaw));
      assert.ok(Math.abs(k.x-.33)+.995<inside);
    }
  }
});

test('a steady march carries the crew with the cabs and releases nearby reserves after passing',()=>{
  const crowd=createCrowd(60,2027,45,0,true), trucks=createTrucks(0,0);
  const frame={mode:'free',event:'march',stage:0,time:0,tension:45,focus:{x:0,z:-10},
    player:{x:0,z:0,vx:0,vz:0},hazards:[],trucks};
  const crew=crowd.agents.filter(a=>a.fleetSlot>=0);
  const visitors=crowd.agents.filter(a=>a.baySide);
  const reached=new Set();
  assert.equal(crew.length,2);
  for (let i=0;i<32*60;i++) {
    frame.time=i*tick;
    frame.focus.z=-10-1.65*frame.time;
    stepCrowd(crowd,frame,tick);
    for (const a of crew) {
      const t=trucks[a.fleetSlot];
      if (t.offStreet) continue;
      assert.ok(t.x*a.x>0 && distance(a,t)<4.5 && distance(a,t)>2.6);
    }
    for (const a of visitors) {
      const t=trucks[a.bayIndex];
      if (!t?.reserveUnit) continue;
      assert.ok(t.x*a.x>0 && Math.abs(t.z-a.z)<9.1 && frame.focus.z>t.z);
      if (distance(a,t)<3.8) reached.add(t.id);
    }
  }
  assert.equal(reached.size,2);
  assert.ok(crew.every(a=>!a.attendingBay && a.goal.z<frame.focus.z));
  assert.ok(visitors.every(a=>a.bayIndex<0 && a.z<-60));
});
