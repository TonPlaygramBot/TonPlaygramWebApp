import assert from 'node:assert/strict';
import test from 'node:test';
import {begin,step} from '../webapp/src/games/tiranastreets-november/revolucion/campaign.mjs';
import {createCrowd,stepCrowd} from '../webapp/src/games/tiranastreets-november/revolucion/crowdSim.mjs';
import {preset} from '../webapp/src/games/tiranastreets-november/revolucion/session.mjs';
import {tick} from '../webapp/src/games/tiranastreets-november/revolucion/fixedClock.mjs';

test('both boulevard stops release visitors before the march passes through their bays',()=>{
  const s=begin(0,false,{...preset('free'),district:1,count:60});
  const {crowd,director}=s.session;
  const marchers=crowd.agents.filter(a=>a.side>0), officers=crowd.agents.filter(a=>a.side<0);
  const visitor=officers.find(a=>a.baySide===1);
  const attendant=officers.find(a=>a.fleetSlot===0);
  let nearest=Infinity, distance=0, samples=0, visited=false;
  // Run the actual seeded route, including parked vehicles, care work and
  // the stop between marches. No player input or repositioned agents.
  for(let i=0;i<23*60;i++){
    step(s,{x:0,y:0},tick);
    if(visitor.bayIndex===1)visited=true;
    for(const a of marchers){
      for(const b of officers)nearest=Math.min(nearest,Math.hypot(a.x-b.x,a.z-b.z));
      if(director.event==='march' && director.focus.z<-18.5){
        distance+=Math.hypot(a.x-a.goal.x,a.z-a.goal.z);
        samples++;
      }
    }
  }
  assert.ok(visited && visitor.bayIndex!==1);
  // The formation has passed its initial bay. Both mobile units follow
  // the line instead of returning to that empty stretch of boulevard.
  assert.ok(director.focus.z<s.trucks[0].formation.front-6);
  for (const t of s.trucks.slice(0,2)) {
    // A returning truck is still behind its assigned moving bay.
    assert.ok(t.z<=t.homeZ && t.homeZ<director.focus.z && t.homeZ+3.5>director.focus.z-2);
  }
  assert.ok(attendant.goal.z<director.focus.z);
  assert.ok(nearest>=1.75,`minimum distance ${nearest}`);
  assert.ok(samples>0 && distance/samples<2,`mean distance to slot ${distance/samples}`);
});

test('individual jitter cannot start a group approach before a shared cue',()=>{
  const crowd=createCrowd(100,2027,70,0,true);
  const frame={mode:'free',event:'gather',time:0,tension:70,stage:0,
    focus:{x:0,z:-10},player:{x:0,z:0,vx:0,vz:0},trucks:[],hazards:[]};
  assert.ok(crowd.agents.some(a=>a.tension>72));
  function advance(ticks){
    let peak=0;
    for(let i=0;i<ticks;i++){
      frame.time+=tick;
      stepCrowd(crowd,frame,tick);
      peak=Math.max(peak,crowd.metrics.contacts);
    }
    return peak;
  }
  advance(1);
  assert.ok(crowd.agents.every(a=>!a.closing));
  assert.equal(advance(120),0);
  frame.event='clash';
  assert.ok(advance(180)>0);
  frame.event='calm';
  advance(180);
  assert.ok(crowd.agents.every(a=>!a.closing && !a.touching));
});
