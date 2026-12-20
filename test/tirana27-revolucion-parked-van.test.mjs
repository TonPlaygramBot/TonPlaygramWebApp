import assert from 'node:assert/strict';
import { test } from 'node:test';
import { arcadeCamera, commandArcade } from '../webapp/src/games/tiranastreets-november/revolucion/arcade.mjs';
import { cameraBlocked, sweep } from '../webapp/src/games/tiranastreets-november/revolucion/arcadePhysics.mjs';
import { begin, joinTour, step } from '../webapp/src/games/tiranastreets-november/revolucion/campaign.mjs';
import { walkOut } from '../webapp/src/games/tiranastreets-november/revolucion/cityTour.mjs';
import { tick } from '../webapp/src/games/tiranastreets-november/revolucion/fixedClock.mjs';
import { preset } from '../webapp/src/games/tiranastreets-november/revolucion/session.mjs';
import { markStreet, statusLabel } from '../webapp/src/games/tiranastreets-november/revolucion/streetStatus.mjs';
import { custodyBayFor, vanBay, vanBayFor, vanDoorway, vanLit, vanLightSeconds } from '../webapp/src/games/tiranastreets-november/revolucion/parkedVan.mjs';
import { districts, toLocal, toWorld } from '../webapp/src/games/tiranastreets-november/revolucion/cityWalk.mjs';
import { clearBays } from '../webapp/src/games/tiranastreets-november/revolucion/districtLife.mjs';
import { collide } from '../webapp/src/games/tiranastreets-november/shared/engine.mjs';
import { MAPPED_TREES } from '../webapp/src/games/tirana-city-source/registry.mjs';

const start = () => begin(0,false,preset('free'));
const advance = s => step(s,{x:0,y:0},tick);

test('the FNSH bay clears mapped trees and walls, with matching live and travel colliders',()=>{
  for (const district of districts.keys()) {
    const s=begin(0,false,{...preset('free'),district});
    const bay=vanBayFor(district), {van}=s.duel;
    assert.equal(vanBayFor(van.district),bay);
    if (![2,3,4,6].includes(district)) assert.equal(bay,vanBay);
    const c=Math.cos(bay.yaw),sn=Math.sin(bay.yaw);
    const at=(x,z)=>({x:bay.x+c*x+sn*z,z:bay.z-sn*x+c*z,y:1.6});
    for (const tree of MAPPED_TREES) {
      const p=toLocal(district,tree),dx=p.x-bay.x,dz=p.z-bay.z;
      const side=Math.abs(dx*c-dz*sn)-bay.halfWidth;
      const end=Math.abs(dx*sn+dz*c)-bay.halfDepth;
      assert.ok(Math.hypot(Math.max(0,side),Math.max(0,end))>.3,`district ${district} tree`);
    }
    s.player.z=bay.z;
    assert.ok(bay.z+bay.halfDepth<Math.min(...s.duel.actors.filter(a=>a.unit==='fnsh').map(a=>a.z)));
    for (const x of [-bay.halfWidth,0,bay.halfWidth]) for (const z of [-bay.halfDepth,0,bay.halfDepth]) {
      assert.equal(collide(toWorld(district,at(x,z)),.15),false,`district ${district} building`);
    }
    const hit=sweep(s,at(-3.8,0),at(0,0));
    assert.ok(hit?.van);
    assert.ok(markStreet(s,{kind:'chalk',author:-1},hit));
    assert.ok(Math.abs(van.glassHits[0].z)<1e-6);
    s.player.z=0;
    assert.ok(walkOut(s));
    // Check the cab end in each district, including both right-hand bays.
    for (const kart of [false,true]) {
      const edge=-bay.halfWidth-(kart?.78:.34);
      const z=-2.9;
      const from=at(edge-.12,z),into=at(edge+.18,z),expected=at(edge,z);
      from.y=into.y=0;
      const stop=clearBays(s.tour,from,into,kart);
      assert.ok(Math.hypot(stop.x-expected.x,stop.z-expected.z)<1e-6);
    }
    assert.ok(joinTour(s));
    assert.equal(s.duel.van,van);
  }
});

