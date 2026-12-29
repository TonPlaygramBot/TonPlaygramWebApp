import assert from 'node:assert/strict';
import test from 'node:test';
import {cellKey, queryKey} from './spatialKeys.mjs';
import {TrafficGrid} from './trafficSimulation.mjs';

test('spatial keys never fold either axis or the span of a query across a packing boundary', () => {
  const cells = new Set(), queries = new Set();
  const edges = [-65537,-32769,-32768,-513,-512,-1,0,1,511,512,32767,32768,65536];
  for (const x of edges) for (const z of edges) {
    const id = cellKey(x,z);
    assert.equal(cells.has(id),false);
    cells.add(id);
    for (const dx of [0,1,2,15,31,32,64]) for (const dz of [0,1,2,15,31,32,64]) {
      const q = queryKey(x,x+dx,z,z+dz);
      assert.equal(queries.has(q),false);
      queries.add(q);
    }
  }
});

test('cached vehicle and pedestrian queries follow cell order, padding and live resets', () => {
  const actors = Array.from({length:251}, (_, i) => ({ id:i, x:i%19*8-64, z:i%7*17-48 }));
  const grid = new TrafficGrid(actors,3);
  const cell = n => Math.floor(n/32);
  for (let i=0; i<2; i++) {
    for (const r of [0,1,32,36,50,55,60,512]) for (let x=-65;x<=65;x+=5) {
      const z=1-x;
      const expected = actors.filter(p =>
        cell(p.x)>=cell(x-r-3) && cell(p.x)<=cell(x+r+3) &&
        cell(p.z)>=cell(z-r-3) && cell(p.z)<=cell(z+r+3))
        .sort((a,b)=>cell(a.x)-cell(b.x)||cell(a.z)-cell(b.z));
      const result = grid.near(x,z,r);
      assert.deepEqual(result,expected);
      assert.equal(grid.near(x,z,r),result);
    }
    actors[0].x += 95;
    grid.reset(actors);
  }
});
