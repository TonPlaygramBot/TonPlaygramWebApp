import test from 'node:test';
import assert from 'node:assert/strict';
import { begin } from './campaign.mjs';
import { preset } from './session.mjs';
import { tick } from './fixedClock.mjs';
import { launchKartMist, stepLight, starGesture, mistLifetime, capsuleRestY } from './mistLight.mjs';
import { stepSupportKart } from './supportKart.mjs';
import { readLightCues } from './crowdLights.mjs';
import { CareerMarch } from '../street-career/city/careerMarch.mjs';
import { districts, toWorld } from './cityWalk.mjs';

function lane(side=0,career=true) {
  const s=begin(0,false,{...preset('free'),career,count:30});
  for (const a of [...s.duel.actors,...s.session.field.press.crew]) a.hidden=true;
  const officer=s.duel.actors.find(a=>a.unit==='fnsh' && !a.mounted);
  Object.assign(officer,{hidden:false,x:0,z:-12});
  Object.assign(s.player,{x:side,z:-6});
  s.duel.player.selected='chalk';
  Object.assign(s.session.director.focus,{x:0,z:-6});
  s.starMist.glove.taken=true;
  return {s,l:s.duel.light,officer};
}
function shoot(s,source) {
  const l=s.duel.light;
  if (source==='kart') assert.ok(launchKartMist(l,{x:0,y:1.9,z:-11},{x:0,z:-6}));
  else {
    l.source=source;
    stepLight(s,{},9);
  }
  assert.equal(l.phase,'arrive');
  l.chime=null;
}
function advance(s,phase,dt=tick) {
  for (let i=0;i<5/dt && s.duel.light.phase!==phase;i++) {
    s.elapsed+=dt;
    stepLight(s,{},dt);
  }
  assert.equal(s.duel.light.phase,phase);
}

test('an idle equipped player intercepts the real quad, drone and foot arcs, including either side cap',()=>{
  for (const source of ['kart','drone','fnsh']) for (const dt of [1/30,1/60,1/120]) {
    const side=source==='fnsh' ? 0 : dt===1/30 ? -1.24 : dt===1/60 ? 0 : 1.24;
    const {s,l,officer}=lane(side);
    shoot(s,source);
    const boost=s.boost;
    advance(s,'held',dt);
    assert.ok(l.reflected && !l.spent);
    assert.equal(l.vents.length,0);
    assert.ok(Math.abs(l.x-side)<.001);
    assert.equal(s.session.field.patrolHits.canister,0);
    assert.equal(s.duel.player.health,100);
    stepLight(s,{},.18);
    assert.equal(starGesture(l,-1),1);
    advance(s,'return',dt);
    assert.equal(l.toZ,officer.z);
    assert.equal(l.toX,officer.x);
    assert.equal(l.chime,null);
    advance(s,'cloud',dt);
    assert.ok(Math.abs(l.z-officer.z)<.65);
    assert.ok(Math.abs(l.y-capsuleRestY)<1e-6);
    assert.equal(l.chime.kind,'flare');
    assert.equal(s.boost,boost);
    assert.deepEqual(s.events,['pickup','rally']);
    const frame={blockers:s,time:s.elapsed};
    readLightCues(s.session.crowd,frame);
    assert.equal(officer.lightStep.ring,true);
    const end=officer.lightStep.end;
    Object.assign(s.player,{x:l.x,z:l.z});
    for (let i=0;i<12;i++) {
      stepLight(s,{use:true},dt);
      frame.time+=dt;
      readLightCues(s.session.crowd,frame);
    }
    assert.equal(l.phase,'cloud');
    assert.equal(officer.lightStep.end,end);
    assert.deepEqual(s.events,['pickup','rally']);
    stepLight(s,{},mistLifetime);
    assert.equal(l.phase,'idle');
    assert.ok(!l.reflected && !l.spent);
  }
});

test('a grounded cap shares the original cloud expiry and cannot replay a burst',()=>{
  const {s,l}=lane(3);
  shoot(s,'kart');
  advance(s,'cloud');
  const cap=l.vents[1];
  assert.equal(l.chime.kind,'flare');
  l.chime=null;
  stepLight(s,{},2);
  Object.assign(s.player,{x:cap.x,z:cap.z});
  stepLight(s,{},tick);
  assert.equal(l.phase,'held');
  assert.equal(l.x,cap.x);
  assert.equal(l.z,cap.z);
  assert.ok(l.spent);
  assert.equal(l.vents.length,0);
  advance(s,'cloud');
  assert.equal(l.chime,null);
  assert.ok(l.age>3 && l.age<3.6);
  stepLight(s,{},mistLifetime-l.age+.01);
  assert.equal(l.phase,'idle');
});

