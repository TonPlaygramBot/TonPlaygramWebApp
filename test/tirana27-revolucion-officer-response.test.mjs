import assert from 'node:assert/strict';
import test from 'node:test';
import {begin,step} from '../webapp/src/games/tiranastreets-november/revolucion/campaign.mjs';
import {preset} from '../webapp/src/games/tiranastreets-november/revolucion/session.mjs';
import {liveContact,resetLiveContact,warningTime} from '../webapp/src/games/tiranastreets-november/revolucion/contact.mjs';
import {officerRun} from '../webapp/src/games/tiranastreets-november/revolucion/officerResponse.mjs';
import {thinkArcade} from '../webapp/src/games/tiranastreets-november/revolucion/arcadeMind.mjs';
import {commandArcade} from '../webapp/src/games/tiranastreets-november/revolucion/arcade.mjs';
import {fixedClock,tick} from '../webapp/src/games/tiranastreets-november/revolucion/fixedClock.mjs';

const idle={x:0,y:0};
function street(tense=false) {
  const s=begin(0,false,{...preset('free'),count:30,tension:tense ? 76 : 48});
  s.nextEffect=Infinity;
  for (const a of s.duel.actors) {
    a.visible=a.id<4;
    if (a.visible) Object.assign(a,{x:[0,-2.3,2.3,1][a.id],z:[-12,-12.25,-12.25,-12.55][a.id],yaw:Math.PI});
  }
  Object.assign(s.player,{x:0,z:tense ? -9.15 : -7.65});
  return s;
}
function incident(s,overrides={}) {
  s.duel.engaged=true;
  s.duel.effects.push({id:55,kind:'ink',target:0,result:'hit',material:'body',author:-1,
    x:0,y:1,z:-12,age:0,dx:0,dz:-1,...overrides});
}

test('a witnessed hit brings two staggered runners to distinct stops and gives one owner a full warning',()=>{
  function replay(hz) {
    const s=street(), c=s.contact, clock=fixedClock(), speeds=new Map();
    incident(s);
    let owner=-1, warning=0, reach=0;
    for (let i=0;i<3*hz;i++) clock(1/hz,dt=>{
      step(s,idle,dt);
      if (s.session.crowd.tick===1) {
        assert.equal(c.responders.length,3);
        const [lead,b,d]=c.responders;
        assert.ok(lead.lead && !b.lead && !d.lead && !lead.delay && b.delay<d.delay);
        assert.ok(Math.hypot(b.x-d.x,b.z-d.z)>3);
        owner=lead.id;
      }
      if (c.approachId>=0) {
        assert.equal(c.approachId,owner);
        assert.equal(c.ownerId,-1);
        assert.equal(c.risk,0);
      }
      for (const a of s.duel.actors) {
        if (a.responding) speeds.set(a.id,Math.max(speeds.get(a.id)||0,Math.hypot(a.vx,a.vz)));
        if (a.id!==owner) assert.equal(a.duel.reach,0);
      }
      if (c.ownerId>=0) {
        assert.equal(c.ownerId,owner);
        const a=s.duel.actors[owner];
        const distance=Math.hypot(a.x-s.player.x,a.z-s.player.z);
        if (c.phase==='warn') {
          warning ||= s.elapsed;
          assert.ok(distance<1.45);
          assert.equal(a.duel.reach,0);
        } else if (!reach) {
          reach=s.elapsed;
          assert.ok(distance<=1.24);
          assert.equal(c.responders.length,0);
        }
      }
    });
    assert.equal(speeds.size,3);
    assert.ok([...speeds.values()].every(v=>v>2.6));
    assert.ok(warning>0 && reach-warning>=warningTime-tick);
    assert.equal(s.events.filter(e=>e==='lineWarning').length,1);
    return {owner,warning,reach,speeds};
  }
  const base=replay(60);
  for(const hz of [30,120]) assert.deepEqual(replay(hz),base);
});

