import { test } from 'node:test';
import assert from 'node:assert/strict';
import { begin, step } from '../webapp/src/games/tiranastreets-november/revolucion/campaign.mjs';
import { liveContact, arrestTime } from '../webapp/src/games/tiranastreets-november/revolucion/contact.mjs';
import { walkOut } from '../webapp/src/games/tiranastreets-november/revolucion/cityTour.mjs';
import { walkCity } from '../webapp/src/games/tiranastreets-november/revolucion/cityWalk.mjs';
import { createFoot, stepFoot } from '../webapp/src/games/tiranastreets-november/revolucion/patrolFoot.mjs';
import { preset } from '../webapp/src/games/tiranastreets-november/revolucion/session.mjs';

function walk(district=0) {
  const s = begin(0,false,{...preset('free'),district});
  assert.equal(walkOut(s),true);
  s.tour.traffic.crew = createFoot();
  const car = {kind:'sedan',x:0,y:0,z:-24,yaw:0,phase:'exit',age:0,door:1};
  Object.assign(s.player,{x:0,z:-31});
  return {s,car,crew:s.tour.traffic.crew};
}

function frame(s,car,dt=1/60) {
  s.elapsed+=dt;
  car.age+=dt;
  stepFoot(s,car,dt);
}

function local(car,a) {
  const dx=a.x-car.x,dz=a.z-car.z,c=Math.cos(car.yaw),sn=Math.sin(car.yaw);
  return {x:dx*c-dz*sn,z:dx*sn+dz*c};
}

function clear(s,car,a) {
  const {x,z}=local(car,a);
  assert.ok(Math.abs(x)>=1.25 || Math.abs(z)>=(car.kind==='van'?2.78:2.53));
  const p=walkCity(s.tour.district,a,a);
  assert.ok(Math.hypot(p.x-a.x,p.z-a.z,p.y-a.y)<.001);
  assert.ok(Number.isFinite(a.vx+a.vz+a.yaw+a.duel.reach));
}

test('two distinct passenger poses exit opposite doors and stay outside rotated vehicles through return',()=>{
  for (const [kind,yaw] of [['sedan',0],['van',.79],['hatch',-1.25]]) {
    const {s,car,crew}=walk();
    Object.assign(car,{kind,yaw,door:0});
    assert.deepEqual(crew.map(a=>[a.id,a.unit]),[[100,'shqiponjat'],[101,'operacionalja']]);
    for(const phase of ['approach','brake','exit']){
      car.phase=phase;
      stepFoot(s,car,1/60);
      assert.ok(crew.every(a=>!a.visible && !a.duel.reach));
    }
    car.door=1;
    for(let i=0;i<72;i++){
      frame(s,car);
      if(i===47)for(const a of crew){
        const p=local(car,a);
        assert.ok(a.visible && Math.abs(a.exit-.5)<.001);
        assert.ok(Math.abs(p.x-a.side*1.02)<.001 && Math.abs(p.z+.45)<.001);
      }
    }
    assert.ok(crew.every(a=>a.visible && a.exit===1));
    assert.equal(s.contact.risk,0);
    for(const phase of ['pursuit','return']) {
      Object.assign(car,{phase,age:0});
      for(let i=0;i<(phase==='pursuit'?80:180);i++) {
        frame(s,car);
        for(const a of crew) if(a.visible && a.exit===1)clear(s,car,a);
      }
    }
    assert.ok(crew.every(a=>!a.visible && !a.duel.reach && a.exit===0));
    assert.equal(s.contact.risk,0);
    assert.equal(s.outcome,'');
  }
});

test('a door outside the pavement stays empty and the other officer follows the walking surface',()=>{
  const {s,car,crew}=walk(1);
  Object.assign(car,{x:8.65,age:1.2});
  stepFoot(s,car,1/60);
  assert.ok(crew[0].visible && !crew[1].visible);
  Object.assign(car,{phase:'pursuit',age:0});
  for(let i=0;i<70;i++){
    frame(s,car);
    clear(s,car,crew[0]);
    assert.equal(crew[1].visible,false);
  }
});