test('a wall or interrupted grip stops the return and never grants a second pickup',()=>{
  for (const block of ['wall','custody','rescue','action','stun','unequip']) {
    const {s,l}=lane();
    shoot(s,'drone');
    advance(s,'held');
    if (block==='wall') {
      advance(s,'return');
      s.duel.walls.push({minX:-3,maxX:3,minY:0,maxY:5,minZ:-9.1,maxZ:-9,material:'wall'});
    } else if (block==='custody') s.player.custodyPose={};
    else if (block==='rescue') s.session.field.player.rescue='waiting';
    else if (block==='action') s.duel.player.action={kind:'chalk',spent:true};
    else if (block==='stun') s.duel.player.stun=.2;
    else s.starMist.glove.taken=false;
    advance(s,'cloud');
    assert.ok(l.z> -9);
    assert.deepEqual(s.events,block==='wall' ? ['pickup','rally'] : ['pickup']);
    assert.equal(s.session.field.patrolHits.canister,0);
  }
});

test('Career only intercepts a reachable cap with an idle, gloved hand',()=>{
  for (const block of ['no glove','legacy','busy','guard','spectator','custody','rescue','wall','distance']) {
    const {s,l}=lane(3,block!=='legacy');
    Object.assign(l,{phase:'cloud',x:3,y:capsuleRestY,z:-6.7});
    if (block==='no glove') s.starMist.glove.taken=false;
    if (block==='busy') s.duel.player.action={kind:'chalk'};
    if (block==='guard') s.duel.player.guard=1;
    if (block==='spectator') s.session.camera.kind='spectator';
    if (block==='custody') s.player.custodyPose={};
    if (block==='rescue') s.session.field.player.rescue='aboard';
    if (block==='wall') s.duel.walls.push({minX:2,maxX:4,minY:0,maxY:4,minZ:-6.35,maxZ:-6.3,material:'wall'});
    if (block==='distance') l.x=4.4;
    stepLight(s,{},tick);
    assert.equal(l.phase,'cloud',block);
    assert.ok(!l.reflected);
  }
});

test('quad launch cues use the muzzle once per passenger, with no extra generic gas cue',()=>{
  for (const [side,kind] of [[-4.5,'gas'],[4.29,'rubber']]) {
    const {s,l}=lane(side);
    s.duel.player.action={kind:'chalk',spent:true,phase:'active'};
    stepSupportKart(s,tick);
    s.duel.player.action=null;
    assert.equal(s.duel.sounds.length,0);
    for (let i=0;i<48;i++) stepSupportKart(s,tick);
    assert.equal(s.duel.sounds.length,1);
    const event=s.duel.sounds[0];
    assert.equal(event.kind,'quadLaunch');
    assert.equal(l.chime,null);
    assert.ok(Math.sign(event.x)===Math.sign(side));
    if (kind==='gas') {
      assert.equal(l.source,'kart');
      advance(s,'held');
      assert.equal(s.session.field.patrolHits.canister,0);
    } else assert.ok(s.session.field.supportKarts[1].round.active);
  }
});

test('live CareerMarch keeps selected gear during the catch, blocks a conflicting attack and clears upon exit',()=>{
  const m=new CareerMarch({district:1,serial:123,phase:'riot'},30);
  const pos=toWorld(1,{x:0,z:-6}), yaw=districts[1].yaw;
  assert.ok(m.join(pos,yaw,0));
  const s=m.state, l=s.duel.light;
  const play=()=>m.play(tick,pos,{x:0,y:0,yaw,pitch:0},false);
  s.starMist.glove.taken=true;
  Object.assign(l,{phase:'cloud',x:0,y:capsuleRestY,z:-6.55});
  play();
  assert.ok(l.reflected && s.duel.player.gloveBusy);
  assert.equal(s.duel.player.selected,'chalk');
  const ammo=s.duel.player.ammo.chalk;
  m.input('fire',true);
  play();
  m.input('fire',false);
  assert.equal(s.duel.player.action,null);
  assert.equal(s.duel.player.ammo.chalk,ammo);
  m.leave();
  assert.ok(!s.duel.player.gloveBusy);
  assert.equal(s.duel.light.phase,'idle');
  assert.equal(s.duel.light.reflected,false);
});
