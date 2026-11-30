import assert from 'node:assert/strict';
import test from 'node:test';
import {foodImpact, foodSpin} from './pocketPresentation.mjs';

test('fruit spin differs by prop and item while remaining deterministic', () => {
  assert.deepEqual(foodSpin(.75,4,'egg'),foodSpin(.75,4,'egg'));
  assert.notDeepEqual(foodSpin(.75,4,'egg'),foodSpin(.75,4,'tomato'));
  assert.notDeepEqual(foodSpin(.75,4,'egg'),foodSpin(.75,5,'egg'));
});

test('an impact spreads without moving its center and fades without negative scale', () => {
  const r = s => Math.hypot(s.x,s.z);
  assert.equal(r(foodImpact(.16,0,true)),0);
  assert.ok(r(foodImpact(.19,4,true))>r(foodImpact(.04,4,true)));
  assert.ok(foodImpact(.2,0,true).size>foodImpact(.2,0,false).size);
  assert.ok(foodImpact(4.6,3,true).size<foodImpact(3,3,true).size);
  assert.equal(foodImpact(5.2,3,true).size,0);
});
