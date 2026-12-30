import test from 'node:test';
import assert from 'node:assert/strict';
import {begin,step} from '../webapp/src/games/tiranastreets-november/revolucion/campaign.mjs';
import {withdrawToVan} from '../webapp/src/games/tiranastreets-november/revolucion/vanWithdrawal.mjs';
import {legInjury} from '../webapp/src/games/tiranastreets-november/revolucion/evacuation.mjs';

const dt=1/60, idle={x:0,y:0};
const tick=s=>step(s,idle,dt,true);
function scene(career=true) {
  const s=begin(0,false,{career,mode:'free',count:30,district:0,seed:123});
  s.nextEffect=Infinity;
  s.session.director.duration=100;
  for (let i=0;i<15;i++) tick(s);
  return s;
}

test('the last few healthy officers run to a single sliding door without taking the custody van or inflating casualties',()=>{
  const s=scene(),{crowd}=s.session,{van}=s.duel;
  const roster=crowd.agents.slice();
  const foot=roster.filter(a=>a.side<0 && !a.mounted), officers=foot.slice(-3);
  assert.ok(foot.length>=9);
  for (const a of foot.slice(0,-3)) Object.assign(a,{hidden:true,visible:false,inTransit:true,withdrawn:true,boarded:true});
  const doors=new Set();
  let running=false;
  for (let i=0;i<60*14;i++) {
    tick(s);
    assert.equal(van.custody.doorOwner,undefined);
    if (van.doorOwner!=null) {
      doors.add(van.doorOwner);
      const passenger=roster[van.doorOwner];
      assert.ok(passenger.boarding && passenger.shuttleSeat && !passenger.hidden);
    }
    running ||= officers.some(a=>a.retiring && a.shuttlePath && Math.hypot(a.vx,a.vz)>4);
  }
  assert.ok(running);
  assert.deepEqual(doors,new Set(officers.map(a=>a.id)));
  for (const a of officers) assert.ok(a.withdrawn && a.inTransit && a.hidden && a.boarded && !a.boarding);
  assert.equal(crowd.line.officersHurt,foot.length-3);
  assert.equal(crowd.evacuated,0);
  assert.equal(crowd.line.retirements.length,0);
  assert.equal(crowd.agents.length,roster.length);
  assert.ok(roster.every((a,i)=>crowd.agents[i]===a));
});

test('a disarmed officer physically boards once and stays off duty beyond the normal recovery timer',()=>{
  const s=scene(),c=s.session.crowd, a=c.agents[0];
  s.duel.engaged=true;
  a.duel.shieldShock=.22;
  for (let i=0;i<12;i++) tick(s);
  assert.ok(!a.shieldLost && !a.retiring);
  for (let i=0;i<3;i++) tick(s);
  assert.ok(a.shieldLost && a.retiring);
  assert.equal(c.kit.drops.filter(d=>d.shieldOnly).length,1);
  assert.equal(withdrawToVan(s,a),false);
  assert.ok(!a.hidden && !a.inTransit);
  let stepped=false;
  for(let i=0;i<60*16;i++) {
    tick(s);
    stepped ||= a.boardRise>0 && a.duck>0 && !a.hidden;
  }
  assert.ok(stepped && a.withdrawn && a.hidden && a.inTransit);
  assert.equal(c.line.officersHurt,0);
  assert.ok(!c.line.recallPatrols && !s.duel.van.withdrawal);
  assert.equal(withdrawToVan(s,a),false);
});

test('shield recall waits for a free officer and gives way to an injury in transit',()=>{
  const s=scene(),a=s.session.crowd.agents[0];
  a.shieldLost=true;
  a.paired=true;
  assert.equal(withdrawToVan(s,a),false);
  a.paired=false;
  tick(s);
  assert.ok(a.retiring && a.fallingBack);
  legInjury(s,a);
  tick(s);
  assert.ok(a.limping && a.extraction && !a.retiring && !a.shuttlePath);
});

test('a burnt-out van cannot collect officers and arcade never activates Career retirement',()=>{
  const s=scene(),a=s.session.crowd.agents[0];
  assert.ok(withdrawToVan(s,a));
  s.duel.van.charred=true;
  tick(s);
  assert.ok(!a.retiring && !a.shuttlePath && !a.hidden && !a.withdrawn);
  assert.equal(withdrawToVan(s,a),false);
  const other=scene(false);
  assert.equal(withdrawToVan(other,other.session.crowd.agents[0]),false);
});