test('a real blocked arcade shot triggers an approach while a quiet bystander remains free',()=>{
  const s=street(), c=s.contact;
  for (const input of [{type:'select',kind:'ink'},{type:'down'},{type:'up'}]) commandArcade(s,input);
  for (let i=0;i<75 && c.approachId<0;i++) step(s,idle,tick);
  assert.equal(s.duel.last.result,'blocked');
  assert.ok(c.incidentAt>0 && c.observedAt>0 && c.approachId>=0);
  assert.ok(c.responders.length>1 && c.risk===0);
  const quiet=street();
  quiet.player.z=-9.15;
  for (let i=0;i<30;i++) step(quiet,idle,tick);
  assert.equal(quiet.contact.approachId,-1);
  assert.equal(quiet.contact.responders.length,0);
});

test('interruption drops the approach before reaching and a single action cannot restart it',()=>{
  const base=street();
  incident(base);
  step(base,idle,tick);
  for (const [why,apply] of Object.entries({
    dodge:s=>{s.session.dash=.1;}, observer:s=>{s.session.camera.kind='overview';},
    calm:s=>{s.session.director.event='calm';}, hidden:s=>{s.player.hidden=true;},
    level:s=>{s.player.level=1;}, tripped:s=>{s.duel.player.fall=.2;},
    wall:s=>s.duel.walls.push({minX:-9,maxX:9,minY:0,maxY:3,minZ:-10,maxZ:-10,material:'wall'}),
    withdrawal:(_,a)=>{a.fallingBack=true;}, injury:(_,a)=>{a.injury=2;}
  })) {
    const s=structuredClone(base), c=s.contact, a=s.duel.actors[c.approachId];
    assert.ok(officerRun(s,a),why);
    apply(s,a);
    assert.equal(officerRun(s,a),undefined,why);
    const paused=structuredClone(c);
    liveContact(s,0);
    assert.deepEqual(c,paused);
    liveContact(s,tick);
    assert.equal(c.approachId,-1,why);
    assert.equal(c.responders.length,0,why);
    assert.equal(c.risk,0,why);
    const clean=structuredClone(base);
    clean.contact=c;
    liveContact(clean,tick);
    assert.equal(c.approachId,-1,why);
  }
  resetLiveContact(base);
  assert.equal(base.contact.responders.length,0);
  assert.equal(base.contact.incidentAt,-10);
});

test('only a visible player incident alerts the street and distant impacts do not dispatch runners',()=>{
  for (const overrides of [{group:true},{author:1},{result:'miss'},{kind:'bloom'},{age:.5},{target:14}]) {
    const s=street();
    incident(s,overrides);
    step(s,idle,tick);
    assert.equal(s.contact.incidentAt,-10);
    assert.equal(s.contact.approachId,-1);
  }
  const distant=street();
  distant.player.z=0;
  incident(distant);
  step(distant,idle,tick);
  assert.ok(distant.contact.incidentAt>0);
  assert.equal(distant.contact.observedAt,-10);
  assert.equal(distant.contact.responders.length,0);
});

test('fallback officers face the gathering with guard only while steady and never claim a response',()=>{
  const s=street(true), a=s.duel.actors[0];
  a.fallingBack=true;
  step(s,idle,tick);
  assert.ok(s.contact.responders.every(r=>r.id!==a.id));
  s.duel.engaged=true;
  thinkArcade(s,tick,assert.fail);
  assert.equal(a.duel.brain.mode,'regroup');
  assert.equal(a.duel.brain.target,null);
  assert.ok(a.shield>0);
  for (const [obj,key,value] of [[a,'injury',1],[a,'yaw',0],[a.duel,'panelRest',1],
    [a.duel,'stamina',19],[a.duel,'balance',24],[a.duel,'reaction',.1]]) {
    const saved=obj[key];
    obj[key]=value;
    thinkArcade(s,tick,assert.fail);
    assert.equal(a.shield,0,key);
    obj[key]=saved;
  }
});
