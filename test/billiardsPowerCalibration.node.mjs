import assert from 'node:assert/strict';
import { test } from 'node:test';
import {resolvePoolRoyaleShotPowerScale as pool, resolveSnookerRoyalShotPowerScale as snooker, resolvePoolRoyalReleasePower} from '../webapp/src/pages/Games/poolRoyaleShotState.js';
const oldPool = p=>p*(1+.55*Math.pow(Math.max(0,(p-.6)/.4),2));
const oldSnooker = p=>.25+.75*p;
test('Pool keeps all finesse strokes and the measured firm-strike/break maximum',()=>{
  for(let i=0;i<=600;i++){let p=i/1000;assert.equal(pool(p),oldPool(p));}
  assert.equal(pool(1),oldPool(1));assert.equal(pool(1),1.55);
  assert.equal(pool(100),1.55);assert.equal(pool(-1),0);assert.equal(pool(NaN),0);
});
test('Pool upper stroke is smooth, monotonic, modest and less steep at max',()=>{
  for(let i=1;i<=1000;i++){let p=i/1000;assert.ok(pool(p)>pool((i-1)/1000));assert.ok(pool(p)>=oldPool(p)-1e-12);assert.ok(pool(p)<=oldPool(p)*1.047+1e-12);}
  const e=.00001;assert.ok((pool(1)-pool(1-e))/e < (oldPool(1)-oldPool(1-e))/e);
});
test('Snooker max gains 3% without changing lower force or shot admission',()=>{
  for(let i=0;i<=600;i++){let p=i/1000;assert.equal(snooker(p),oldSnooker(p));}
  assert.equal(snooker(1),1.03);assert.equal(snooker(100),1.03);
  assert.equal(snooker(.75),.81671875);
  for(let i=1;i<=1000;i++){let p=i/1000;assert.ok(snooker(p)>snooker((i-1)/1000));assert.ok(snooker(p)<=oldSnooker(p)*1.03+1e-12);}
  assert.equal(resolvePoolRoyalReleasePower({busy:false,currentPower:0}),null);
  assert.equal(resolvePoolRoyalReleasePower({busy:true,currentPower:1}),null);
});