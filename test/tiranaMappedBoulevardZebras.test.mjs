import test from 'node:test';
import assert from 'node:assert/strict';
import {WORLD} from '../webapp/src/games/tiranastreets/shared/world.mjs';
import {SIGNALS} from '../webapp/src/games/tiranastreets/shared/streetLayout.mjs';
import {buildRoadDetails,segmentDistance,streetDetailProfile} from '../webapp/src/games/tirana-street-detail/roadDetailCore.mjs';

test('four marked crossroads have bounded geometry on the actual boulevard carriageways',()=>{
  const rows=buildRoadDetails(WORLD,{signals:SIGNALS,includePosts:false}).decals.filter(p=>p.kind==='mapped-zebra');
  assert.deepEqual(new Set(rows.map(p=>p.evidence)),new Set(['osm-way:674375267','osm-way:671501149','osm-way:671501150','osm-way:176211259']));
  assert.ok(rows.length>30&&rows.length<=100,'one instanced mesh, at most 200 triangles');
  for(const p of rows){
    const c=Math.cos(p.yaw),s=Math.sin(p.yaw);
    for(const x of [-.5,.5])for(const z of [-.5,.5]) {
      const wx=p.x+x*p.w*c+z*p.d*s,wz=p.z-x*p.w*s+z*p.d*c;
      assert.ok(WORLD.roads.some(r=>!r.walk&&!r.bridge&&!r.tunnel&&segmentDistance(wx,wz,r.a,r.b)<r.w/2-.18));
    }
  }
  for(const name of ['fps','street','racing'])assert.ok(!streetDetailProfile(name).skipPaint.includes('mapped-zebra'));
});

test('paint obeys a closed race mask without modifying posts or source roads',()=>{
  const first=WORLD.roads[0];
  const baseline=buildRoadDetails(WORLD,{signals:SIGNALS,exclude:()=>true,includePosts:false});
  assert.ok(!baseline.decals.some(p=>p.kind==='mapped-zebra'));
  assert.equal(WORLD.roads[0],first);
});
