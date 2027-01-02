import assert from 'node:assert/strict';
import test from 'node:test';
import {buildRoadDetails,streetDetailProfile} from '../webapp/src/games/tirana-street-detail/roadDetailCore.mjs';
import {STREET_DETAILS,streetDetailsFor} from '../webapp/src/games/tirana-street-detail/sharedRoadDetails.mjs';
import {roadBendCaps,staticRoadBends,streamedRoadBends} from '../webapp/src/games/tirana-environment/roadSurfaceCore.mjs';

test('Career avoids hidden centre paint and still supplies the full catalogue on demand',()=>{
  const street=streetDetailsFor('street');
  assert.equal(streetDetailsFor('fps'),street);
  assert.ok(Object.isFrozen(street.decals));
  assert.ok(!street.decals.some(p=>p.kind==='center'));
  const full=streetDetailsFor('racing');
  assert.equal(full.decals,STREET_DETAILS.decals);
  assert.ok(full.decals.length>street.decals.length);
  assert.deepEqual(street.paintStats,full.paintStats);
  assert.deepEqual(street.crossingZones,full.crossingZones);
  assert.deepEqual(street.priorityZones,full.priorityZones);
  assert.deepEqual(street.decals,full.decals.filter(p=>p.kind!=='center'));
  // On return to the city a full set may already be resident. Filtering
  // either source at the paint layer must give the very same draw input.
  for(const profile of ['street','fps']){
    const skip=streetDetailProfile(profile).skipPaint;
    const draw=rows=>rows.filter(p=>!skip.includes(p.kind));
    assert.deepEqual(draw(streetDetailsFor(profile).decals),draw(street.decals));
  }
});

test('cycle streaming borrows only completed static bend tables, retaining incremental cold scans',()=>{
  const roads=[
    {a:[0,0],b:[15,0],w:7,nodeA:1,nodeB:2,way:21,highway:'residential'},
    {a:[15,0],b:[30,1],w:7,nodeA:2,nodeB:3,way:21,highway:'residential'}
  ];
  const cold=streamedRoadBends(roads);
  assert.equal(cold.next().done,false);
  const cached=staticRoadBends(roads);
  assert.ok(cached.has(roads[0]));
  assert.deepEqual(streamedRoadBends(roads).next(),{done:true,value:cached});
  assert.equal(streamedRoadBends(roads).next().value,cached);
  assert.equal(streamedRoadBends(roads.slice()).next().done,false);
  assert.notEqual(roadBendCaps(roads),cached);
  const broken={roads:[roads[0],{w:0},roads[1]]};
  assert.deepEqual(buildRoadDetails(broken,{staticNetwork:true}),buildRoadDetails({roads}));
});