test('the second Sprinter has its own accessible door, collision, glass and light in each district',()=>{
  for (const district of districts.keys()) {
    const s=begin(0,false,{...preset('free'),district});
    const {van}=s.duel, {custody}=van;
    assert.notEqual(van,custody);
    assert.equal(custody.custody,undefined);
    const bay=custodyBayFor(district),first=vanBayFor(district);
    const c=Math.cos(bay.yaw),sn=Math.sin(bay.yaw);
    const at=(x,z,y=0)=>({x:bay.x+c*x+sn*z,z:bay.z-sn*x+c*z,y});
    const dx=first.x-bay.x,dz=first.z-bay.z;
    assert.ok(Math.abs(dx*c-dz*sn)>2*bay.halfWidth || Math.abs(dx*sn+dz*c)>2*bay.halfDepth);
    for (const tree of MAPPED_TREES) {
      const p=toLocal(district,tree),x=p.x-bay.x,z=p.z-bay.z;
      const across=Math.max(0,Math.abs(x*c-z*sn)-bay.halfWidth);
      const along=Math.max(0,Math.abs(x*sn+z*c)-bay.halfDepth);
      assert.ok(Math.hypot(across,along)>.3,`district ${district} tree`);
    }
    for (const x of [-bay.halfWidth,0,bay.halfWidth]) for (const z of [-bay.halfDepth,0,bay.halfDepth]) {
      const p=at(x,z);
      assert.ok(Math.abs(p.x)>8.7);
      assert.equal(collide(toWorld(district,p),.15),false,`district ${district} wall`);
    }
    s.player.z=bay.z;
    assert.ok(bay.z+bay.halfDepth<Math.min(...s.duel.actors.filter(a=>a.unit==='fnsh').map(a=>a.z)));
    const from=at(-3.6,0,1.6),to=at(0,0,1.6);
    const hit=sweep(s,from,to);
    assert.ok(hit?.van && hit.custody,`district ${district} panel`);
    assert.ok(cameraBlocked(s,from,to,.15));
    const door=at(vanDoorway.x,vanDoorway.z,1.6);
    assert.equal(sweep(s,{x:0,z:bay.z,y:1.6},door,.115)?.custody,true,`district ${district} door`);
    assert.ok(markStreet(s,{kind:'ink',author:-1},hit));
    assert.equal(custody.glassHits.length,1);
    assert.ok(custody.cracked && !van.cracked && !van.glassHits);
    assert.ok(markStreet(s,{kind:'flare',author:-1},hit));
    assert.ok(vanLit(custody,s.elapsed) && !vanLit(van,s.elapsed));
    assert.match(statusLabel(s,hit),/Flakë/);
    assert.doesNotMatch(statusLabel(s,{van:true}),/Flakë/);
    s.player.z=0;
    assert.ok(walkOut(s));
    for (const kart of [false,true]) {
      const edge=-bay.halfWidth-(kart?.78:.34);
      const stop=clearBays(s.tour,at(edge-.12,0),at(edge+.18,0),kart);
      assert.ok((stop.x-bay.x)*c-(stop.z-bay.z)*sn<=edge+1e-6,`district ${district} travel`);
    }
    assert.ok(joinTour(s));
    assert.equal(s.duel.van.custody,custody);
  }
});

function play(s,kind,bay=vanBay) {
  // The two doors are behind the line. Step abreast of the bay for a
  // clear ray and a within-range throw, outside the crowd and tankers.
  s.player.z=bay.z;
  commandArcade(s,{type:'select',kind});
  advance(s);
  // Follow the actual door pane as each parked van changes position.
  const c=Math.cos(bay.yaw),sn=Math.sin(bay.yaw);
  const x=bay.x+c*vanDoorway.x+sn*vanDoorway.z;
  const z=bay.z-sn*vanDoorway.x+c*vanDoorway.z;
  s.session.camera.yaw = Math.atan2(x-s.player.x,s.player.z-z);
  s.session.camera.pitch = 0;
  const center = arcadeCamera(s).center;
  commandArcade(s,{type:'down'});
  commandArcade(s,{type:'up'});
  for (let i=0;i<180 && !s.duel.last;i++) advance(s);
  return center;
}

for (const kind of ['chalk','ink','flare']) for (const second of [false,true]) {
  test(`Free Protest · ${kind} reaches the ${second?'custody':'medical'} van across the verge once`, () => {
    const s = start();
    const {player}=s.duel;
    const van=second?s.duel.van.custody:s.duel.van;
    const other=second?s.duel.van:s.duel.van.custody;
    const stock = player.ammo[kind];
    assert.equal(play(s,kind,second?custodyBayFor():vanBay).van,true);
    const event = s.duel.last;
    assert.equal(event.van,true);
    assert.equal(!!event.custody,second);
    assert.ok(!other.cracked && !vanLit(other,s.elapsed));
    assert.equal(event.target,null);
    assert.equal(event.vehicle,undefined);
    assert.equal(event.result,'hit');
    assert.equal(event.material,kind==='flare' ? 'metal' : 'glass');
    assert.equal(van.cracked,kind!=='flare');
    assert.equal(vanLit(van,s.elapsed),kind==='flare');
    assert.equal(player.ammo[kind],stock-1);
    assert.match(s.duel.message,/Furgon/);
    for (let i=0;i<36;i++) advance(s);
    assert.equal(s.duel.sounds.filter(e=>e.van).length,1);
    assert.equal(s.duel.zones.length,0);
    assert.equal(s.duel.score,0);
  });
}

