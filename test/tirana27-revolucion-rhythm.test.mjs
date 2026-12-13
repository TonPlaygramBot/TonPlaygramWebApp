import test from 'node:test';
import assert from 'node:assert/strict';
import { preset, startSession } from '../webapp/src/games/tiranastreets-november/revolucion/session.mjs';
import { districts } from '../webapp/src/games/tiranastreets-november/revolucion/cityWalk.mjs';
import { stepCrowd } from '../webapp/src/games/tiranastreets-november/revolucion/crowdSim.mjs';
import { frontBeat, stepRhythm } from '../webapp/src/games/tiranastreets-november/revolucion/crowdRhythm.mjs';

const march = (count=60,district=0) => startSession({...preset('free'),count,district}).crowd;
const frame = () => ({mode:'free',player:{x:0,z:-65,vx:0,vz:0},event:'gather',
  focus:{x:0,z:-16},time:0,stage:0,trucks:[],hazards:[],tension:48});
const tick=1/60;
function advance(crowd,f,event,ticks) {
  f.event=event;
  for(let i=0;i<ticks;i++) {
    f.time+=tick;
    stepCrowd(crowd,f,tick);
  }
}

test('each street has its own central helmet and seeded chorus, without displacing volunteers',()=>{
  for (const count of [30,60,100]) for (const district of districts.keys()) {
    const c=march(count,district);
    const group=c.agents.filter(a=>a.part);
    const eligible=c.agents.filter(a=>a.side>0 && !a.helper);
    assert.equal(group.length,Math.min(18,eligible.length));
    assert.ok(group.every(a=>a.side>0 && !a.helper));
    const lead=group.find(a=>a.frontRow===0);
    assert.equal(lead.part,'lead');
    assert.equal(Math.abs(lead.offset),Math.min(...eligible.filter(a=>a.depth<.5).map(a=>Math.abs(a.offset))));
    assert.ok(eligible.filter(a=>!a.part).every(a=>a.depth>=Math.max(...group.map(b=>b.depth))));
    assert.deepEqual(c.agents.map(a=>a.frontRow),march(count,district).agents.map(a=>a.frontRow));
    if (group.length===18) assert.deepEqual(['lead','flag','sign','voice','light','echo'].map(
      part=>group.filter(a=>a.part===part).length),[1,3,4,4,3,3]);
    assert.equal(frontBeat(lead,0),0);
    lead.state='chant';
    assert.ok(frontBeat(lead,.3)>frontBeat(lead,2.2));
    lead.scattered=true;
    assert.equal(frontBeat(lead,0),0);
  }
  const practice=startSession(preset('sandbox')).crowd;
  assert.equal(practice.rhythm.active,false);
  assert.ok(practice.agents.every(a=>!a.part));
});

test('a sustained crowd cue moves actors out and back in staggered waves, with pause and repeatable replay',()=>{
  function run() {
    const c=march(), f=frame(), row=c.agents.filter(a=>a.part);
    const ids=row.map(a=>a.id);
    const meanZ=()=>row.reduce((s,a)=>s+a.z,0)/row.length;
    advance(c,f,'gather',300);
    const base=meanZ();
    advance(c,f,'disperse',28);
    assert.equal(c.rhythm.phase,'spread');
    assert.ok(row.some(a=>a.scatter>0) && row.some(a=>!a.scatter));
    assert.ok(c.agents.filter(a=>a.helper || a.side<0).every(a=>!a.scattered));
    const paused=structuredClone(c);
    stepCrowd(c,f,0);
    assert.deepEqual(c,paused);
    advance(c,f,'disperse',152);
    assert.ok(meanZ()>base+2);
    advance(c,f,'gather',36);
    assert.equal(c.rhythm.phase,'return');
    advance(c,f,'gather',480);
    assert.equal(c.rhythm.phase,'steady');
    assert.equal(c.rhythm.cycle,1);
    assert.ok(Math.abs(meanZ()-base)<1.4);
    assert.ok(row.every(a=>!a.returning && !a.scattered && !a.scatter));
    assert.deepEqual(c.agents.filter(a=>a.part).map(a=>a.id),ids);
    return row.map(a=>[a.x,a.z,a.state]);
  }
  assert.deepEqual(run(),run());
});

test('pressure uses completed samples, care overrides movement and a repeated cue resumes the same cycle',()=>{
  const c=march(), other=march(30,1), f=frame();
  f.tension=78;
  f.event='clash';
  c.metrics.stumbles=1;
  const [held,helped,member]=c.agents.filter(a=>a.part);
  held.held=true;
  for(let i=0;i<60;i++) stepRhythm(c,f,tick);
  assert.equal(c.rhythm.phase,'steady');
  for(let i=0;i<110;i++) stepRhythm(c,f,tick);
  assert.equal(c.rhythm.phase,'spread');
  assert.equal(held.scattered,false);
  assert.ok(helped.scatter>0 && member.scatter>0);
  helped.injury=3;
  f.event='gather';
  for(let i=0;i<64;i++) stepRhythm(c,f,tick);
  assert.equal(c.rhythm.phase,'return');
  assert.equal(helped.scatter,0);
  assert.equal(helped.returning,false);
  f.event='disperse';
  stepRhythm(c,f,tick);
  assert.equal(c.rhythm.cycle,1);
  assert.equal(c.rhythm.phase,'spread');
  assert.equal(other.rhythm.phase,'steady');
  assert.equal(march().rhythm.cycle,0);
});
