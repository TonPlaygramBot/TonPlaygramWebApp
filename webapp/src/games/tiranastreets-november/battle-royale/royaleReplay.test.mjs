import test from 'node:test';
import assert from 'node:assert/strict';
import {RoyaleReplay} from './royaleReplay.mjs';

const p=(x,y=0,z=0)=>({x,y,z});
const bot=(id,x)=>({...p(x),id,health:100});
const advance=(r,n)=>{for(let i=0;i<n;i++)r.step(.1);};

test('uses the recorded opponent and target, retains the exact fatal sample, and times out',()=>{
  const r=new RoyaleReplay();
  for(let i=0;i<16;i++)r.capture(i*.1,p(i*.2),[bot('other',99),{...bot('winner',i),heading:Math.PI/2}]);
  const winner=bot('winner',16);
  assert.ok(r.start(1.6,p(4),winner));
  winner.x=500;
  assert.equal(r.frame().eye.x,0);
  assert.equal(r.frame().look.x,6);
  advance(r,6);
  assert.ok(Math.abs(r.frame().eye.x-6)<1e-8);
  assert.ok(Math.abs(r.frame().target.x-1.2)<1e-8);
  assert.equal(r.frame().impact,false);
  advance(r,10);
  const fatal=r.frame();
  assert.equal(fatal.eye.x,16);
  assert.equal(fatal.target.x,4);
  assert.equal(fatal.look.x,4);
  assert.equal(fatal.impact,true);
  advance(r,6);
  assert.equal(r.frame(),undefined);
});

test('bounds history, falls back to the exact shot, and skips or resets safely',()=>{
  const r=new RoyaleReplay();
  for(let i=0;i<600;i++)r.capture(i*.06,p(i),[bot('old',2)]);
  assert.ok(r.frames.length<=32);
  assert.ok(!r.start(40,p(0),{...bot('new',7),y:NaN}));
  assert.ok(r.start(40,p(2),bot('new',7)));
  assert.equal(r.frame().eye.x,7);
  assert.equal(r.frame().impact,false);
  assert.ok(!r.start(42,p(0),bot('again',10)));
  r.stop();
  assert.equal(r.frame(),undefined);
  assert.equal(r.frames.length,0);
});
