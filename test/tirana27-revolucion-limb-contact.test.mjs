import test from 'node:test';
import assert from 'node:assert/strict';
import {begin,step} from '../webapp/src/games/tiranastreets-november/revolucion/campaign.mjs';
import {preset} from '../webapp/src/games/tiranastreets-november/revolucion/session.mjs';
import {sweep} from '../webapp/src/games/tiranastreets-november/revolucion/arcadePhysics.mjs';
import {commandArcade,finishArcade,kits,prepareArcade} from '../webapp/src/games/tiranastreets-november/revolucion/arcade.mjs';
import {liveContact} from '../webapp/src/games/tiranastreets-november/revolucion/contact.mjs';
import {sampleStreetPose,streetPose} from '../webapp/src/games/tiranastreets-november/revolucion/ensemblePose.mjs';
import {tick} from '../webapp/src/games/tiranastreets-november/revolucion/fixedClock.mjs';

function scene() {
  const s=begin(0,false,{...preset('free'),count:30,tension:10});
  for (const a of s.duel.actors) {
    a.visible=a.id<3;
    if (a.visible) Object.assign(a,{x:[0,-2,2][a.id],z:-10,yaw:Math.PI});
  }
  s.duel.engaged=true;
  s.nextEffect=Infinity;
  s.session.director.duration=100;
  return s;
}

test('stone sweeps follow the local height, bearing and relative motion of both FNSH legs',()=>{
  const s=scene(), a=s.duel.actors[0];
  const hit=(x,y,r=0,stone=true)=>sweep(s,{x,y,z:-9},{x,y,z:-11},r,-1,stone);
  for (const x of [-.17,.17]) {
    const contact=hit(x,.35);
    assert.ok(contact.leg);
    assert.equal(contact.legHit.side,-Math.sign(x));
    assert.equal(contact.legHit.height,.35);
    assert.ok(Math.abs(contact.legHit.angle)<.1);
  }
  assert.equal(hit(0,.35),null);
  assert.equal(hit(.30,.35),null);
  assert.ok(!hit(.17,1.2).leg);
  assert.ok(!hit(.17,.35,.09,false).leg);
  a.duel.facing=Math.PI/2;
  assert.equal(hit(0,.35).legHit.side,1);
  a.duel.facing=Math.PI;
  a.level=.74;
  assert.equal(hit(.17,.35),null);
  assert.ok(Math.abs(hit(.17,1.1).legHit.height-.36)<1e-6);
  a.level=0;
  a.duel.fall=1;
  assert.ok(!hit(.17,.35).leg);
  a.duel.fall=0;
  a.duel.prevX=-1;
  a.x=1;
  const point={x:0,y:.4,z:-10};
  const crossing=sweep(s,point,point,.09,-1,true);
  assert.ok(crossing.leg && crossing.t>0 && crossing.t<.5);
  assert.equal(crossing.legHit.side,-1);
});

test('a raised shield intercepts covered shots while the feet below its moving edge remain exposed',()=>{
  const s=scene(), [a]=s.duel.actors;
  for (const {radius} of [kits.chalk,kits.ink]) {
    const hit=(y)=>sweep(s,{x:.17,y,z:-9},{x:.17,y,z:-11},radius,-1,true);
    a.duel.guard=1;
    const panel=hit(.54-radius+.01);
    assert.equal(panel.material,'shield');
    assert.ok(!panel.leg && !panel.head && !panel.legHit);
    assert.ok(hit(.54-radius-.01).leg);
    a.duel.guard=.5;
    assert.equal(hit(.32).material,'shield');
    a.duel.facing=0;
    assert.ok(hit(.32).leg);
    a.duel.facing=Math.PI;
  }
  s.duel.walls.push({minX:-1,maxX:1,minY:0,maxY:2,minZ:-9.35,maxZ:-9.34,material:'wall'});
  const hit=sweep(s,{x:.17,y:.2,z:-9},{x:.17,y:.2,z:-11},.09,-1,true);
  assert.equal(hit.material,'wall');
  assert.ok(!hit.leg);
});