test('a divider, the original kerb for character sweeps and the first body take priority', () => {
  const s=start(), eye={x:0,y:1.5,z:vanBay.z}, end={x:vanBay.x,y:1.5,z:vanBay.z};
  assert.equal(sweep(s,eye,end,.32,null).material,'wall');
  assert.equal(sweep(begin(0,false,preset('sandbox')),eye,end).material,'wall');
  const remote=start();
  remote.player.z = -65;
  assert.equal(sweep(remote,eye,end).material,'wall');
  const actor=s.duel.actors.find(a=>a.faction==='police');
  Object.assign(actor,{x:end.x*.4,z:end.z,hidden:false});
  assert.equal(sweep(s,eye,end).target,actor.id);
  assert.equal(sweep(s,eye,end).van,undefined);
  s.duel.walls.push({minX:-2,maxX:-2,minY:0,maxY:4,minZ:vanBay.z-3,maxZ:vanBay.z+3,material:'wall'});
  const center=play(s,'ink');
  assert.equal(center.material,'wall');
  assert.equal(s.duel.last.van,undefined);
  assert.equal(s.duel.van.cracked,false);
});

test('the parked view retains glass through re-entry while light expires on the same clock and never stacks', () => {
  const s=start(), van=s.duel.van;
  play(s,'chalk');
  const action={kind:'flare',author:-1};
  assert.equal(markStreet(s,{...action,author:1},{van:true}),false);
  assert.ok(markStreet(s,action,{van:true}));
  assert.ok(vanLit(van,s.elapsed));
  const began=van.litAt;
  for (let i=0;i<60;i++) advance(s);
  assert.ok(markStreet(s,action,{van:true}));
  assert.equal(van.litAt,began);
  s.player.z=0;
  assert.ok(walkOut(s));
  assert.equal(s.tour.life.records[s.tour.district].van,van);
  assert.ok(joinTour(s));
  assert.equal(s.duel.van,van);
  step(s,{x:0,y:0},0);
  assert.ok(vanLit(van,s.elapsed));
  assert.equal(vanLit(van,began+vanLightSeconds),false);
  s.player.z=0;
  assert.ok(walkOut(s));
  for (let i=0;i<vanLightSeconds/tick;i++) advance(s);
  assert.ok(joinTour(s));
  assert.equal(vanLit(s.duel.van,s.elapsed),false);
  assert.ok(s.duel.van.cracked);
  assert.match(statusLabel(s,{van:true}),/Xhama/);
  assert.deepEqual(start().duel.van,{cracked:false,litAt:-1,custody:{cracked:false,litAt:-1}});
});

test('a heavily depleted line boards, withdraws, then disembarks without using the custody door',()=>{
  const s=begin(0,false,{...preset('free'),district:4,count:60,tension:10});
  s.nextEffect=Infinity;
  s.session.director.duration=100;
  const {crowd}=s.session,{van}=s.duel;
  const responders=crowd.agents.filter(a=>a.side<0);
  for (const a of responders.slice(0,6)) a.condition.load=.45;
  const positions=new Set(),ids=new Set();
  let opened=false,moving=false;
  const home=vanBayFor(4);
  let last=home.z;
  for (let i=0;i<2400;i++) {
    advance(s);
    const task=van.withdrawal;
    if (!task && moving && !responders.some(a=>a.shuttleSeat)) break;
    if (task) {
      assert.equal(task.label,'Kuvendi');
      positions.add(task.phase);
      for (const id of task.seated) ids.add(id);
    }
    opened ||= van.doorOpen>0;
    assert.ok(!van.custody.doorOpen && van.custody.doorOwner==null);
    if (van.transit) {
      assert.ok(opened && ids.size>0 && van.doorOwner==null && van.doorOpen===0);
      assert.ok(Math.abs(van.transit.z-last)<7*tick);
      for (const id of ids) {
        const officer=crowd.agents[id];
        assert.ok(officer.boarded && officer.hidden && officer.shuttleSeat);
        assert.ok(Math.abs(officer.z-van.transit.z)<.4);
      }
      last=van.transit.z;
      if (!moving && Math.abs(last-home.z)>3) {
        moving=true;
        const lens={x:home.x-2.8,y:1.5,z:last+2.5};
        const end={...lens,x:home.x};
        assert.ok(cameraBlocked(s,lens,end,.05));
        step(s,{x:0,y:0},0);
        assert.equal(van.transit.z,last);
      }
    }
  }
  assert.ok(opened && moving && ids.size===2);
  assert.deepEqual([...positions],['collect','out','guard','back']);
  assert.ok(!van.transit && !van.withdrawal && !van.doorOpen);
  assert.equal(crowd.evacuated,0);
  assert.equal(crowd.takenIn,0);
  for (const id of ids) {
    const a=crowd.agents[id];
    assert.ok(!a.boarded && !a.hidden && !a.boarding && !a.shuttleSeat);
  }
});
