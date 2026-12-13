import test from 'node:test';
import assert from 'node:assert/strict';
import {begin,step,slipDuration} from '../webapp/src/games/tiranastreets-november/revolucion/campaign.mjs';
import {preset} from '../webapp/src/games/tiranastreets-november/revolucion/session.mjs';
import {fixedClock,tick} from '../webapp/src/games/tiranastreets-november/revolucion/fixedClock.mjs';
import {walkOut} from '../webapp/src/games/tiranastreets-november/revolucion/cityTour.mjs';
import {contactResponse,createResponse,stepResponse,strideScale} from '../webapp/src/games/tiranastreets-november/revolucion/playerResponse.mjs';

const idle={x:0,y:0};
function live() {
  const s=begin(0,false,preset('free'));
  s.nextEffect=Infinity;
  return s;
}
function advance(s,count,input=idle) {
  for(let i=0;i<count;i++)step(s,input,tick);
}
function mist(s) {
  Object.assign(s.duel.light,{phase:'cloud',age:.1,x:0,y:.22,z:-.8});
}
function wave(s,x,truck) {
  s.hazards.push({type:'water',age:0,x,z:s.player.z,source:truck.model,hit:false});
}

test('a moving cloud gradually slows the stride and actually costs stamina at rest',()=>{
  const s=live();
  mist(s);
  advance(s,10);
  const low=s.feedback.mist;
  assert.ok(low>0 && low<.5);
  const pace=strideScale(s);
  advance(s,45);
  assert.ok(strideScale(s)<pace && strideScale(s)>.7);
  assert.ok(s.stamina<96 && s.stamina>90);
  assert.equal(s.stagger,0);
  assert.equal(s.duel.player.health,100);
  Object.assign(s.player,{x:4,z:1});
  advance(s,8);
  assert.ok(s.feedback.mist<1 && s.feedback.mist>.6);
  advance(s,64);
  assert.equal(strideScale(s),1);
  assert.equal(s.stamina,100);
  assert.deepEqual(s.feedback,createResponse());
});

test('no cloud feedback through a divider, with the pickup bonus or on the detached camera',()=>{
  for(const mode of ['wall','glove','spectator']) {
    const s=live();
    mist(s);
    if(mode==='wall')s.duel.walls.push({minX:-2,maxX:2,minZ:-.51,maxZ:-.50,minY:0,maxY:2,material:'wall'});
    if(mode==='glove')s.starMist.glove.taken=true;
    if(mode==='spectator')s.session.camera.kind='spectator';
    advance(s,24);
    assert.equal(s.feedback.mist,0,mode);
    assert.equal(s.stamina,100,mode);
  }
});

test('wet-only contact leaves stride alone and overlapping waves cannot restart a slip',()=>{
  const wet=live();
  wave(wet,4,wet.trucks[0]);
  advance(wet,1);
  assert.ok(wet.feedback.wet>0 && wet.feedback.wet<1);
  assert.equal(strideScale(wet),1);
  assert.equal(wet.slip.age,-1);
  const s=live();
  Object.assign(s.player,{z:-27});
  wave(s,0,s.trucks[0]);
  advance(s,1);
  assert.equal(s.slip.age,0);
  assert.equal(s.feedback.wet,1);
  const sprint={x:1,y:0,sprint:true};
  advance(s,42,sprint);
  assert.ok(s.stagger===0 && !s.sprinting && s.stamina===100);
  const before=s.slip.age;
  wave(s,s.player.x,s.trucks[1]);
  advance(s,1,sprint);
  assert.ok(s.slip.age>before);
  assert.equal(s.events.filter(x=>x==='splash').length,1);
  advance(s,Math.ceil((slipDuration-before)/tick),sprint);
  assert.equal(s.slip.age,-1);
  assert.ok(s.sprinting);
  assert.equal(strideScale(s),1);
});

test('the shoulder response and directional impact cue have a single fixed clock',()=>{
  const playback=rate=>{
    const s=live(), clock=fixedClock();
    mist(s);
    contactResponse(s.feedback,-1,0);
    const trace=[];
    let i=0;
    for(let j=0;j<rate;j++)clock(1/rate,dt=>{
      step(s,idle,dt);
      if(++i===7)contactResponse(s.feedback,0,1,true);
      if(i===15) {
        s.contact.distress=.6;
        assert.equal(s.feedback.bearing,Math.PI/2);
        assert.equal(s.feedback.blocked,false);
      }
      if(i%5===0)trace.push([s.feedback.pulse,s.feedback.mist,s.feedback.sting,s.feedback.breath,strideScale(s)]);
    });
    const frozen={...s.feedback};
    clock(0,assert.fail);
    stepResponse(s,0);
    assert.deepEqual(s.feedback,frozen);
    assert.equal(s.feedback.pulse,0);
    assert.ok(trace.some(t=>t[2]>0));
    assert.ok(walkOut(s));
    assert.deepEqual(s.feedback,createResponse());
    return trace;
  };
  const baseline=playback(60);
  for(const rate of [15,30,120])assert.deepEqual(playback(rate),baseline);
});

test('braced feedback is shorter, avoids a gait penalty and cannot replace a stronger impact',()=>{
  const s=live();
  contactResponse(s.feedback,0,1,true);
  stepResponse(s,.08);
  assert.ok(s.feedback.pulse>0 && s.feedback.blocked);
  assert.equal(strideScale(s),1);
  contactResponse(s.feedback,1,0);
  stepResponse(s,.08);
  assert.ok(strideScale(s)<1);
  assert.equal(s.feedback.bearing,-Math.PI/2);
  contactResponse(s.feedback,-1,0,true);
  assert.equal(s.feedback.blocked,false);
  assert.equal(s.feedback.bearing,-Math.PI/2);
  advance(s,40);
  assert.equal(s.feedback.pulse,0);
  assert.equal(strideScale(s),1);
});

test('a real contact reads the crowd direction, not the previous camera angle',()=>{
  const s=live();
  Object.assign(s.session.crowd.agents[0], { x: .85, z: -26, vx: 0, vz: 0 });
  Object.assign(s.player, { x: 0,z:-26 });
  s.session.camera.yaw=-.5;
  advance(s,1);
  assert.ok(s.session.impact>0 && s.feedback.pulse>0);
  assert.ok(Math.abs(s.feedback.bearing-Math.PI/2)<.03);
});

test('the two Story haze sources have distinct finite recovery and a reset clears both',()=>{
  for(const kind of ['haze','mist']) {
    const s=begin(0);
    s.hazards.push({type:kind,x:0,z:0,age:0,hit:false});
    advance(s,4);
    assert.equal(s.feedback.sting>0,kind==='haze');
    assert.equal(s.feedback.mist>0,kind==='mist');
    advance(s,180);
    assert.equal(s.feedback.mist,0);
    assert.equal(s.feedback.sting,0);
    assert.deepEqual(begin(0).feedback,createResponse());
  }
});