test('the live aim, hand release, flight and automatic ward resolve one contact at the moving panel edge',()=>{
  for (const kind of ['chalk','ink']) for (const covered of [true,false]) {
    const s=scene(), a=s.duel.actors[0], idle={x:0,y:0};
    for (const actor of s.duel.actors) actor.visible=actor===a;
    Object.assign(a,{z:-6,stamina:100,shield:0});
    s.trucks.length=0;
    commandArcade(s,{type:'select',kind});
    prepareArcade(s,idle,tick);
    const height=covered?.56:.2;
    Object.assign(s.session.camera,{yaw:Math.atan2(.17,6),pitch:Math.atan2(height-1.605,6)});
    for (const type of ['down','up']) commandArcade(s,{type});
    let raised=false;
    for (let i=0;i<100 && !s.duel.last;i++) {
      s.elapsed+=tick;
      prepareArcade(s,idle,tick);
      finishArcade(s,tick);
      raised ||= a.duel.guard>.2;
    }
    const hit=s.duel.last;
    assert.ok(raised);
    assert.equal(hit.material,covered?'shield':'body');
    assert.equal(!!hit.leg,!covered);
    assert.equal(a.limping,!covered);
    assert.equal(s.duel.sounds.filter(e=>e.id===hit.id).length,1);
  }
});

function shot(s,kind,y,offset=.17) {
  const d=s.duel, a=d.actors[0];
  d.shots.push({kind,x:a.x+offset,y,z:a.z+1,vx:0,vy:0,vz:-90,age:0,gravity:0,life:1,
    action:{id:++d.serial,kind,author:-1,targets:[]}});
  finishArcade(s,tick);
  return d.last;
}

test('each stone type starts one limp and a single escort, with no repeated stun or rescue reset',()=>{
  for (const kind of ['chalk','ink']) {
    const s=scene(), a=s.duel.actors[0];
    const hit=shot(s,kind,.32);
    assert.equal(hit.result,'hit');
    assert.ok(hit.leg && !hit.head && a.limping && !a.knockedOut);
    assert.equal(a.legHit.side,-1);
    shot(s,kind,.55,-.17);
    assert.equal(a.legHit,hit.legHit);
    assert.equal(a.duel.fall,0);
    for (let i=0;i<40;i++) step(s,{x:0,y:0},tick);
    assert.equal(a.crew.length,1);
    const helper=s.duel.actors[a.crew[0]];
    assert.equal(helper.evac.patient,a.id);
    const {health,armor}=a.duel, left=a.extraction;
    assert.equal(shot(s,kind,.32).target,a.id);
    assert.equal(shot(s,kind,1.63).target,a.id);
    assert.equal(a.duel.health,health);
    assert.equal(a.duel.armor,armor);
    assert.equal(a.duel.stun,0);
    assert.equal(a.knockedOut,0);
    assert.ok(a.limping);
    assert.equal(a.extraction,left);
    assert.deepEqual(a.crew,[helper.id]);
  }
});

test('the same injured knee stays beside its escort through the turn and over each hop',()=>{
  for (const side of [-1,1]) {
    const s=scene(), a=s.duel.actors[0], pose=streetPose();
    const hit=shot(s,'chalk',.46,-side*.16);
    assert.equal(hit.legHit.side,side);
    let raised=0,planted=0;
    const sample=(calm=false)=>sampleStreetPose(pose,a,s.duel.actors,s.contact,s.elapsed,tick,calm);
    for (let i=0;i<210;i++) {
      step(s,{x:0,y:0},tick);
      if (a.supportGrip<1) continue;
      const helper=s.duel.actors[a.crew[0]];
      assert.equal(helper.evac.wing,-side);
      const {hop,plant,compress,inside,bend,legHit}=sample();
      assert.equal(inside,side);
      assert.equal(legHit,hit.legHit);
      assert.equal(bend,1);
      if (hop>.75) raised++;
      if (compress>.75) planted++;
      if (raised===1) {
        step(s,{x:0,y:0},0);
        const paused=sample();
        assert.deepEqual([paused.hop,paused.plant],[hop,plant]);
        assert.equal(sample(true).hop,0);
        assert.equal(pose.bend,1);
      }
    }
    assert.ok(planted>=4 && raised>=4);
    assert.ok(a.motion.limpDistance>1);
    assert.equal(a.crew.length,1);
  }
});

