import test from 'node:test';
import assert from 'node:assert/strict';
import {OPEN_SPRINT_CHOICES,openSprintChoice,openSprintMap} from './openSprintPresentation.mjs';

test('list two explicitly local routes, reject unknown selection',()=>{
  assert.deepEqual(OPEN_SPRINT_CHOICES.map(p=>p.id),['direct','alternate']);
  assert.notEqual(openSprintChoice('direct').label,openSprintChoice('alternate').label);
  assert.equal(openSprintChoice('online'),undefined);
  assert.equal(openSprintChoice('__proto__'),undefined);
});
test('minimap preserves open path and uniform aspect ratio on long routes',()=>{
  const points=[{x:100,z:-100},{x:100,z:0},{x:300,z:0}];
  const map=openSprintMap(points);
  assert.notEqual(map.line.split(' ')[0],map.line.split(' ').at(-1));
  const p=points.map(map.place);
  assert.equal(p[1][0],p[0][0]);
  assert.equal(p[2][1],p[1][1]);
  assert.ok(Math.abs((p[2][0]-p[1][0])/(p[1][1]-p[0][1])-2)<1e-10);
  assert.equal(openSprintMap([{x:0,z:0}]),null);
});
