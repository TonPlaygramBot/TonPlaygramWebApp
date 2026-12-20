import {test} from 'node:test';
import assert from 'node:assert/strict';
import {WORLD} from '../webapp/src/games/tiranastreets-november/shared/world.mjs';
import {begin, step} from '../webapp/src/games/tiranastreets-november/revolucion/campaign.mjs';
import {toLocal, toWorld} from '../webapp/src/games/tiranastreets-november/revolucion/cityWalk.mjs';
import {preset} from '../webapp/src/games/tiranastreets-november/revolucion/session.mjs';
import {clearBays} from '../webapp/src/games/tiranastreets-november/revolucion/districtLife.mjs';
import {clearOutlet} from '../webapp/src/games/tiranastreets-november/revolucion/arcadePhysics.mjs';
import {tick} from '../webapp/src/games/tiranastreets-november/revolucion/fixedClock.mjs';
import {beginCustody} from '../webapp/src/games/tiranastreets-november/revolucion/custody.mjs';
import {createTrucks,moveTrucks,supplyWave,flowSeconds} from '../webapp/src/games/tiranastreets-november/revolucion/waterCycle.mjs';
import {toptaniIndex as area,toptaniRails} from '../webapp/src/games/tiranastreets-november/revolucion/toptani.mjs';

const start=()=>begin(0,false,{...preset('free'), district:area,count:100});
const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const local=([x,z])=>toLocal(area,{x,z});

test('the new gathering faces the mall turn and the second railing crosses the mapped promenade',()=>{
  const s=start(), mall=WORLD.buildings.find(b=>b.id==='177186612');
  const focus=s.session.director.focus;
  assert.ok(mall.p.map(local).some(p=>p.x>9 && p.x<18 && Math.abs(p.z-focus.z)<2));
  assert.ok(Math.abs(toptaniRails[0].z-focus.z)<2);
  const entrance=WORLD.roads.find(r=>r.name==='Shëtitorja Murat Toptani' && r.a[0]===344.04);
  const door=local(entrance.a);
  const [street,side,gate]=s.trucks;
  assert.ok(Math.abs(street.x)<3.1 && street.z<focus.z);
  assert.ok(side.x>9 && side.x<18 && side.z<focus.z);
  const [, ,a,b]=toptaniRails;
  const centre={x:(a.x+b.x)/2,z:(a.z+b.z)/2};
  assert.ok(Math.abs(distance(door,centre)-5.5)<.02);
  assert.ok(Math.abs(distance(door,gate)-7.6)<.02);
  assert.ok(gate.reserveUnit && !street.reserveUnit && !side.reserveUnit);
});

test('the Kalaja source sees across the lane edge, but not a solid wall',()=>{
  const s=start(), target={x:4,z:-48}, side=s.trucks[1];
  assert.equal(clearOutlet(s,target,side),true);
  s.duel.walls=[{minX:6,maxX:7,minZ:-65,maxZ:-45,minY:0,maxY:4,material:'wall'}];
  assert.equal(clearOutlet(s,target,side),false);
});

test('fixed posts keep their full footprint through resupply and the gate stays in reserve',()=>{
  const trucks=createTrucks(0,area);
  const initial=trucks.map(({x,z,yaw})=>({x,z,yaw}));
  for (const t of trucks) {
    assert.equal(supplyWave(t,.25,.25),!t.reserveUnit);
    supplyWave(t,flowSeconds,flowSeconds-.25);
  }
  for(let i=0;i<17;i++) {
    for(const [idx,t] of trucks.entries()) {
      assert.equal(t.state,t.reserveUnit?'parked':'supplying');
      assert.equal(t.offStreet,false);
      assert.deepEqual({x:t.x,z:t.z,yaw:t.yaw},initial[idx]);
    }
    moveTrucks(trucks,1);
  }
  assert.ok(trucks.every(t=>t.state==='parked' && t.water===1));
  const gate=trucks[2];
  const tour={district:5,life:{records:[{index:area,trucks}]}};
  const approach=d=>toLocal(5,toWorld(area,{x:gate.x-Math.sin(gate.yaw)*d,z:gate.z-Math.cos(gate.yaw)*d}));
  for (const kart of [false,true]) {
    const blocked=clearBays(tour,approach(5),approach(3),kart);
    assert.ok(distance(approach(0),blocked)>3.8);
  }
});

test('an escort started on the mall side of the barrier walks through a real opening to the custody van',()=>{
  const s=start(),a=s.duel.actors[0],p=s.player;
  Object.assign(p,{x:-3,z:-43.3});
  Object.assign(a,{x:-3.7,z:-43.3});
  s.outcome='arrested';
  beginCustody(s,a,p);
  let crossed=false;
  for(let i=0;i<2400 && p.custodyPose;i++){
    const prev=p.z;
    step(s,{x:0,y:0},tick);
    if(prev>toptaniRails[0].z && p.z<=toptaniRails[0].z){
      crossed=true;
      assert.ok(Math.abs(p.x)<1.35 || p.x< -6.55 || p.x>6.8);
    }
  }
  assert.ok(crossed && s.session.inCustody);
  assert.equal(s.session.crowd.takenIn,1);
});
