import { test } from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { fileURLToPath } from 'node:url';
import {
  HALF_LENGTH, SERVICE, createMatch, setInput, neutralInput, side, advance
} from '../shared/tennis/engine.js';
import { lineCall, groundTime, courtPlacement } from '../shared/tennis/court.js';

const bundle = await build({
  stdin: {
    contents: "export * from './precision'; export {courtStep} from './athlete';",
    resolveDir:fileURLToPath(new URL('../webapp/src/games/tennis',import.meta.url))
  },
  bundle:true, platform:'node', format:'esm', write:false
});
const {precisionZone, padLocation, padPoint, precisionPower, validHold, courtStep} =
  await import('data:text/javascript;base64,' + Buffer.from(bundle.outputFiles[0].text).toString('base64'));

test('precision pad mirrors both receivers and uses the legal diagonal on either serve',()=>{
  for(const seat of [0,1]) {
    const state=createMatch({ai:false});
    state.score.server=seat;
    for(const deuce of [true,false]){
      const serverX=side(seat)*(deuce?1.8:-1.8);
      state.players[seat].x=serverX;
      const zone=precisionZone(state,seat);
      assert.equal(zone,deuce?'left':'right');
      assert.equal(precisionZone(state,1-seat),null);
      for (const u of [0,.5,1]) for (const v of [0,.5,1]) {
        const {x,z}=padPoint(zone,seat,u,v);
        assert.ok(lineCall(x,z,seat,true,serverX).in);
        assert.ok(Math.abs(z)<SERVICE && x*serverX<0);
      }
    }
    state.phase='toss';
    assert.equal(precisionZone(state,seat),null);
    assert.equal(precisionZone(state,1-seat),'court');
    state.phase='rally';
    assert.equal(precisionZone(state,seat),'court');
    const left=padPoint('court',seat,.12,.12);
    const right=padPoint('court',seat,.86,.74);
    assert.ok(left.x*side(seat)<0 && right.x*side(seat)>0);
    assert.ok(Math.abs(left.z)>Math.abs(right.z) && Math.abs(left.z)<HALF_LENGTH);
    assert.deepEqual(courtPlacement(right.x,right.z,seat),right);
    const {u,v}=padLocation('court',seat,right);
    assert.ok(Math.abs(u-.86)<1e-9 && Math.abs(v-.74)<1e-9);
  }
});

test('outside releases, invalid coordinates, faults and point transitions cancel a held placement',()=>{
  for(const pair of [[-.01,.5],[.2,1.1],[Infinity,0],[0,NaN]]) {
    assert.equal(padPoint('court',0,...pair),null);
  }
  const state=createMatch();
  const gesture={point:0,zone:'left',fault:false};
  assert.ok(validHold(state,0,gesture));
  state.fault=1;
  assert.ok(!validHold(state,0,gesture));
  state.fault=0;
  state.score.totalPoints++;
  assert.ok(!validHold(state,0,gesture));
  state.phase='point';
  assert.equal(precisionZone(state,0),null);
});

test('a pad serve uses one action and actually lands at the requested mark across update rates',()=>{
  assert.equal(precisionPower(-2),precisionPower(0));
  assert.ok(precisionPower(500)>precisionPower(100));
  assert.equal(precisionPower(4000),1);
  for (const fps of [30,60,120]){
    const state=createMatch({ai:false});
    const placement=padPoint(precisionZone(state,0),0,.21,.36);
    const action={...neutralInput(),power:precisionPower(510),placement,swing:1};
    for(let i=0; i<fps && state.phase!=='rally'; i++){
      setInput(state,0,action);
      advance(state,1/fps);
    }
    assert.equal(state.phase,'rally');
    assert.equal(state.events.filter(e=>e.type==='serve').length,1);
    const b=state.ball,t=groundTime(b);
    assert.ok(Math.abs(b.x+b.vx*t-placement.x)<1e-6);
    assert.ok(Math.abs(b.z+b.vz*t-placement.z)<1e-6);
    for(let i=0;i<=fps*2&&state.ball.bounces===0;i++)advance(state,1/fps);
    assert.equal(state.fault,0);
    assert.ok(state.events.some(e=>e.type==='bounce'));
  }
});

test('precision return obeys queued input, swing reach and chosen stroke for both seats',()=>{
  for (const seat of [0,1]){
    const state=createMatch({ai:false});
    state.phase='rally';
    state.time=3;
    const player=state.players[seat];
    const z=player.z-side(seat)*.8;
    Object.assign(state.ball,{x:player.x,z,y:1.18,vx:0,vy:0,vz:side(seat),last:1-seat,bounces:1,serve:false});
    const placement=padPoint('court',seat,.8,.2);
    const action={...neutralInput(),power:precisionPower(540),placement,swing:1,shot:'topspin'};
    setInput(state,seat,action);
    setInput(state,seat,{...action,placement:null,shot:'flat'});
    advance(state,1/120);
    const b=state.ball,t=groundTime(b);
    assert.equal(b.last,seat);
    assert.ok(b.spin>0);
    assert.ok(Math.abs(b.x+b.vx*t-placement.x)<1e-6);
    assert.ok(Math.abs(b.z+b.vz*t-placement.z)<1e-6);
    assert.equal(state.events.filter(e=>e.type==='hit').length,1);
  }
});

test('court footwork separates lateral shuffle, running, split step and serve stance',()=>{
  const idle=courtStep(0,1,0,0);
  const shuffle=courtStep(Math.PI/2,1,5,0);
  assert.ok(shuffle.x>idle.x && shuffle.z===0);
  assert.ok(courtStep(Math.PI/2,1,-5,0).x<idle.x);
  assert.ok(courtStep(Math.PI/2,1,0,5).z>0);
  assert.ok(courtStep(Math.PI/2,1,0,-5).z<0);
  assert.ok(courtStep(0,1,0,0,1).y>idle.y);
  assert.ok(courtStep(0,1,0,0,0,1).z>0);
  for(let i=0;i<100;i++){
    const left=courtStep(i/10,1,4,4),right=courtStep(i/10,-1,4,4);
    assert.ok(left.x>0 && right.x<0);
    assert.equal(Math.min(left.y,right.y),idle.y);
  }
});
