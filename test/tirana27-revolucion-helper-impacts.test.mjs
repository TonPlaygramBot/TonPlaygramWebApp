import assert from 'node:assert/strict';
import test from 'node:test';
import {begin} from '../webapp/src/games/tiranastreets-november/revolucion/campaign.mjs';
import {preset} from '../webapp/src/games/tiranastreets-november/revolucion/session.mjs';
import {advanceEscortShots,finishArcade} from '../webapp/src/games/tiranastreets-november/revolucion/arcade.mjs';
import {beginCustody} from '../webapp/src/games/tiranastreets-november/revolucion/custody.mjs';
import {tick} from '../webapp/src/games/tiranastreets-november/revolucion/fixedClock.mjs';

function scene(role) {
  const s=begin(0,false,{...preset('free'),career:true,count:30});
  const d=s.duel,[a,b]=d.actors,p=d.actors.find(q=>q.faction==='marcher'&&!q.helper);
  for(const q of d.actors) q.visible=q===a||q===p;
  Object.assign(a,{x:0,z:-10,yaw:Math.PI,resolve:100});
  Object.assign(p,{x:4,z:-12});
  d.engaged=true;
  if (role==='helper') a.evac={patient:b.id,wing:1,grip:1};
  else if (role==='escort') beginCustody(s,a,p);
  else if (role==='player') {
    s.outcome='arrested';
    s.contact.ownerId=a.id;
    beginCustody(s,a,s.player);
  }
  function emit(kind='chalk',y=1.64,options={}) {
    const action={id:++d.serial,kind,author:-1,targets:[],...options};
    d.shots.push({kind,x:0,y,z:-9.1,vx:0,vy:0,vz:-65,gravity:0,age:0,life:1,action});
  }
  return {s,a,d,p,v:a.duel,emit};
}

for (const role of ['helper','escort']) {
  test(role+' takes only one debit until the grip owner detaches the pair',()=>{
    const {s,v,emit}=scene(role);
    emit();
    emit();
    finishArcade(s,tick);
    assert.deepEqual([v.armor,v.health],[0,84]);
    assert.deepEqual(v.gripHit,{head:true,legHit:null});
  });
  test(role+' transfers lower impact detail and catches direct flare contact',()=>{
    const leg=scene(role);
    leg.emit('ink',.4);
    finishArcade(leg.s,tick);
    assert.ok(leg.v.gripHit?.legHit);
    assert.equal(leg.v.gripHit.head,false);
    const fire=scene(role);
    fire.emit('flare',1);
    finishArcade(fire.s,tick);
    assert.ok(fire.v.gripHit && fire.v.flareCue);
  });
}

test('medical boarding, hidden actors, patients and obstructed contacts stay protected',()=>{
  for(const state of [{boarding:1},{hidden:true},{knockedOut:1},null]) {
    const {s,a,d,v,emit}=scene('helper');
    if(state) Object.assign(a,state);
    else d.walls.push({minX:-1,maxX:1,minY:0,maxY:2,minZ:-9.36,maxZ:-9.35,material:'wall'});
    emit();
    finishArcade(s,tick);
    assert.deepEqual([v.armor,v.health,v.gripHit],[20,100,null]);
  }
});

test('pending player transfer retains released shots and pause freezes them',()=>{
  const {s,p,d,v,emit}=scene('player');
  emit('chalk',1.2,{author:p.id,group:true,round:4});
  finishArcade(s,tick);
  s.paused=true;
  advanceEscortShots(s,tick);
  assert.equal(d.shots[0].age,0);
  s.paused=false;
  const time=s.elapsed;
  advanceEscortShots(s,tick);
  assert.ok(v.gripHit);
  assert.equal(s.elapsed,time);
  assert.equal(d.shots.length,0);
  s.player.custodyPose=null;
  emit();
  finishArcade(s,tick);
  assert.equal(d.shots.length,0);
});

test('custody fire respects levels, walls and expiry without pushing either actor',()=>{
  for (const role of ['escort','player']) {
    const {s,a,d,v}=scene(role);
    const zone={id:101,kind:'flare',author:-1,x:a.x,y:.015,z:a.z+.6,age:0,life:5,radius:1.8};
    d.zones.push({...zone,id:102,cosmetic:true},{...zone,id:103,y:2},{...zone,id:104,life:tick});
    const run=role==='player'?advanceEscortShots:finishArcade;
    run(s,tick);
    assert.equal(d.zones.length,2);
    assert.equal(v.gripHit,null);
    d.zones.push(zone);
    d.walls.push({minX:-1,maxX:1,minY:0,maxY:2,minZ:-9.70,maxZ:-9.69,material:'wall'});
    run(s,tick);
    assert.equal(v.gripHit,null);
    d.walls.pop();
    run(s,tick);
    assert.ok(v.gripHit && v.flareCue);
    assert.deepEqual([a.x,a.z],[0,-10]);
  }
});