test('walking uses the same single warning, contact and deadline, independent of frame rate',()=>{
  for(const fps of [30,60,120]){
    const {s,car,crew}=walk(), dt=1/fps;
    car.phase='pursuit';
    let start=0, owner=-1;
    for(let i=0;i<6*fps && !s.outcome;i++) {
      frame(s,car,dt);
      if(!s.contact.risk)continue;
      if(!start){
        start=s.elapsed-dt;
        owner=s.contact.ownerId;
        assert.equal(s.contact.phase,'warn');
      }
      assert.equal(s.contact.ownerId,owner);
      const risk=s.contact.risk;
      liveContact(s,dt);
      assert.equal(s.contact.risk,risk);
    }
    assert.ok(crew.some(a=>a.id===owner && a.duel.reach===1));
    assert.ok(Math.abs(s.elapsed-start-arrestTime)<.00001);
    assert.equal(s.outcome,'arrested');
    assert.deepEqual(s.events,['lineWarning','disoriented','lose']);
    const frozen=structuredClone(s);
    stepFoot(s,null,dt);
    assert.deepEqual(s,frozen);
  }
});

test('a hold or four taps end the whole street encounter and cannot be stolen by the second character',()=>{
  for(const hold of [true,false]) {
    const {s,car,crew}=walk();
    car.phase='pursuit';
    while(s.contact.phase!=='reach' && car.age<3)frame(s,car);
    assert.equal(s.contact.phase,'reach');
    const owner=s.contact.ownerId;
    for(let i=0;i<=54;i++) {
      s.resistHeld=hold;
      s.resistTapped=!hold && i%18===0;
      frame(s,car);
    }
    assert.equal(s.contact.releasedId,owner);
    assert.equal(s.contact.respite,1);
    assert.ok(crew.every(a=>a.finished && !a.duel.reach));
    for(let i=0;i<300;i++)frame(s,car);
    assert.equal(s.contact.ownerId,-1);
    assert.equal(s.contact.respite,0);
    assert.equal(s.outcome,'');
    assert.deepEqual(s.events,['lineWarning','disoriented','rally']);
  }
});

test('pause, lost proximity, spectator view and a departing vehicle never leave a stale reach or charge',()=>{
  for(const reason of ['away','spectator','depart','null']) {
    const {s,car,crew}=walk();
    car.phase='pursuit';
    while(s.contact.phase!=='reach' && car.age<3)frame(s,car);
    s.resistTapped=true;
    frame(s,car);
    assert.ok(s.contact.resistance>0 && crew.some(a=>a.duel.reach>0));
    const copy=structuredClone(s);
    stepFoot(s,car,0);
    assert.deepEqual(s,copy);
    if(reason==='away')s.player.z-=18;
    if(reason==='spectator')s.session.camera.kind='spectator';
    if(reason==='depart')car.phase='depart';
    stepFoot(s,reason==='null'?null:car,1/60);
    assert.equal(s.contact.risk,0,reason);
    assert.equal(s.contact.ownerId,-1);
    assert.equal(s.contact.resistance,0);
    assert.ok(crew.every(a=>!a.duel.reach));
    if(reason==='depart'||reason==='null')assert.ok(crew.every(a=>!a.visible));
    if(reason==='away')assert.ok(crew.every(a=>a.finished));
  }
});

test('district traffic hands the encounter to one crew member and waits for the release before leaving',()=>{
  for (const mode of ['free','sandbox']) {
    const s=begin(0,false,{...preset(mode),district:mode==='free'?0:4});
    assert.equal(walkOut(s),true);
    let owner=-1, departed=false;
    const traffic=s.tour.traffic;
    for(let i=0;i<60*36 && !s.outcome;i++) {
      step(s,{x:0,y:0,resistHeld:s.contact.risk>0},1/60);
      if (s.contact.risk) {
        if(owner<0)owner=s.contact.ownerId;
        assert.equal(s.contact.ownerId,owner);
        assert.equal(traffic.car.phase,'pursuit');
        const actor=traffic.crew.find(a=>a.id===owner);
        assert.ok(actor.visible && actor.exit===1);
      }
      if (traffic.car?.phase==='depart') {
        departed=true;
        break;
      }
    }
    assert.ok(departed && owner>=100);
    assert.equal(s.contact.risk,0);
    assert.equal(s.outcome,'');
    assert.ok(traffic.crew.every(a=>!a.visible));
    assert.equal(s.events.filter(e=>e==='rally').length,1);
  }
});
