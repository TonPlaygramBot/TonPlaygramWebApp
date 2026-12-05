import test from 'node:test';
import assert from 'node:assert/strict';
import {sampleGeo,reliefProfile,report} from './audit-tirana-relief.mjs';
import {urbanReliefHeight} from '../src/games/tirana-east/urbanReliefCandidate.mjs';
import {CITY_ELEVATION,elevation,groundHeight} from '../src/games/tirana-east/terrainCore.mjs';

test('retains Tirana map origin, east-positive longitude and south-negative latitude',()=>{
 assert.deepEqual(sampleGeo(0,0),{lat:41.3275,lon:19.8188});
 assert.ok(sampleGeo(100,100).lon>19.8188&&sampleGeo(100,100).lat<41.3275);
 assert.throws(()=>sampleGeo(Infinity,0),TypeError);
});
test('100 m profile measures horizontally along bends and handles duplicate vertices',()=>{
 const p=reliefProfile([{x:0,z:0},{x:0,z:75},{x:0,z:75},{x:50,z:75}],()=>0,(x,z)=>100+z*.04-x*.08);
 assert.deepEqual(p.map(s=>s.distance),[0,100,125]);
 assert.deepEqual(p.map(s=>s.y),[100,101,99]);
 assert.throws(()=>reliefProfile([{x:1e9,z:0}],groundHeight),RangeError);
 assert.throws(()=>reliefProfile([{x:0,z:0}],groundHeight,elevation,50),RangeError);
});
test('reports the shared city relief gap and samples all active current circuits',()=>{
 const r=report();
 assert.deepEqual(r.street,r.racing);
 assert.ok(r.street.eligibleRoadSegmentRecords>60_000);
 assert.equal(r.street.flatRuntimeMidpoints,r.street.eligibleRoadSegmentRecords);
 assert.ok(r.street.terrainMidpointRangeM[1]-r.street.terrainMidpointRangeM[0]>150);
 assert.ok(r.street.ofThoseRuntimeGradeZero>20);
 assert.equal(r.tracks.length,20);
 assert.ok(r.tracks.every(t=>t.runtimeRangeM.every(y=>y===0)));
 assert.ok(r.tracks.some(t=>Math.abs(t.terrainRangeM[1]-t.terrainRangeM[0])>10));
});


test('candidate keeps the original datum but preserves valleys below it',()=>{
  assert.equal(urbanReliefHeight(0,0),0);
  const west=[-4680,-1200];
  assert.ok(urbanReliefHeight(...west)<0);
  assert.ok(Math.abs(urbanReliefHeight(...west)-(elevation(...west)-CITY_ELEVATION))<1e-9);
  assert.equal(urbanReliefHeight(9900,0),groundHeight(9900,0));
  assert.throws(()=>urbanReliefHeight(NaN,0),TypeError);
});
test('candidate mesh and samplers can share the same two triangle planes',()=>{
 const x=960,z=540, a=urbanReliefHeight(x,z),b=urbanReliefHeight(x+60,z),c=urbanReliefHeight(x,z+60),d=urbanReliefHeight(x+60,z+60);
 assert.ok(Math.abs(urbanReliefHeight(x+15,z+15)-(.5*a+.25*b+.25*c))<1e-9);
 assert.ok(Math.abs(urbanReliefHeight(x+45,z+45)-(.5*d+.25*b+.25*c))<1e-9);
});
