import assert from 'node:assert/strict';
import test from 'node:test';
import clipping from 'polygon-clipping';
import {CITY_COMPLETION} from './data.mjs';
import {parkingRow, insetBay} from './parkingRows.mjs';
import {parkingCuts} from './parkingCuts.mjs';
import {parkingObstacles} from '../../../scripts/build-parking-clearance.mjs';

test('centre rounding is removed only between consecutive cells of the same row', () => {
  const first = {x:1,z:2,yaw:Math.PI/2,w:5,d:2.6};
  const second = {...first,x:3.61,z:1.99};
  const other = {...first,x:8.81,z:1.99};
  const rotated = {...other,x:11.42,yaw:0};
  const row = parkingRow([first,second,other,rotated]);
  assert.equal(row[1].x,3.6);
  assert.equal(row[1].z,2);
  assert.equal(second.x,3.61);
  assert.equal(row[2],other);
  assert.equal(row[3],rotated);
  const cut = insetBay(first,[20,0,0,10]);
  assert.equal(cut.w,4.8);
  assert.equal(cut.d,2.5);
  assert.ok(Math.abs(cut.z-1.9)<1e-9 && Math.abs(cut.x-.95)<1e-9);
  assert.equal(insetBay(first,null),null);
});

test('all rendered bays stay within their lot and clear streets, path, raised sidewalk and ground buildings', t => {
  const overlaps = parkingObstacles();
  let kept=0, trimmed=0, omitted=0;
  const corrections = new Set(Object.keys(parkingCuts));
  for (const lot of CITY_COMPLETION.parking) {
    const cuts = parkingCuts[lot.id] ?? {};
    corrections.delete(lot.id);
    assert.ok(Object.keys(cuts).every(key => lot.bays[key]));
    for (const [i,source] of parkingRow(lot.bays).entries()) {
      const note = lot.id+' bay '+i;
      const bay = insetBay(source,cuts[i]);
      if (cuts[i] !== undefined) assert.ok(overlaps(source).length, 'stale correction '+note);
      if (!bay) {omitted++;continue;}
      if (bay !== source) trimmed++;
      assert.ok(bay.w>=source.w-.65 && bay.d>=source.d-.45,note);
      assert.deepEqual(overlaps(bay),[],note);
      const {x,z,w,d,yaw} = bay;
      const c=Math.cos(yaw), s=Math.sin(yaw);
      const corners = [[-1,-1],[1,-1],[1,1],[-1,1]].map(([u,v]) =>
        [x+(u*w*c+v*d*s)/2,z+(v*d*c-u*w*s)/2]);
      assert.deepEqual(clipping.difference([corners],[lot.p,...(lot.holes||[])]),[],note);
      kept++;
    }
  }
  assert.equal(corrections.size,0);
  assert.ok(kept>3600 && trimmed>0 && omitted<200);
  t.diagnostic(JSON.stringify({kept,trimmed,omitted}));
});
