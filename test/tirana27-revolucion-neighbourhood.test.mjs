import assert from 'node:assert/strict';
import test from 'node:test';
import {begin, effects, joinTour, step} from '../webapp/src/games/tiranastreets-november/revolucion/campaign.mjs';
import {preset, stepSession} from '../webapp/src/games/tiranastreets-november/revolucion/session.mjs';
import {walkOut} from '../webapp/src/games/tiranastreets-november/revolucion/cityTour.mjs';
import {createCrowd,stepCrowd} from '../webapp/src/games/tiranastreets-november/revolucion/crowdSim.mjs';
import {createTrucks} from '../webapp/src/games/tiranastreets-november/revolucion/waterCycle.mjs';
import {resetLiveContact} from '../webapp/src/games/tiranastreets-november/revolucion/contact.mjs';

const tick=1/60;
const city=()=>begin(0,false,{...preset('free'),district:1,count:30});
const idle={x:0,y:0};

test('manual entry retains carried items but never repeats a held input',()=>{
  const s=city();
  s.duel.player.selected='bloom';
  s.duel.held=true;
  const stock={...s.duel.player.ammo};
  assert.ok(walkOut(s));
  assert.equal(s.tour.kit,'bloom');
  assert.equal(s.duel.player.selected,null);
  step(s,idle,tick);
  assert.equal(s.tour.streetKit.current,'bloom');
  Object.assign(s.player,{x:0,z:0});
  assert.ok(joinTour(s));
  assert.equal(s.duel.player.selected,'bloom');
  assert.equal(s.duel.held,false);
  assert.equal(s.duel.player.action,null);
  assert.deepEqual(s.duel.player.ammo,stock);
});

test('the bay attendants have stable identities, release returning bays and respect the march buffer',()=>{
  for(const count of [30,60,100]){
    const crowd=createCrowd(count,27,40,1,true);
    const frame={mode:'free',player:{x:0,z:0,vx:0,vz:0},time:0,event:'march',
      tension:40,focus:{x:0,z:-10},stage:0,trucks:createTrucks(0),hazards:[]};
    stepCrowd(crowd,frame,tick);
    const crew=crowd.agents.filter(a=>a.fleetSlot>=0);
    assert.ok(crew.length>0 && crew.every(a=>a.unit==='fnsh'));
    assert.equal(new Set(crew.map(a=>a.fleetSlot)).size,crew.length);
    const lead=crew.find(a=>a.fleetSlot===0);
    assert.ok(Math.abs(lead.goal.z-frame.trucks[0].z)<1);
    const bystanders=crowd.agents.filter(a=>a.side>0 && !a.dispersing && !a.closing);
    assert.ok(bystanders.length>0);
    assert.ok(bystanders.every(a=>a.goal.z>frame.focus.z+2));
    frame.trucks[0].offStreet=true;
    frame.event='chant';
    stepCrowd(crowd,frame,tick);
    assert.ok(Math.abs(lead.goal.z-frame.trucks[0].z)>1);
    assert.equal(crowd.agents[lead.id].fleetSlot,0);
  }
});

function encounter(){
  const s=city();
  const list=s.session.crowd.agents;
  const a=list.find(b=>b.side<0 && b.fleetSlot===-1);
  const p=list.find(b=>b.side>0 && !b.helper);
  for(const b of list)Object.assign(b,{x:3,z:-34,vx:0,vz:0});
  Object.assign(a,{x:0,z:-8});
  Object.assign(p,{x:0,z:-7});
  return {s,a,p};
}
test('linked steps run during the confirmed hold only and clear on release',()=>{
  const {s,a,p}=encounter();
  Object.assign(s.contact,{attendingId:a.id,marcherId:p.id,marcherPhase:'hold',stepX:.62,stepZ:0});
  a.paired=p.paired=true;
  stepSession(s,idle,tick,effects);
  assert.ok(a.vx>0 && p.vx>0);
  assert.ok(Math.abs(a.vx-p.vx)<1e-6);
  resetLiveContact(s);
  assert.equal(s.contact.stepX,0);
  assert.ok(!p.paired && !a.paired);
});

test('only real unbraced collisions cost health, once per recovery window',()=>{
  for(const speed of [0,5]){
    const {s,a,p}=encounter();
    p.z=-24;
    const initial=s.duel.player.health;
    const collide=()=>{
      Object.assign(s.player,{x:0,z:-7.42,vx:0,vz:-speed});
      Object.assign(a,{x:0,z:-8,vx:0,vz:0});
      stepSession(s,idle,tick,effects);
    };
    collide();
    const after=s.duel.player.health;
    assert.ok(speed ? after<initial : after===initial);
    collide();
    assert.equal(s.duel.player.health,after);
  }
});