test('an unassisted officer recovers in place, then clears both the scuff and the raised boot',()=>{
  const s=scene(),[a,l,r]=s.duel.actors;
  l.visible=r.visible=false;
  shot(s,'ink',.48);
  for(let i=0;i<70;i++) step(s,{x:0,y:0},tick);
  const pose=streetPose();
  const sample=()=>sampleStreetPose(pose,a,s.duel.actors,s.contact,s.elapsed,tick,false);
  assert.equal(sample().bend,1);
  assert.equal(pose.hop,0);
  for(let i=0;i<350;i++) step(s,{x:0,y:0},tick);
  assert.equal(a.legHit,null);
  assert.equal(sample().bend,0);
  assert.equal(pose.legHit,null);
});

test('rescue clears a pending fire response and does not give the same officer two sets of hand targets',()=>{
  const s=scene(), [a]=s.duel.actors;
  a.extinguishing={target:1};
  a.duel.flareCue=2;
  a.duel.flareSources=[88];
  shot(s,'chalk',.35);
  assert.ok(a.limping);
  assert.equal(a.extinguishing,null);
  assert.equal(a.duel.flareCue,0);
  assert.deepEqual(a.duel.flareSources,[]);
});

test('other contacts do not start an FNSH leg rescue',()=>{
  for (const why of ['torso','shield','colour','other unit','sandbox','wall']) {
    const s=scene(), a=s.duel.actors[0];
    if (why==='shield') {
      finishArcade(s,tick);
      Object.assign(a.duel.brain.ward,{active:true,age:.25,hold:.45});
      a.duel.guard=a.shield=1;
    }
    if (why==='colour') s.duel.pebbles=false;
    if (why==='other unit') a.unit='shqiponjat';
    if (why==='sandbox') s.session.mode='sandbox';
    if (why==='wall') s.duel.walls.push({minX:-1,maxX:1,minY:0,maxY:2,minZ:-9.36,maxZ:-9.35,material:'wall'});
    const hit=shot(s,'ink',why==='torso'?1.13:why==='shield'?.56:.32);
    assert.equal(hit.material,why==='wall'?'wall':why==='shield'?'shield':'body',why);
    assert.ok(!hit.leg && !a.limping && !a.knockedOut,why);
  }
});

test('no attack, ward or arrest survives the transition to rescue duty or recovery',()=>{
  for (const reason of ['limping','knockedOut','equipmentDropped','evac']) {
    const s=scene(), a=s.duel.actors[0];
    Object.assign(s.player,{x:a.x,z:a.z+1});
    s.session.crowd.metrics.pushedId=a.id;
    liveContact(s,tick);
    assert.equal(s.contact.ownerId,a.id);
    finishArcade(s,tick);
    a[reason]=reason==='evac'?{patient:1,wing:1,grip:0}:1;
    a.fallingBack=true;
    a.duel.guard=a.shield=1;
    a.duel.brain.ward.active=true;
    a.duel.action={id:22,author:a.id,kind:'pad',age:0,targets:[],phase:'wind'};
    finishArcade(s,tick);
    liveContact(s,tick);
    assert.ok(!a.duel.guard && !a.shield && !a.duel.action && !a.duel.brain.ward.active,reason);
    assert.equal(s.contact.ownerId,-1,reason);
    a.fallingBack=false;
    liveContact(s,tick);
    assert.equal(s.contact.ownerId,-1,reason);
  }
});
