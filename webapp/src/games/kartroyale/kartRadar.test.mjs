import assert from 'node:assert/strict';
import test from 'node:test';
import {kartRadar} from './kartRadar.mjs';
import {sessionSectorPlan} from './circuitBook.mjs';

const driver = {id:'me', x:12, z:15, yaw:0, speed:15, progress:1.002};
const rear = {...driver, id:'a', z:9, speed:20, progress:.996};
const frame = {playerId:'me', racers:[driver,rear], track:{length:1000}};

test('the radar stays driver-relative for both directions on both axes and oblique headings', () => {
  for(const yaw of [0, .4, Math.PI/2, -Math.PI/2, Math.PI]) {
    const me={...driver,yaw};
    const nextTo = side => ({...me,id:String(side),
      x:me.x-Math.cos(yaw)*2*side,z:me.z+Math.sin(yaw)*2*side});
    const left=nextTo(-1),right=nextTo(1);
    const show=(...others)=>kartRadar({...frame,racers:[me,...others]});
    assert.equal(show(left).label,'ON LEFT');
    assert.equal(show(right).label,'ON RIGHT');
    assert.equal(show(left,right).label,'BOTH SIDES');
    assert.ok(Math.abs(show(left).contacts[0].x+2)<1e-8);
  }
});

test('recognizes actual closing speed and lapped karts across the finish', () => {
  for(const online of [true,false]) {
    const radar=kartRadar({...frame,online});
    assert.equal(radar.label,'CLOSING');
    assert.equal(radar.contacts[0].ahead,-6);
  }
  assert.equal(kartRadar({...frame,racers:[driver,{...rear,speed:14,progress:1.996}]}).label,'BEHIND');
  assert.equal(kartRadar({...frame,racers:[driver,{...rear,velocityYaw:Math.PI/2}]}).label,'BEHIND');
});

test('suppresses other decks, adjacent route sections, stale cars and unsuitable race states', () => {
  for(const change of [{disconnected:true},{retired:true},{finished:true},{x:100},{z:19},
    {z:3},{yaw:Math.PI},{groundY:4},{jumpHeight:1.8},{progress:.91},{x:NaN}]) {
    assert.equal(kartRadar({...frame,racers:[driver,{...rear,...change}]}),null);
  }
  for(const change of [{countdown:3},{freeRoam:true},{timeTrial:true},{retired:true},{reversing:true},
    {openSprint:{}},{playerId:'absent'},{racers:[]}]) assert.equal(kartRadar({...frame,...change}),null);
});

test('session analysis excludes invalid and incomplete laps, keeps original lap numbers, never awards a record', () => {
  const lap={valid:true,time:40,sectors:[10,10,10,10]};
  const mixed=[{...lap,valid:false,time:8,sectors:[2,2,2,2]},lap,{...lap,time:38,sectors:[8,11,9,10]}];
  const original=structuredClone(mixed);
  assert.deepEqual(sessionSectorPlan(mixed),{ideal:37,focus:{sector:2,lap:2,saving:1,time:10}});
  assert.deepEqual(mixed,original);
  assert.equal(sessionSectorPlan([lap,{...lap,time:38}]),undefined);
  assert.equal(sessionSectorPlan([lap,{...lap}]).focus,undefined);
});
